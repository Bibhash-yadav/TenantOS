// Preferences, push, integrations (API keys, webhooks, biometric punch), onboarding & offboarding extras, schedulers.
const crypto = require('crypto');
const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const M = require('../models');
const { als } = require('../context');
const { P } = require('../constants/permissions');
const audit = require('../utils/audit');
const buildPdf = require('../utils/pdf');
const { notify, notifyPerm } = require('../utils/notify');
const channels = require('../utils/channels');
const att = require('./attendance.controller');

// ---------- preferences & push ----------
exports.getPrefs = asyncHandler(async (req, res) => {
  const u = await M.User.findById(req.user._id).select('language notificationPrefs');
  res.json({ language: u.language, notificationPrefs: u.notificationPrefs, channels: { email: channels.emailEnabled(), push: channels.pushEnabled() }, vapidPublicKey: process.env.VAPID_PUBLIC_KEY || null });
});
exports.savePrefs = asyncHandler(async (req, res) => {
  const set = {};
  if (req.body.language !== undefined) { if (!['en', 'hi', 'kn'].includes(req.body.language)) throw new ApiError(400, 'Unsupported language'); set.language = req.body.language; }
  const n = req.body.notificationPrefs || {};
  ['email', 'push', 'inApp', 'reminders'].forEach((k) => { if (typeof n[k] === 'boolean') set[`notificationPrefs.${k}`] = n[k]; });
  await M.User.updateOne({ _id: req.user._id }, { $set: set }); res.json({ saved: true });
});
exports.pushSubscribe = asyncHandler(async (req, res) => {
  const s = req.body.subscription; if (!s?.endpoint || !/^https:\/\//.test(s.endpoint) || !s.keys) throw new ApiError(400, 'Invalid subscription');
  await M.User.updateOne({ _id: req.user._id }, { $pull: { pushSubscriptions: { endpoint: s.endpoint } } });
  await M.User.updateOne({ _id: req.user._id }, { $push: { pushSubscriptions: { $each: [{ endpoint: s.endpoint, keys: s.keys }], $slice: -5 } } }); res.json({ subscribed: true });
});
exports.pushUnsubscribe = asyncHandler(async (req, res) => { await M.User.updateOne({ _id: req.user._id }, { $pull: { pushSubscriptions: { endpoint: String(req.body.endpoint) } } }); res.json({ subscribed: false }); });

// ---------- API keys ----------
const hashKey = (k) => crypto.createHash('sha256').update(k).digest('hex');
exports.listKeys = asyncHandler(async (_req, res) => res.json(await M.ApiKey.find().select('name prefix scopes lastUsedAt revoked createdAt').sort('-createdAt')));
exports.createKey = asyncHandler(async (req, res) => {
  if (!req.body.name) throw new ApiError(400, 'Name required');
  const prefix = crypto.randomBytes(4).toString('hex'), secret = crypto.randomBytes(24).toString('hex'), full = `tos_${prefix}_${secret}`;
  const scopes = (req.body.scopes || ['attendance:write']).filter((s) => ['attendance:write', 'employees:read'].includes(s));
  const k = await M.ApiKey.create({ name: String(req.body.name).slice(0, 80), prefix, hash: hashKey(full), scopes, createdBy: req.user._id });
  audit(req, 'create', 'ApiKey', k._id); res.status(201).json({ id: k._id, key: full, note: 'Copy this key now; it will not be shown again.' });
});
exports.revokeKey = asyncHandler(async (req, res) => { await M.ApiKey.updateOne({ _id: req.params.id }, { revoked: true }); audit(req, 'revoke', 'ApiKey', req.params.id); res.json({ message: 'Revoked' }); });
// Public, API-key authenticated biometric / external device punch.
exports.biometricPunch = async (req, res, next) => {
  try {
    const raw = String(req.get('x-api-key') || ''); const m = /^tos_([a-f0-9]{8})_[a-f0-9]{48}$/.exec(raw);
    if (!m) return res.status(401).json({ message: 'Invalid API key' });
    const key = await als.run({ tenantId: null }, () => M.ApiKey.findOne({ prefix: m[1], revoked: false }).select('+hash'));
    const a = key && Buffer.from(key.hash), b = Buffer.from(hashKey(raw));
    if (!key || a.length !== b.length || !crypto.timingSafeEqual(a, b) || !key.scopes.includes('attendance:write')) return res.status(401).json({ message: 'Invalid API key' });
    const out = await als.run({ tenantId: String(key.tenantId) }, async () => {
      const tenant = await M.Tenant.findById(key.tenantId).populate('plan');
      if (!tenant || tenant.status !== 'active' || (tenant.planExpiresAt && tenant.planExpiresAt < new Date())) throw new ApiError(402, 'Company subscription inactive');
      const user = await M.User.findOne({ employeeId: String(req.body.employeeId || ''), status: 'active' });
      if (!user) throw new ApiError(404, 'Unknown employee ID');
      const at = req.body.timestamp ? new Date(req.body.timestamp) : new Date(); if (isNaN(at) || at > new Date(Date.now() + 5 * 60000)) throw new ApiError(400, 'Invalid timestamp');
      const rec = await att.devicePunch(tenant, user, at);
      await M.ApiKey.updateOne({ _id: key._id }, { lastUsedAt: new Date() });
      return { date: rec.date, checkIn: rec.checkIn, checkOut: rec.checkOut, status: rec.status };
    });
    res.json(out);
  } catch (e) { next(e); }
};

// ---------- webhooks (Slack / Teams / generic) ----------
const badHost = (h) => /^(localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|0\.|\[?::1\]?)/i.test(h) || h.endsWith('.local') || h.endsWith('.internal');
exports.listHooks = asyncHandler(async (_req, res) => res.json(await M.Webhook.find().sort('-createdAt')));
exports.saveHook = asyncHandler(async (req, res) => {
  let u; try { u = new URL(req.body.url); } catch { throw new ApiError(400, 'Invalid URL'); }
  if (u.protocol !== 'https:' || badHost(u.hostname)) throw new ApiError(400, 'Webhook URL must be a public https address');
  const data = { name: req.body.name, url: u.toString(), kind: ['slack', 'teams', 'generic'].includes(req.body.kind) ? req.body.kind : 'generic', events: (req.body.events || ['*']).map(String).slice(0, 20), active: req.body.active !== false };
  if (req.body.secret) data.secret = String(req.body.secret).slice(0, 100);
  const h = req.params.id ? await M.Webhook.findByIdAndUpdate(req.params.id, { $set: data }, { new: true }) : await M.Webhook.create({ ...data, createdBy: req.user._id });
  if (!h) throw new ApiError(404, 'Not found'); audit(req, req.params.id ? 'update' : 'create', 'Webhook', h._id); res.status(req.params.id ? 200 : 201).json(h);
});
exports.deleteHook = asyncHandler(async (req, res) => { await M.Webhook.deleteOne({ _id: req.params.id }); audit(req, 'delete', 'Webhook', req.params.id); res.json({ message: 'Deleted' }); });
exports.testHook = asyncHandler(async (req, res) => { require('../utils/webhooks').emit(req.user.tenantId, 'test', { title: `Test event from ${req.tenant.name}` }); res.json({ sent: true }); });

// ---------- onboarding extras ----------
exports.submitJoiningForm = asyncHandler(async (req, res) => {
  const o = await M.Onboarding.findOne({ user: req.user._id }); if (!o) throw new ApiError(404, 'No onboarding record');
  const b = req.body, aad = String(b.aadhaarLast4 || '').slice(-4);   // never store a full Aadhaar number
  o.form = { submitted: true, submittedAt: new Date(), fullName: b.fullName, fatherName: b.fatherName, bloodGroup: b.bloodGroup, bank: { name: b.bank?.name, accountNo: b.bank?.accountNo, ifsc: b.bank?.ifsc }, pan: b.pan ? String(b.pan).toUpperCase().slice(0, 10) : undefined, aadhaarLast4: aad, address: b.address, emergencyContact: b.emergencyContact };
  await o.save(); notifyPerm(P.EMPLOYEES_WRITE, { title: 'Joining form submitted', message: req.user.name, type: 'onboarding', link: '/onboarding' }); res.json(o);
});
exports.attachOnboardingDoc = asyncHandler(async (req, res) => {
  const o = await M.Onboarding.findOne({ user: req.user._id }); if (!o) throw new ApiError(404, 'No onboarding record');
  const d = await M.Document.findOne({ _id: req.body.document, owner: req.user._id }); if (!d) throw new ApiError(404, 'Upload the document in Documents first');
  o.docs.push({ title: req.body.title || d.title, document: d._id }); await o.save(); res.json(o);
});
exports.verifyOnboardingDoc = asyncHandler(async (req, res) => {
  const o = await M.Onboarding.findById(req.params.id); const d = o?.docs.id(req.params.docId); if (!d) throw new ApiError(404, 'Not found');
  d.verified = !!req.body.verified; d.verifiedBy = req.user._id; d.note = req.body.note; await o.save();
  notify(o.user, { title: d.verified ? 'Document verified' : 'Document needs attention', message: d.title + (d.note ? `: ${d.note}` : ''), type: 'onboarding', link: '/onboarding' }); audit(req, 'verify_doc', 'Onboarding', o._id); res.json(o);
});
const letterPdf = (tenant, kind, d) => {
  const L = (y, s, o = {}) => ({ t: 'text', x: 60, y, s, size: 11, ...o });
  const lines = kind === 'offer'
    ? [`Dear ${d.name},`, '', `We are pleased to offer you the position of ${d.designation || 'the role discussed'} at ${tenant.name}.`, d.salary ? `Your annual CTC will be ${d.currency} ${Number(d.salary).toLocaleString()}.` : '', d.joiningDate ? `Your expected date of joining is ${new Date(d.joiningDate).toDateString()}.` : '', '', 'This offer is subject to verification of your documents and references.', 'Please sign and return a copy of this letter to confirm your acceptance.', '', 'We look forward to welcoming you.']
    : [`Dear ${d.name},`, '', `With reference to your acceptance, you are appointed as ${d.designation || 'Employee'} at ${tenant.name} with effect from ${d.joiningDate ? new Date(d.joiningDate).toDateString() : 'your date of joining'}.`, d.salary ? `Your monthly basic salary will be ${d.currency} ${Number(d.salary).toLocaleString()} plus applicable allowances.` : '', 'You will be governed by the company policies as amended from time to time.', 'Either party may terminate employment by serving the notice period stated in company policy.', '', 'Please sign the duplicate copy as acceptance of these terms.'];
  const ops = [{ t: 'rect', x: 0, y: 780, w: 595, h: 62, fill: [0.15, 0.2, 0.5] }, { t: 'text', x: 60, y: 803, s: tenant.name, size: 18, bold: true, color: [1, 1, 1] }, L(740, `Date: ${new Date().toDateString()}`), L(700, kind === 'offer' ? 'OFFER LETTER' : 'APPOINTMENT LETTER', { size: 15, bold: true })];
  let y = 660; lines.forEach((s) => { ops.push(L(y, s)); y -= 20; }); ops.push(L(y - 40, 'Authorised signatory'), L(y - 56, tenant.name, { bold: true }));
  return buildPdf([ops]);
};
exports.saveOffer = asyncHandler(async (req, res) => {
  const c = await M.Candidate.findById(req.params.id); if (!c) throw new ApiError(404, 'Candidate not found');
  c.offer = { salary: +req.body.salary || undefined, joiningDate: req.body.joiningDate || undefined, designation: req.body.designation, issuedAt: new Date(), status: 'issued' }; await c.save(); audit(req, 'issue_offer', 'Candidate', c._id); res.json(c);
});
exports.candidateLetter = asyncHandler(async (req, res) => {
  const c = await M.Candidate.findById(req.params.id); if (!c) throw new ApiError(404, 'Candidate not found');
  const kind = req.query.type === 'appointment' ? 'appointment' : 'offer';
  res.setHeader('Content-Type', 'application/pdf'); res.setHeader('Content-Disposition', `attachment; filename="${kind}-letter.pdf"`);
  res.send(letterPdf(req.tenant, kind, { name: c.name, designation: c.offer?.designation, salary: c.offer?.salary, joiningDate: c.offer?.joiningDate, currency: req.tenant.settings?.currency }));
});
exports.employeeLetter = asyncHandler(async (req, res) => {
  const u = await M.User.findById(req.params.id).populate('designation', 'name'); if (!u) throw new ApiError(404, 'Employee not found');
  const s = await M.SalaryStructure.findOne({ user: u._id });
  res.setHeader('Content-Type', 'application/pdf'); res.setHeader('Content-Disposition', 'attachment; filename="appointment-letter.pdf"');
  res.send(letterPdf(req.tenant, 'appointment', { name: u.name, designation: u.designation?.name, salary: s?.basic, joiningDate: u.joiningDate, currency: req.tenant.settings?.currency }));
});

// ---------- offboarding extras ----------
exports.exitInterview = asyncHandler(async (req, res) => {
  const r = await M.ExitRequest.findOne({ _id: req.params.id, user: req.user._id }); if (!r) throw new ApiError(404, 'Not found');
  r.interview = { answers: (req.body.answers || []).slice(0, 15).map((a) => ({ q: String(a.q).slice(0, 200), a: String(a.a || '').slice(0, 2000) })), submittedAt: new Date() }; await r.save();
  notifyPerm(P.EXIT_MANAGE, { title: 'Exit interview submitted', message: req.user.name, type: 'exit', link: '/exit' }); res.json(r);
});
exports.clearDept = asyncHandler(async (req, res) => {
  const r = await M.ExitRequest.findById(req.params.id); const c = r?.clearances.find((x) => x.dept === req.body.dept); if (!c) throw new ApiError(404, 'Department not found');
  if (c.dept === 'IT' && req.body.cleared) { const held = await M.Asset.find({ assignedTo: r.user, status: 'assigned' }).select('tag'); if (held.length) throw new ApiError(400, `Assets still held: ${held.map((a) => a.tag).join(', ')}`); }
  c.cleared = !!req.body.cleared; c.by = req.user._id; c.at = new Date(); c.note = req.body.note;
  if (r.clearances.every((x) => x.cleared)) r.clearance = 'cleared'; else r.clearance = 'pending';
  await r.save(); audit(req, 'clearance', 'ExitRequest', r._id, { dept: c.dept, cleared: c.cleared }); res.json(r);
});

// ---------- schedulers ----------
exports.runReminders = async () => {
  const now = new Date(), soon = new Date(now.getTime() + 24 * 36e5);
  const tasks = await als.run({ tenantId: null }, () => M.Task.find({ status: { $in: ['todo', 'in_progress'] }, dueDate: { $gt: now, $lte: soon }, reminderSent: null }).select('title assignee tenantId dueDate').limit(500));
  for (const t of tasks) {
    await als.run({ tenantId: String(t.tenantId) }, async () => {
      const claimed = await M.Task.updateOne({ _id: t._id, reminderSent: null }, { $set: { reminderSent: new Date() } }); if (!claimed.modifiedCount) return;
      const u = await M.User.findById(t.assignee).select('notificationPrefs'); if (u?.notificationPrefs?.reminders === false) return;
      await notify(t.assignee, { title: 'Task due soon', message: `"${t.title}" is due ${t.dueDate.toLocaleString()}`, type: 'task', link: '/tasks' });
    });
  }
  return tasks.length;
};
exports.startSchedulers = () => {
  const safe = (fn) => () => fn().catch((e) => console.warn('[scheduler]', e.message));
  const rec = require('./projectx.controller').runRecurring;
  setInterval(safe(exports.runReminders), 15 * 60 * 1000).unref?.();
  setInterval(safe(rec), 10 * 60 * 1000).unref?.();
};
