// Advanced project management: milestones, budget & costs, timesheets, calendar, client portal, recurring tasks.
const crypto = require('crypto');
const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { Project, Task, TimeEntry, User } = require('../models');
const work = require('./work.controller');
const { P } = require('../constants/permissions');
const audit = require('../utils/audit');
const { als } = require('../context');
const { todayStr } = require('../utils/dates');

async function getLead(req) {   // project the user may see AND lead
  const p = await Project.findOne({ _id: req.params.id, ...(await work._projectFilter(req.user)) });
  if (!p) throw new ApiError(404, 'Project not found');
  if (!work._isProjectLead(req.user, p)) throw new ApiError(403, 'Only the project lead can do this');
  return p;
}
async function getVisible(req, id) {
  const p = await Project.findOne({ _id: id || req.params.id, ...(await work._projectFilter(req.user)) });
  if (!p) throw new ApiError(404, 'Project not found'); return p;
}

// ---- milestones ----
exports.addMilestone = asyncHandler(async (req, res) => {
  const p = await getLead(req); if (!req.body.title) throw new ApiError(400, 'Title required');
  p.milestones.push({ title: String(req.body.title).slice(0, 150), dueDate: req.body.dueDate || undefined }); await p.save(); res.status(201).json(p.milestones);
});
exports.updateMilestone = asyncHandler(async (req, res) => {
  const p = await getLead(req); const m = p.milestones.id(req.params.mid); if (!m) throw new ApiError(404, 'Milestone not found');
  ['title', 'dueDate', 'done'].forEach((k) => { if (req.body[k] !== undefined) m[k] = req.body[k]; }); await p.save(); res.json(p.milestones);
});
exports.deleteMilestone = asyncHandler(async (req, res) => {
  const p = await getLead(req); p.milestones.pull(req.params.mid); await p.save();
  await Task.updateMany({ project: p._id, milestone: req.params.mid }, { $unset: { milestone: 1 } }); res.json(p.milestones);
});

// ---- budget ----
exports.saveFinance = asyncHandler(async (req, res) => {
  const p = await getLead(req);
  if (req.body.budget !== undefined) p.budget = Math.max(0, +req.body.budget || 0);
  if (req.body.hourlyRate !== undefined) p.hourlyRate = Math.max(0, +req.body.hourlyRate || 0);
  if (req.body.clientName !== undefined) p.clientName = String(req.body.clientName).slice(0, 120);
  await p.save(); audit(req, 'update_finance', 'Project', p._id); res.json({ budget: p.budget, hourlyRate: p.hourlyRate, clientName: p.clientName });
});
exports.addCost = asyncHandler(async (req, res) => {
  const p = await getLead(req); if (!req.body.title || !(+req.body.amount > 0)) throw new ApiError(400, 'Title and positive amount required');
  p.costs.push({ title: String(req.body.title).slice(0, 150), amount: +req.body.amount, date: req.body.date || new Date(), by: req.user._id }); await p.save();
  audit(req, 'add_cost', 'Project', p._id, { amount: +req.body.amount }); res.status(201).json(p.costs);
});
exports.deleteCost = asyncHandler(async (req, res) => { const p = await getLead(req); p.costs.pull(req.params.cid); await p.save(); res.json(p.costs); });
exports.budget = asyncHandler(async (req, res) => {
  const p = await getLead(req);
  const te = await TimeEntry.aggregate([{ $match: { project: p._id } }, { $group: { _id: '$user', min: { $sum: '$minutes' }, billable: { $sum: { $cond: ['$billable', '$minutes', 0] } } } }]);
  const users = await User.find({ _id: { $in: te.map((t) => t._id) } }).select('name');
  const nm = Object.fromEntries(users.map((u) => [String(u._id), u.name]));
  const hours = te.reduce((s, t) => s + t.min, 0) / 60, labour = (te.reduce((s, t) => s + t.billable, 0) / 60) * (p.hourlyRate || 0);
  const costs = p.costs.reduce((s, c) => s + c.amount, 0), spent = costs + labour;
  res.json({ budget: p.budget, hourlyRate: p.hourlyRate, clientName: p.clientName, costs: p.costs, costTotal: costs, labourCost: Math.round(labour * 100) / 100, hours: Math.round(hours * 10) / 10, spent: Math.round(spent * 100) / 100, remaining: p.budget ? Math.round((p.budget - spent) * 100) / 100 : null, usedPct: p.budget ? Math.round((spent / p.budget) * 100) : null, byUser: te.map((t) => ({ user: nm[String(t._id)] || '—', hours: Math.round((t.min / 60) * 10) / 10 })) });
});

// ---- timesheets ----
exports.logTime = asyncHandler(async (req, res) => {
  const p = await getVisible(req, req.body.project);
  if (!work._isProjectMember(req.user, p) && !work._isProjectLead(req.user, p)) throw new ApiError(403, 'You are not a member of this project');
  const minutes = Math.round(+req.body.minutes || (+req.body.hours || 0) * 60);
  if (!(minutes >= 1 && minutes <= 1440)) throw new ApiError(400, 'Enter time between 1 minute and 24 hours');
  const date = /^\d{4}-\d{2}-\d{2}$/.test(req.body.date || '') ? req.body.date : todayStr();
  if (date > todayStr()) throw new ApiError(400, 'Cannot log time in the future');
  if (req.body.task && !(await Task.findOne({ _id: req.body.task, project: p._id }))) throw new ApiError(400, 'Task is not part of this project');
  const day = await TimeEntry.aggregate([{ $match: { user: req.user._id, date } }, { $group: { _id: null, m: { $sum: '$minutes' } } }]);
  if ((day[0]?.m || 0) + minutes > 1440) throw new ApiError(400, 'More than 24 hours logged for this day');
  const e = await TimeEntry.create({ user: req.user._id, project: p._id, task: req.body.task || undefined, date, minutes, note: String(req.body.note || '').slice(0, 300), billable: req.body.billable !== false });
  res.status(201).json(e);
});
exports.timesheet = asyncHandler(async (req, res) => {
  const f = {};
  if (req.query.from || req.query.to) f.date = { ...(req.query.from && { $gte: String(req.query.from) }), ...(req.query.to && { $lte: String(req.query.to) }) };
  if (req.query.project) { const p = await getVisible(req, req.query.project); f.project = p._id; if (!work._isProjectLead(req.user, p) && !req.user.can(P.PROJECTS_READ_ALL)) f.user = req.user._id; else if (req.query.user) f.user = req.query.user; }
  else if (req.query.user && String(req.query.user) !== String(req.user._id) && (req.user.can(P.PROJECTS_READ_ALL) || req.user.role === 'company_admin')) f.user = req.query.user;
  else if (!(req.user.can(P.PROJECTS_READ_ALL) && req.query.all)) f.user = req.user._id;
  const rows = await TimeEntry.find(f).populate('user', 'name').populate('project', 'name').populate('task', 'title').sort('-date').limit(500);
  res.json({ rows, totalMinutes: rows.reduce((s, r) => s + r.minutes, 0) });
});
exports.deleteTime = asyncHandler(async (req, res) => {
  const e = await TimeEntry.findOne({ _id: req.params.id, user: req.user._id }); if (!e) throw new ApiError(404, 'Entry not found');
  if (e.date < todayStr(new Date(Date.now() - 14 * 864e5))) throw new ApiError(400, 'Entries older than 14 days are locked');
  await e.deleteOne(); res.json({ message: 'Deleted' });
});

// ---- calendar (deadlines & milestones in the projects I can see) ----
exports.calendar = asyncHandler(async (req, res) => {
  const pf = await work._projectFilter(req.user);
  const projects = await Project.find(pf).select('name startDate endDate milestones');
  const tf = { project: { $in: projects.map((p) => p._id) }, dueDate: { $ne: null } };
  if (!(req.user.can(P.PROJECTS_READ_ALL) || req.user.role === 'company_admin')) { /* members see all project tasks' deadlines */ }
  const tasks = await Task.find(tf).select('title dueDate status project assignee').populate('assignee', 'name');
  const pn = Object.fromEntries(projects.map((p) => [String(p._id), p.name])); const ev = [];
  projects.forEach((p) => { if (p.startDate) ev.push({ date: todayStr(p.startDate), type: 'project_start', title: `${p.name} starts`, project: p._id }); if (p.endDate) ev.push({ date: todayStr(p.endDate), type: 'project_end', title: `${p.name} deadline`, project: p._id }); (p.milestones || []).forEach((m) => { if (m.dueDate) ev.push({ date: todayStr(m.dueDate), type: 'milestone', title: `${p.name}: ${m.title}`, done: m.done, project: p._id }); }); });
  tasks.forEach((t) => ev.push({ date: todayStr(t.dueDate), type: 'task', title: t.title, status: t.status, project: t.project, projectName: pn[String(t.project)], who: t.assignee?.name }));
  res.json(ev.sort((a, b) => a.date.localeCompare(b.date)));
});

// ---- client portal: read-only public link, token is stored hashed and shown once ----
const hash = (t) => crypto.createHash('sha256').update(t).digest('hex');
exports.createClientLink = asyncHandler(async (req, res) => {
  const p = await getLead(req); const token = crypto.randomBytes(24).toString('hex');
  await Project.updateOne({ _id: p._id }, { $set: { clientToken: hash(token) } }); audit(req, 'client_link', 'Project', p._id);
  res.json({ token, path: `/client/${token}` });
});
exports.revokeClientLink = asyncHandler(async (req, res) => { const p = await getLead(req); await Project.updateOne({ _id: p._id }, { $unset: { clientToken: 1 } }); audit(req, 'client_link_revoked', 'Project', p._id); res.json({ message: 'Client link revoked' }); });
exports.publicView = async (req, res, next) => {
  try {
    const token = String(req.params.token || ''); if (!/^[a-f0-9]{48}$/.test(token)) return res.status(404).json({ message: 'Link not found' });
    const p = await als.run({ tenantId: null }, () => Project.findOne({ clientToken: hash(token) }).select('+clientToken'));
    if (!p) return res.status(404).json({ message: 'Link not found' });
    const out = await als.run({ tenantId: String(p.tenantId) }, async () => {
      const tasks = await Task.find({ project: p._id }).select('title status progress dueDate startDate milestone');
      const done = tasks.filter((t) => t.status === 'done').length;
      const pct = tasks.length ? Math.round(tasks.reduce((s, t) => s + (t.status === 'done' ? 100 : t.progress || 0), 0) / tasks.length) : 0;
      const tenant = await require('../models/Tenant').findById(p.tenantId).select('name');
      return { company: tenant?.name, name: p.name, description: p.description, clientName: p.clientName, status: p.status, startDate: p.startDate, endDate: p.endDate, progress: pct, tasksTotal: tasks.length, tasksDone: done,
        milestones: p.milestones.map((m) => ({ title: m.title, dueDate: m.dueDate, done: m.done })), tasks: tasks.map((t) => ({ title: t.title, status: t.status, progress: t.progress, dueDate: t.dueDate, startDate: t.startDate })) };
    });
    res.json(out);
  } catch (e) { next(e); }
};

// ---- recurring tasks (called by the scheduler) ----
exports.runRecurring = async () => {
  const now = new Date();
  const due = await als.run({ tenantId: null }, () => Task.find({ 'recurrence.freq': { $in: ['daily', 'weekly', 'monthly'] }, 'recurrence.nextRun': { $lte: now } }).limit(200));
  let created = 0;
  for (const t of due) {
    await als.run({ tenantId: String(t.tenantId) }, async () => {
      const claim = await Task.findOneAndUpdate({ _id: t._id, 'recurrence.nextRun': t.recurrence.nextRun }, { $set: { 'recurrence.nextRun': work.nextRunFrom(t.recurrence.nextRun, t.recurrence.freq) } }, { new: true });
      if (!claim) return;                                   // another instance already handled it
      if (claim.recurrence.until && claim.recurrence.nextRun > claim.recurrence.until) await Task.updateOne({ _id: t._id }, { $set: { 'recurrence.freq': '' } });
      const span = t.dueDate ? t.dueDate - (t.startDate || t.createdAt) : 0;
      await Task.create({ project: t.project, title: t.title, description: t.description, priority: t.priority, assignee: t.assignee, assignedBy: t.assignedBy, createdBy: t.createdBy, participants: [t.createdBy, t.assignee].filter(Boolean), milestone: t.milestone, estimateMinutes: t.estimateMinutes,
        startDate: t.recurrence.nextRun, dueDate: span ? new Date(t.recurrence.nextRun.getTime() + span) : undefined, recurrence: { freq: '', parent: t._id }, history: [{ action: 'created', note: 'Recurring task generated' }] });
      require('../utils/notify').notify(t.assignee, { title: 'Recurring task', message: t.title, type: 'task', link: '/tasks' }); created++;
    });
  }
  return created;
};
