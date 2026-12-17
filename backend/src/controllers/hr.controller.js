const path = require('path');
const fs = require('fs');
const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { Candidate, JobOpening, Document, ExitRequest, HRRequest, Goal, Review, User, Announcement, Notification } = require('../models');
const { notify, notifyAll, notifyPerm } = require('../utils/notify');
const { emitToTenant } = require('../socket');
const { inScope, scopeUserIds } = require('../utils/scope');
const { P } = require('../constants/permissions');
const upload = require('../middleware/upload');
const audit = require('../utils/audit');
const defaults = require('../utils/defaults');

// ---------- Recruitment ----------
exports.scheduleInterview = asyncHandler(async (req, res) => {
  const c = await Candidate.findById(req.params.id);
  if (!c) throw new ApiError(404, 'Candidate not found');
  const { date, mode, interviewer } = req.body;
  if (!date) throw new ApiError(400, 'date required');
  c.interviews.push({ date, mode, interviewer }); c.status = 'interview'; await c.save();
  if (interviewer) notify(interviewer, { title: 'Interview scheduled', message: `Interview with ${c.name} on ${new Date(date).toLocaleString()}`, type: 'interview', link: '/recruitment' });
  res.json(c);
});
exports.interviewResult = asyncHandler(async (req, res) => {
  const c = await Candidate.findById(req.params.id);
  const iv = c?.interviews.id(req.params.interviewId);
  if (!iv) throw new ApiError(404, 'Interview not found');
  iv.result = req.body.result; iv.feedback = req.body.feedback; await c.save(); res.json(c);
});
exports.recruitmentStats = asyncHandler(async (req, res) => {
  const [jobs, cands] = await Promise.all([JobOpening.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]), Candidate.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }])]);
  res.json({ jobs, candidates: cands });
});

// ---------- Documents ----------
exports.uploadDoc = asyncHandler(async (req, res) => {
  if (!req.file) throw new ApiError(400, 'File required');
  const ownerId = req.body.owner || req.user._id;
  if (String(ownerId) !== String(req.user._id) && !req.user.can(P.DOCUMENTS_MANAGE)) { fs.unlink(req.file.path, () => {}); throw new ApiError(403, 'Cannot upload for others'); }
  if (req.body.visibility === 'company' && !req.user.can(P.DOCUMENTS_MANAGE)) { fs.unlink(req.file.path, () => {}); throw new ApiError(403, 'Only HR can publish company documents'); }
  const doc = await Document.create({
    owner: ownerId, title: req.body.title || req.file.originalname, category: req.body.category || 'other', visibility: req.body.visibility || 'private',
    file: { path: path.relative(upload.ROOT, req.file.path), originalName: req.file.originalname, mime: req.file.mimetype, size: req.file.size }, uploadedBy: req.user._id,
  });
  audit(req, 'upload', 'Document', doc._id);
  res.status(201).json(doc);
});
exports.listDocs = asyncHandler(async (req, res) => {
  const f = req.user.can(P.DOCUMENTS_MANAGE) ? {} : { $or: [{ owner: req.user._id }, { visibility: 'company' }] };
  if (req.query.owner && req.user.can(P.DOCUMENTS_MANAGE)) f.owner = req.query.owner;
  res.json(await Document.find(f).populate('owner', 'name employeeId').select('-file.path').sort('-createdAt'));
});
exports.downloadDoc = asyncHandler(async (req, res) => {
  const d = await Document.findById(req.params.id);
  const ok = d && (req.user.can(P.DOCUMENTS_MANAGE) || String(d.owner) === String(req.user._id) || d.visibility === 'company');
  if (!ok) throw new ApiError(404, 'Document not found');
  const abs = path.resolve(upload.ROOT, d.file.path);
  if (!abs.startsWith(path.resolve(upload.ROOT, String(req.user.tenantId)) + path.sep)) throw new ApiError(403, 'Forbidden');   // tenant folder jail
  audit(req, 'download', 'Document', d._id);
  res.download(abs, d.file.originalName);
});
exports.deleteDoc = asyncHandler(async (req, res) => {
  const d = await Document.findById(req.params.id);
  if (!d || (!req.user.can(P.DOCUMENTS_MANAGE) && String(d.owner) !== String(req.user._id))) throw new ApiError(404, 'Document not found');
  fs.unlink(path.resolve(upload.ROOT, d.file.path), () => {}); await d.deleteOne(); audit(req, 'delete', 'Document', d._id);
  res.json({ message: 'Deleted' });
});

// ---------- Exit management ----------
exports.submitResignation = asyncHandler(async (req, res) => {
  if (await ExitRequest.findOne({ user: req.user._id, status: { $in: ['pending', 'approved'] } })) throw new ApiError(409, 'You already have an active resignation');
  const notice = +req.body.noticePeriodDays || 30;
  const lwd = req.body.lastWorkingDay ? new Date(req.body.lastWorkingDay) : new Date(Date.now() + notice * 864e5);
  const r = await ExitRequest.create({ clearances: ['IT', 'Finance', 'HR', 'Admin'].map((dept) => ({ dept })), user: req.user._id, reason: req.body.reason, noticePeriodDays: notice, lastWorkingDay: lwd, checklist: ['Return laptop and accessories', 'Hand over projects and tasks', 'Return ID card', 'Finance clearance', 'IT access revoked', 'Exit interview'].map((item) => ({ item })) });
  notifyPerm(P.EXIT_MANAGE, { title: 'Resignation submitted', message: `${req.user.name} submitted a resignation`, type: 'exit', link: '/exit' });
  res.status(201).json(r);
});
exports.myExit = asyncHandler(async (req, res) => res.json(await ExitRequest.find({ user: req.user._id }).sort('-createdAt')));
exports.listExit = asyncHandler(async (req, res) => res.json(await ExitRequest.find().populate('user', 'name employeeId').sort('-createdAt')));
exports.decideExit = asyncHandler(async (req, res) => {
  const r = await ExitRequest.findById(req.params.id);
  if (!r) throw new ApiError(404, 'Not found');
  const { status, clearance, checklist, lastWorkingDay } = req.body;
  if (status) r.status = status;
  if (clearance) r.clearance = clearance;
  if (Array.isArray(checklist)) r.checklist = checklist;
  if (lastWorkingDay) r.lastWorkingDay = lastWorkingDay;
  r.decidedBy = req.user._id;
  if (r.status === 'completed') {
    if (r.clearance !== 'cleared') throw new ApiError(400, 'Clearance must be completed first');
    if ((r.clearances || []).some((c) => !c.cleared)) throw new ApiError(400, 'All department clearances must be completed first');
    const held = await require('../models').Asset.find({ assignedTo: r.user, status: 'assigned' }).select('tag name');
    if (held.length) throw new ApiError(400, `Assets still to be returned: ${held.map((a) => a.tag).join(', ')}`);
    const u = await User.findById(r.user); u.status = 'resigned'; u.tokenVersion += 1; await u.save({ validateBeforeSave: false });
  }
  await r.save();
  notify(r.user, { title: 'Resignation update', message: `Your resignation status: ${r.status}`, type: 'exit', link: '/exit' });
  audit(req, 'update', 'ExitRequest', r._id, { status });
  res.json(r);
});

// ---------- HR requests ----------
exports.createHrRequest = asyncHandler(async (req, res) => {
  const r = await HRRequest.create({ user: req.user._id, type: req.body.type, subject: req.body.subject, description: req.body.description });
  notifyPerm(P.HR_REQUESTS_MANAGE, { title: 'New HR request', message: `${req.user.name}: ${r.subject}`, type: 'hr', link: '/hr-requests' });
  res.status(201).json(r);
});
exports.listHrRequests = asyncHandler(async (req, res) => {
  const f = req.user.can(P.HR_REQUESTS_MANAGE) ? {} : { user: req.user._id };
  res.json(await HRRequest.find(f).populate('user', 'name employeeId').sort('-createdAt'));
});
exports.respondHrRequest = asyncHandler(async (req, res) => {
  const r = await HRRequest.findById(req.params.id);
  if (!r) throw new ApiError(404, 'Not found');
  if (req.body.status) r.status = req.body.status; if (req.body.response !== undefined) r.response = req.body.response; r.handledBy = req.user._id;
  await r.save(); notify(r.user, { title: 'HR request updated', message: `"${r.subject}" is now ${r.status}`, type: 'hr', link: '/hr-requests' });
  res.json(r);
});

// ---------- Performance ----------
exports.listGoals = asyncHandler(async (req, res) => {
  const ids = req.user.can(P.PERFORMANCE_MANAGE) ? null : await scopeUserIds(req.user);
  res.json(await Goal.find(ids ? { user: { $in: ids } } : {}).populate('user', 'name employeeId').sort('-createdAt'));
});
exports.createGoal = asyncHandler(async (req, res) => {
  const target = req.body.user || req.user._id;
  if (String(target) !== String(req.user._id) && !req.user.can(P.PERFORMANCE_MANAGE) && !(await inScope(req.user, target))) throw new ApiError(403, 'Forbidden');
  const g = await Goal.create({ user: target, title: req.body.title, description: req.body.description, dueDate: req.body.dueDate || undefined, setBy: req.user._id });
  if (String(target) !== String(req.user._id)) notify(target, { title: 'New goal', message: `${req.user.name} set a goal: ${g.title}`, type: 'performance', link: '/performance' });
  res.status(201).json(g);
});
exports.updateGoal = asyncHandler(async (req, res) => {
  const g = await Goal.findById(req.params.id);
  if (!g) throw new ApiError(404, 'Goal not found');
  if (String(g.user) !== String(req.user._id) && !req.user.can(P.PERFORMANCE_MANAGE) && !(await inScope(req.user, g.user))) throw new ApiError(403, 'Forbidden');
  ['progress', 'status', 'title', 'description', 'dueDate'].forEach((k) => { if (req.body[k] !== undefined) g[k] = req.body[k]; });
  await g.save(); res.json(g);
});
exports.listReviews = asyncHandler(async (req, res) => {
  const ids = req.user.can(P.PERFORMANCE_MANAGE) ? null : await scopeUserIds(req.user);
  res.json(await Review.find(ids ? { user: { $in: ids } } : {}).populate('user reviewer', 'name employeeId').sort('-createdAt'));
});
exports.createReview = asyncHandler(async (req, res) => {
  const { user, period, rating, strengths, improvements, comments } = req.body;
  if (String(user) === String(req.user._id)) throw new ApiError(403, 'You cannot review yourself');
  if (!req.user.can(P.PERFORMANCE_MANAGE) && !(await inScope(req.user, user))) throw new ApiError(403, 'Only managers of this employee can review them');
  const r = await Review.create({ user, reviewer: req.user._id, period, rating, strengths, improvements, comments });
  notify(user, { title: 'Performance feedback', message: `You received a review for ${period}`, type: 'performance', link: '/performance' });
  audit(req, 'create', 'Review', r._id);
  res.status(201).json(r);
});

// ---------- Announcements ----------
exports.listAnnouncements = asyncHandler(async (req, res) => {
  const f = {};
  if (!req.user.can(P.ANNOUNCEMENTS_MANAGE)) f.$or = [{ department: null }, { department: req.user.department }];
  res.json(await Announcement.find(f).populate('createdBy department', 'name').sort('-pinned -createdAt').limit(100));
});
exports.createAnnouncement = asyncHandler(async (req, res) => {
  const a = await Announcement.create({ title: req.body.title, body: req.body.body, department: req.body.department || undefined, pinned: !!req.body.pinned, createdBy: req.user._id });
  await notifyAll({ title: `Announcement: ${a.title}`, message: (a.body || '').slice(0, 140), type: 'announcement', link: '/announcements' }, a.department ? { department: a.department } : {});
  audit(req, 'create', 'Announcement', a._id);
  res.status(201).json(a);
});
exports.deleteAnnouncement = asyncHandler(async (req, res) => { await Announcement.deleteOne({ _id: req.params.id }); res.json({ message: 'Deleted' }); });

// ---------- Notifications ----------
exports.myNotifications = asyncHandler(async (req, res) => {
  const [data, unread] = await Promise.all([Notification.find({ user: req.user._id }).sort('-createdAt').limit(50), Notification.countDocuments({ user: req.user._id, read: false })]);
  res.json({ data, unread });
});
exports.markRead = asyncHandler(async (req, res) => {
  await Notification.updateMany({ user: req.user._id, ...(req.params.id ? { _id: req.params.id } : {}) }, { read: true });
  res.json({ message: 'ok' });
});
