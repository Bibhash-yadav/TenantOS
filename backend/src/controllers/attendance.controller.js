const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { Attendance, User, LeaveRequest } = require('../models');
const { todayStr, monthRange, eachDay, isWeekend } = require('../utils/dates');
const { scopeUserIds, inScope } = require('../utils/scope');
const { notify, notifyPerm } = require('../utils/notify');
const { P } = require('../constants/permissions');
const audit = require('../utils/audit');

const minutesOf = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };

const crypto = require('crypto');
const { Tenant, Branch } = require('../models');
const { distanceM, validLoc } = require('../utils/geo');

// Rotating daily QR code. Admin screen shows it; employees scan/enter it to mark attendance.
async function qrCodeFor(tenantId, date) {
  const t = await Tenant.findById(tenantId).select('+qrSecret');
  if (!t.qrSecret) { t.qrSecret = crypto.randomBytes(24).toString('hex'); await Tenant.updateOne({ _id: t._id }, { qrSecret: t.qrSecret }); }
  return crypto.createHmac('sha256', t.qrSecret).update(String(tenantId) + date).digest('hex').slice(0, 8).toUpperCase();
}
exports.qrToday = asyncHandler(async (req, res) => { const d = todayStr(); res.json({ date: d, code: await qrCodeFor(req.user.tenantId, d), payload: `TOS:${req.user.tenantId}:${await qrCodeFor(req.user.tenantId, d)}` }); });

// Nearest allowed geofence: the user's branch (if it has coordinates) or the company geofence.
async function geofenceFor(req) {
  if (req.user.branch) { const b = await Branch.findById(req.user.branch); if (b?.geo?.lat != null) return { lat: b.geo.lat, lng: b.geo.lng, radiusM: b.geo.radiusM || 200, name: b.name }; }
  const g = req.tenant.settings?.geofence;
  if (g?.lat != null && g?.lng != null) return { lat: g.lat, lng: g.lng, radiusM: g.radiusM || 200, name: 'Office' };
  return null;
}
async function resolveMode(req) {
  const mode = ['office', 'wfh', 'qr', 'gps'].includes(req.body.mode) ? req.body.mode : 'office';
  const loc = validLoc(req.body.location) ? { lat: +req.body.location.lat, lng: +req.body.location.lng, accuracy: +req.body.location.accuracy || undefined } : null;
  const out = { mode, loc };
  if (mode === 'wfh') { if (req.tenant.settings?.allowWfh === false) throw new ApiError(400, 'Work from home is not enabled for this company'); return out; }
  if (mode === 'qr') {
    const code = String(req.body.code || '').trim().toUpperCase();
    if (!code || code !== (await qrCodeFor(req.user.tenantId, todayStr()))) throw new ApiError(400, 'Invalid or expired QR code');
  }
  const fence = await geofenceFor(req);
  if (loc && fence) { loc.distanceM = distanceM(loc, fence); }
  if (fence && (mode === 'gps' || req.tenant.settings?.geofence?.enforce) && mode !== 'qr') {
    if (!loc) throw new ApiError(400, 'Location is required for check-in');
    if (loc.distanceM > fence.radiusM) throw new ApiError(403, `You are ${loc.distanceM} m from ${fence.name}; check-in is allowed within ${fence.radiusM} m`);
  }
  return out;
}
const netMinutes = (rec) => Math.max(0, Math.round((rec.checkOut - rec.checkIn) / 60000) - (rec.breakMinutes || 0));

exports.checkIn = asyncHandler(async (req, res) => {
  const date = todayStr(), now = new Date();
  if (await Attendance.findOne({ user: req.user._id, date })) throw new ApiError(400, 'Already checked in today');
  const s = req.tenant.settings;
  const { mode, loc } = await resolveMode(req);
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const lateBy = nowMin - minutesOf(s.workStart);
  const late = lateBy > s.lateAfterMinutes;
  const rec = await Attendance.create({ user: req.user._id, date, checkIn: now, status: late ? 'late' : 'present', mode, inLoc: loc || undefined, lateMinutes: late ? lateBy : 0 });
  res.status(201).json(rec);
});
exports.checkOut = asyncHandler(async (req, res) => {
  const rec = await Attendance.findOne({ user: req.user._id, date: todayStr() });
  if (!rec) throw new ApiError(400, 'You have not checked in today');
  if (rec.checkOut) throw new ApiError(400, 'Already checked out');
  const open = rec.breaks.find((b) => !b.end); if (open) { open.end = new Date(); rec.breakMinutes += Math.round((open.end - open.start) / 60000); }
  rec.checkOut = new Date();
  if (validLoc(req.body.location)) { const l = { lat: +req.body.location.lat, lng: +req.body.location.lng }; const f = rec.mode === 'wfh' ? null : await geofenceFor(req); if (f) l.distanceM = distanceM(l, f); rec.outLoc = l; }
  rec.workMinutes = netMinutes(rec);
  rec.overtimeMinutes = Math.max(0, rec.workMinutes - (req.tenant.settings.overtimeAfterMinutes || 540));
  if (rec.workMinutes < req.tenant.settings.halfDayMinutes) rec.status = 'half_day';
  await rec.save(); res.json(rec);
});
exports.breakStart = asyncHandler(async (req, res) => {
  const rec = await Attendance.findOne({ user: req.user._id, date: todayStr() });
  if (!rec || rec.checkOut) throw new ApiError(400, 'You are not checked in');
  if (rec.breaks.some((b) => !b.end)) throw new ApiError(400, 'A break is already running');
  rec.breaks.push({ start: new Date() }); await rec.save(); res.json(rec);
});
exports.breakEnd = asyncHandler(async (req, res) => {
  const rec = await Attendance.findOne({ user: req.user._id, date: todayStr() });
  const open = rec?.breaks.find((b) => !b.end);
  if (!open) throw new ApiError(400, 'No running break');
  open.end = new Date(); rec.breakMinutes += Math.max(0, Math.round((open.end - open.start) / 60000)); await rec.save(); res.json(rec);
});
// Biometric / external device punch (API-key authenticated, see integrations controller). Idempotent per user+day.
exports.devicePunch = async (tenant, user, at = new Date()) => {
  const date = todayStr(at);
  let rec = await Attendance.findOne({ user: user._id, date });
  const s = tenant.settings;
  if (!rec) {
    const nowMin = at.getHours() * 60 + at.getMinutes(), lateBy = nowMin - minutesOf(s.workStart);
    return Attendance.create({ user: user._id, date, checkIn: at, mode: 'biometric', status: lateBy > s.lateAfterMinutes ? 'late' : 'present', lateMinutes: lateBy > s.lateAfterMinutes ? lateBy : 0 });
  }
  if (at > rec.checkIn) { rec.checkOut = at; rec.workMinutes = netMinutes(rec); rec.overtimeMinutes = Math.max(0, rec.workMinutes - (s.overtimeAfterMinutes || 540)); if (rec.workMinutes < s.halfDayMinutes) rec.status = 'half_day'; await rec.save(); }
  return rec;
};
exports.today = asyncHandler(async (req, res) => res.json(await Attendance.findOne({ user: req.user._id, date: todayStr() })));

// Own attendance for a month (default current)
exports.mine = asyncHandler(async (req, res) => {
  const ym = req.query.month || todayStr().slice(0, 7);
  const { start, end } = monthRange(ym);
  const records = await Attendance.find({ user: req.user._id, date: { $gte: start, $lte: end } }).sort('date');
  res.json({ month: ym, records, summary: summarize(records) });
});
function summarize(records) {
  const c = { present: 0, late: 0, half_day: 0, absent: 0, on_leave: 0 };
  records.forEach((r) => { c[r.status] = (c[r.status] || 0) + 1; });
  return { ...c, totalMinutes: records.reduce((a, r) => a + (r.workMinutes || 0), 0) };
}

// Scoped listing: HR/CEO see all; managers see their reporting chain
exports.list = asyncHandler(async (req, res) => {
  const ids = await scopeUserIds(req.user);
  const f = {};
  if (ids) f.user = { $in: ids };
  if (req.query.user) { if (ids && !ids.includes(String(req.query.user))) throw new ApiError(403, 'Forbidden'); f.user = req.query.user; }
  if (req.query.date) f.date = req.query.date;
  else { const { start, end } = monthRange(req.query.month || todayStr().slice(0, 7)); f.date = { $gte: start, $lte: end }; }
  if (req.query.status) f.status = req.query.status;
  res.json(await Attendance.find(f).populate('user', 'name employeeId').sort('-date').limit(2000));
});

// Daily present/absent board (who is in / out today)
exports.board = asyncHandler(async (req, res) => {
  const date = req.query.date || todayStr();
  const ids = await scopeUserIds(req.user);
  const users = await User.find({ status: 'active', ...(ids ? { _id: { $in: ids } } : {}) }).select('name employeeId');
  const recs = await Attendance.find({ date, user: { $in: users.map((u) => u._id) } });
  const byUser = Object.fromEntries(recs.map((r) => [String(r.user), r]));
  const leaves = await LeaveRequest.find({ status: 'approved', from: { $lte: date }, to: { $gte: date } }).select('user');
  const onLeave = new Set(leaves.map((l) => String(l.user)));
  res.json({
    date,
    rows: users.map((u) => { const r = byUser[String(u._id)]; return { user: u, status: r ? r.status : onLeave.has(String(u._id)) ? 'on_leave' : 'absent', checkIn: r?.checkIn, checkOut: r?.checkOut }; }),
  });
});

exports.requestCorrection = asyncHandler(async (req, res) => {
  const { date, reason, proposedIn, proposedOut } = req.body;
  if (!date || !reason) throw new ApiError(400, 'date and reason are required');
  let rec = await Attendance.findOne({ user: req.user._id, date });
  if (!rec) rec = new Attendance({ user: req.user._id, date, status: 'absent' });
  rec.correction = { requested: true, reason, proposedIn, proposedOut, status: 'pending' };
  await rec.save();
  notifyPerm(P.ATTENDANCE_MANAGE, { title: 'Attendance correction', message: `${req.user.name} requested a correction for ${date}`, type: 'attendance' });
  res.status(201).json(rec);
});
exports.resolveCorrection = asyncHandler(async (req, res) => {
  const rec = await Attendance.findById(req.params.id);
  if (!rec || rec.correction?.status !== 'pending') throw new ApiError(404, 'No pending correction');
  const approve = req.body.approve === true;
  rec.correction.status = approve ? 'approved' : 'rejected'; rec.correction.resolvedBy = req.user._id;
  if (approve) {
    if (rec.correction.proposedIn) rec.checkIn = rec.correction.proposedIn;
    if (rec.correction.proposedOut) rec.checkOut = rec.correction.proposedOut;
    if (rec.checkIn && rec.checkOut) rec.workMinutes = Math.round((rec.checkOut - rec.checkIn) / 60000);
    rec.status = rec.workMinutes && rec.workMinutes < req.tenant.settings.halfDayMinutes ? 'half_day' : 'present';
  }
  await rec.save();
  notify(rec.user, { title: `Correction ${approve ? 'approved' : 'rejected'}`, message: `Your attendance correction for ${rec.date} was ${approve ? 'approved' : 'rejected'}.`, type: 'attendance' });
  audit(req, 'resolve_correction', 'Attendance', rec._id, { approve });
  res.json(rec);
});
exports.pendingCorrections = asyncHandler(async (req, res) => res.json(await Attendance.find({ 'correction.status': 'pending' }).populate('user', 'name employeeId')));
exports.summarize = summarize;
