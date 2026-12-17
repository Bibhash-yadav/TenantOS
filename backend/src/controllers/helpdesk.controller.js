const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { HRRequest, User, WorkflowRule, Counter } = require('../models');
const { notify, notifyPerm } = require('../utils/notify');
const { P } = require('../constants/permissions');
const audit = require('../utils/audit');
const hooks = require('../utils/webhooks');

const CATS = ['payroll', 'attendance', 'leave', 'it', 'policy', 'profile_correction', 'general'];
const PRIOS = ['low', 'medium', 'high', 'urgent'];
const PROFILE_FIELDS = ['name', 'phone', 'address', 'dob', 'gender', 'emergencyContact'];
const isHelpdesk = (u) => u.can(P.HR_REQUESTS_MANAGE);
const files = (req) => (req.files || []).map((f) => ({ path: f.path, originalName: f.originalname, mime: f.mimetype, size: f.size }));
const canSee = (u, r) => isHelpdesk(u) || String(r.user?._id || r.user) === String(u._id);

exports.create = asyncHandler(async (req, res) => {
  const { subject, description } = req.body;
  if (!subject || !String(subject).trim()) throw new ApiError(400, 'Subject is required');
  const category = CATS.includes(req.body.category) ? req.body.category : (CATS.includes(req.body.type) ? req.body.type : 'general');
  const priority = PRIOS.includes(req.body.priority) ? req.body.priority : 'medium';
  let changes;
  if (category === 'profile_correction') {
    try { changes = typeof req.body.changes === 'string' ? JSON.parse(req.body.changes) : req.body.changes; } catch { throw new ApiError(400, 'Invalid changes'); }
    changes = Object.fromEntries(Object.entries(changes || {}).filter(([k, v]) => PROFILE_FIELDS.includes(k) && v !== undefined && v !== ''));
    if (!Object.keys(changes).length) throw new ApiError(400, 'Provide at least one profile field to correct');
  }
  // workflow rule: auto-assign by category / priority
  let assignee;
  const rules = await WorkflowRule.find({ entity: 'ticket', active: true }).sort('createdAt');
  const rule = rules.find((r) => (!r.category || r.category === category) && (!r.priority || r.priority === priority));
  if (rule?.assignUser) assignee = rule.assignUser;
  else if (rule?.assignRole) assignee = (await User.findOne({ role: rule.assignRole, status: 'active', _id: { $ne: req.user._id } }).select('_id'))?._id;
  const ticketNo = `HD-${String(await Counter.next(`${req.user.tenantId}:ticket`)).padStart(4, '0')}`;
  const r = await HRRequest.create({ user: req.user._id, type: category, category, priority, subject: String(subject).slice(0, 200), description, ticketNo, assignee, changes, attachments: files(req) });
  if (assignee) notify(assignee, { title: `Ticket ${ticketNo} assigned`, message: `${req.user.name}: ${r.subject}`, type: 'hr', link: '/helpdesk' });
  else notifyPerm(P.HR_REQUESTS_MANAGE, { title: 'New helpdesk ticket', message: `${req.user.name}: ${r.subject}`, type: 'hr', link: '/helpdesk' });
  hooks.emit(req.user.tenantId, 'ticket.created', { title: `${ticketNo} ${r.subject}`, category, priority });
  res.status(201).json(r);
});

exports.list = asyncHandler(async (req, res) => {
  const f = isHelpdesk(req.user) ? {} : { user: req.user._id };
  ['status', 'category', 'priority'].forEach((k) => { if (req.query[k]) f[k] = String(req.query[k]); });
  if (req.query.assignee === 'me') f.assignee = req.user._id;
  const rows = await HRRequest.find(f).populate('user', 'name employeeId').populate('assignee', 'name').sort('-createdAt').limit(500);
  res.json(rows);
});
exports.get = asyncHandler(async (req, res) => {
  const r = await HRRequest.findById(req.params.id).populate('user', 'name employeeId email').populate('assignee', 'name');
  if (!r || !canSee(req.user, r)) throw new ApiError(404, 'Ticket not found');
  res.json(r);
});
exports.comment = asyncHandler(async (req, res) => {
  const r = await HRRequest.findById(req.params.id);
  if (!r || !canSee(req.user, r)) throw new ApiError(404, 'Ticket not found');
  if (!req.body.text && !(req.files || []).length) throw new ApiError(400, 'Comment is empty');
  r.comments.push({ user: req.user._id, name: req.user.name, text: String(req.body.text || '').slice(0, 2000) });
  r.attachments.push(...files(req));
  if (isHelpdesk(req.user) && r.status === 'open') r.status = 'in_progress';
  await r.save();
  const to = isHelpdesk(req.user) ? [r.user] : [r.assignee, ...(r.assignee ? [] : [])].filter(Boolean);
  if (to.length) notify(to, { title: `Ticket ${r.ticketNo || ''} reply`, message: `${req.user.name}: ${String(req.body.text || 'sent an attachment').slice(0, 80)}`, type: 'hr', link: '/helpdesk' });
  else if (!isHelpdesk(req.user)) notifyPerm(P.HR_REQUESTS_MANAGE, { title: `Ticket ${r.ticketNo || ''} reply`, message: req.user.name, type: 'hr', link: '/helpdesk' });
  res.json(r);
});
exports.download = asyncHandler(async (req, res) => {
  const r = await HRRequest.findById(req.params.id);
  if (!r || !canSee(req.user, r)) throw new ApiError(404, 'Ticket not found');
  const f = r.attachments.id(req.params.fileId);
  if (!f) throw new ApiError(404, 'File not found');
  res.download(f.path, f.originalName);
});
// HR / admin: update status, priority, assignee, response; optionally apply a profile correction.
exports.update = asyncHandler(async (req, res) => {
  const r = await HRRequest.findById(req.params.id);
  if (!r) throw new ApiError(404, 'Ticket not found');
  const { status, priority, assignee, response, apply } = req.body;
  if (status) { if (!['open', 'in_progress', 'resolved', 'closed'].includes(status)) throw new ApiError(400, 'Invalid status'); r.status = status; }
  if (priority && PRIOS.includes(priority)) r.priority = priority;
  if (assignee !== undefined) { if (assignee) { const a = await User.findOne({ _id: assignee, status: 'active' }); if (!a || !a.can(P.HR_REQUESTS_MANAGE)) throw new ApiError(400, 'Assignee must be an HR / helpdesk user'); r.assignee = a._id; } else r.assignee = undefined; }
  if (response !== undefined) r.response = response;
  r.handledBy = req.user._id;
  if (apply) {
    if (r.category !== 'profile_correction' || !r.changes) throw new ApiError(400, 'Nothing to apply');
    if (r.appliedAt) throw new ApiError(409, 'Already applied');
    const u = await User.findById(r.user);
    PROFILE_FIELDS.forEach((k) => { if (r.changes[k] !== undefined) u.set(k, r.changes[k]); });
    await u.save({ validateBeforeSave: false });
    r.appliedAt = new Date(); r.status = 'resolved';
    audit(req, 'apply_profile_correction', 'HRRequest', r._id, Object.keys(r.changes));
  }
  if (['resolved', 'closed'].includes(r.status) && !r.resolvedAt) r.resolvedAt = new Date();
  if (!['resolved', 'closed'].includes(r.status)) r.resolvedAt = undefined;
  await r.save();
  notify(r.user, { title: `Ticket ${r.ticketNo || ''} ${r.status.replace('_', ' ')}`, message: r.subject, type: 'hr', link: '/helpdesk' });
  res.json(r);
});
exports.stats = asyncHandler(async (req, res) => {
  const all = await HRRequest.find().select('status category priority createdAt resolvedAt');
  const resolved = all.filter((r) => r.resolvedAt);
  const avgHours = resolved.length ? Math.round((resolved.reduce((a, r) => a + (r.resolvedAt - r.createdAt), 0) / resolved.length / 36e5) * 10) / 10 : 0;
  const by = (k) => all.reduce((o, r) => { o[r[k]] = (o[r[k]] || 0) + 1; return o; }, {});
  res.json({ total: all.length, open: all.filter((r) => ['open', 'in_progress'].includes(r.status)).length, avgResolutionHours: avgHours, byCategory: by('category'), byStatus: by('status'), byPriority: by('priority') });
});
