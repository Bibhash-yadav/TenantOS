const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { Project, Task, User } = require('../models');
const { notify } = require('../utils/notify');
const { scopeUserIds, inScope } = require('../utils/scope');
const { P } = require('../constants/permissions');
const audit = require('../utils/audit');

// ---------- Projects ----------
const PROJ_POP = [{ path: 'department', select: 'name' }, { path: 'team', select: 'name' }, { path: 'manager', select: 'name' }, { path: 'members', select: 'name' }];
const PROJ_FIELDS = ['name', 'description', 'department', 'team', 'manager', 'members', 'startDate', 'endDate', 'status'];
const pick = (o, ks) => ks.reduce((a, k) => { if (o[k] !== undefined) a[k] = o[k] === '' ? undefined : o[k]; return a; }, {});

async function withProgress(projects) {
  const ids = projects.map((p) => p._id);
  const agg = await Task.aggregate([{ $match: { project: { $in: ids } } }, { $group: { _id: '$project', total: { $sum: 1 }, done: { $sum: { $cond: [{ $eq: ['$status', 'done'] }, 1, 0] } } } }]);
  const m = Object.fromEntries(agg.map((a) => [String(a._id), a]));
  return projects.map((p) => { const a = m[String(p._id)] || { total: 0, done: 0 }; return { ...p.toObject(), taskCount: a.total, doneCount: a.done, progress: a.total ? Math.round((a.done / a.total) * 100) : 0 }; });
}
// Which projects a user may see: admins/CEO all; managers their scope; everyone else only projects they belong to.
async function projectFilter(user) {
  if (user.role === 'company_admin' || user.can(P.PROJECTS_READ_ALL)) return {};
  const own = [{ members: user._id }, { manager: user._id }, { createdBy: user._id }];
  if (!user.can(P.PROJECTS_MANAGE)) return { $or: own };
  const ids = await scopeUserIds(user);
  if (ids === null) return {};                                   // HR etc. can see everyone
  return { $or: [...own, { members: { $in: ids } }, { manager: { $in: ids } }] };
}
exports.listProjects = asyncHandler(async (req, res) => {
  const f = await projectFilter(req.user);
  if (req.query.status) f.status = String(req.query.status);
  res.json(await withProgress(await Project.find(f).populate(PROJ_POP).sort('-createdAt')));
});
exports.getProject = asyncHandler(async (req, res) => {
  const p = await Project.findOne({ _id: req.params.id, ...(await projectFilter(req.user)) }).populate(PROJ_POP);
  if (!p) throw new ApiError(404, 'Project not found');
  const [withP] = await withProgress([p]);
  const tasks = await Task.find({ project: p._id }).select('-history -comments -submissions').populate(LIGHT_POP).sort({ dueDate: 1, createdAt: -1 });
  const lead = isProjectLead(req.user, p);
  if (!lead) { delete withP.costs; delete withP.budget; delete withP.hourlyRate; }
  withP.clientLinkActive = !!(await Project.exists({ _id: p._id, clientToken: { $exists: true, $ne: null } }));
  res.json({ project: withP, tasks: tasks.map(present), perms: { canEdit: lead, canAddMembers: lead || isProjectMember(req.user, p), canRemoveMembers: lead, canCreateTask: req.user.can(P.TASKS_ASSIGN) } });
});
exports.createProject = asyncHandler(async (req, res) => {
  const data = pick(req.body, PROJ_FIELDS);
  if (!String(data.name || '').trim()) throw new ApiError(400, 'Project name is required');
  data.members = [...new Set([...(data.members || []).map((m) => String(m._id || m)), String(req.user._id)])];
  if (!data.manager) data.manager = req.user._id;
  if (data.members.length !== await User.countDocuments({ _id: { $in: data.members }, status: 'active' })) throw new ApiError(400, 'One or more members were not found in your company');
  const p = await Project.create({ ...data, createdBy: req.user._id });
  notify([...(p.members || []), p.manager], { title: 'Added to project', message: `You were added to project "${p.name}"`, type: 'project', link: '/projects' });
  audit(req, 'create', 'Project', p._id);
  res.status(201).json(await Project.findById(p._id).populate(PROJ_POP));
});
exports.updateProject = asyncHandler(async (req, res) => {
  const p = await Project.findById(req.params.id);
  if (!p) throw new ApiError(404, 'Project not found');
  if (!req.user.can(P.PROJECTS_READ_ALL) && String(p.manager) !== String(req.user._id) && String(p.createdBy) !== String(req.user._id) && req.user.role !== 'company_admin') throw new ApiError(403, 'Only the project manager can update this project');
  const data = pick(req.body, PROJ_FIELDS);
  if (data.name !== undefined && !String(data.name).trim()) throw new ApiError(400, 'Project name is required');
  if (data.members) data.members = [...new Set(data.members.map((m) => String(m._id || m)))];
  ['department', 'team', 'manager'].forEach((k) => { if (data[k] && data[k]._id) data[k] = data[k]._id; });
  ['department', 'team', 'manager', 'startDate', 'endDate'].forEach((k) => { if (req.body[k] === '' || req.body[k] === null) p[k] = undefined; });
  p.set(data); await p.save();
  notify(p.members, { title: 'Project updated', message: `Project "${p.name}" was updated (status: ${p.status})`, type: 'project', link: '/projects' });
  audit(req, 'update', 'Project', p._id);
  res.json(await Project.findById(p._id).populate(PROJ_POP));
});
exports.deleteProject = asyncHandler(async (req, res) => {
  const p = await Project.findById(req.params.id);
  if (!p) throw new ApiError(404, 'Project not found');
  if (!isProjectLead(req.user, p)) throw new ApiError(403, 'Only the project manager can delete this project');
  await Task.deleteMany({ project: p._id }); await p.deleteOne(); audit(req, 'delete', 'Project', p._id);
  res.json({ message: 'Project deleted' });
});
exports.projectReport = asyncHandler(async (req, res) => {
  const p = await Project.findOne({ _id: req.params.id, ...(await projectFilter(req.user)) }).populate(PROJ_POP);
  if (!p) throw new ApiError(404, 'Project not found');
  const tasks = await Task.find({ project: p._id }).populate('assignee', 'name');
  const by = (k) => tasks.reduce((a, t) => { a[t[k]] = (a[t[k]] || 0) + 1; return a; }, {});
  const now = new Date();
  res.json({ project: p, total: tasks.length, byStatus: by('status'), byPriority: by('priority'), overdue: tasks.filter((t) => t.dueDate && t.dueDate < now && t.status !== 'done').length,
    byAssignee: Object.entries(tasks.reduce((a, t) => { const n = t.assignee?.name || '?'; a[n] = a[n] || { total: 0, done: 0 }; a[n].total++; if (t.status === 'done') a[n].done++; return a; }, {})).map(([name, v]) => ({ name, ...v })) });
});

// Any project member (or the manager / creator / project admins) can bring more colleagues into a project.
const isProjectLead = (u, p) => u.role === 'company_admin' || u.can(P.PROJECTS_READ_ALL) || [p.manager, p.createdBy].some((x) => x && String(x) === String(u._id));
const isProjectMember = (u, p) => (p.members || []).some((m) => String(m) === String(u._id));
exports.addProjectMembers = asyncHandler(async (req, res) => {
  const p = await Project.findById(req.params.id);
  if (!p) throw new ApiError(404, 'Project not found');
  if (!isProjectLead(req.user, p) && !isProjectMember(req.user, p)) throw new ApiError(403, 'Only project members can add people to this project');
  const want = [...new Set((Array.isArray(req.body.userIds) ? req.body.userIds : []).map(String))];
  if (!want.length) throw new ApiError(400, 'Select at least one person');
  const users = await User.find({ _id: { $in: want }, status: 'active' }).select('name role');
  if (users.length !== want.length) throw new ApiError(400, 'One or more people were not found in your company');
  if (users.some((u) => u.role === 'super_admin')) throw new ApiError(400, 'Invalid user');
  const fresh = users.filter((u) => !isProjectMember(u, p));
  if (!fresh.length) throw new ApiError(409, 'Everyone selected is already in this project');
  p.members.push(...fresh.map((u) => u._id)); await p.save();
  notify(fresh.map((u) => u._id), { title: 'Added to project', message: `${req.user.name} added you to project "${p.name}"`, type: 'project', link: '/projects' });
  audit(req, 'add_members', 'Project', p._id, { users: fresh.map((u) => u.name) });
  res.json(await Project.findById(p._id).populate(PROJ_POP));
});
exports.removeProjectMember = asyncHandler(async (req, res) => {
  const p = await Project.findById(req.params.id);
  if (!p) throw new ApiError(404, 'Project not found');
  if (!isProjectLead(req.user, p)) throw new ApiError(403, 'Only the project manager can remove members');
  if (!isProjectMember({ _id: req.params.userId }, p)) throw new ApiError(404, 'Not a member of this project');
  p.members = p.members.filter((m) => String(m) !== String(req.params.userId)); await p.save();
  audit(req, 'remove_member', 'Project', p._id, { user: req.params.userId });
  res.json(await Project.findById(p._id).populate(PROJ_POP));
});

// ---------- Tasks (hierarchical: Company Admin -> HR -> Team Leader -> Employee) ----------
const path = require('path');
const fs = require('fs');
const upload = require('../middleware/upload');
const { taskTargetRule } = require('../policies');
const { ledTeamMemberIds } = require('../utils/scope');

const LIGHT_POP = [{ path: 'project', select: 'name' }, { path: 'assignee', select: 'name employeeId role' }, { path: 'assignedBy', select: 'name' }, { path: 'createdBy', select: 'name' }];
const FULL_POP = [...LIGHT_POP, { path: 'completedBy', select: 'name' }, { path: 'comments.user', select: 'name' }, { path: 'participants', select: 'name role' }];
const PRIORITIES = ['low', 'medium', 'high', 'urgent'];
const idOf = (x) => String(x && x._id ? x._id : x || '');
const str = (v, max) => String(v ?? '').trim().slice(0, max);
const nice = (r) => String(r).replace('_', ' ');

const filesOf = (req) => (req.files || []).map((f) => ({ path: path.relative(upload.ROOT, f.path), originalName: f.originalname, mime: f.mimetype, size: f.size }));
const discard = (req) => (req.files || []).forEach((f) => fs.unlink(f.path, () => {}));
const withCleanup = (fn) => asyncHandler(async (req, res) => { try { await fn(req, res); } catch (e) { discard(req); throw e; } });
// never expose server-side storage paths
const present = (doc) => { const o = doc.toObject ? doc.toObject() : doc; (o.attachments || []).forEach((f) => delete f.path); (o.submissions || []).forEach((s) => (s.files || []).forEach((f) => delete f.path)); return o; };
const hist = (req, action, extra = {}) => ({ action, by: req.user._id, byName: req.user.name, at: new Date(), ...extra });

async function canViewTask(user, t) {
  if (user.role === 'company_admin' || user.can(P.PROJECTS_READ_ALL)) return true;
  const me = String(user._id);
  if ([t.assignee, t.assignedBy, t.createdBy].some((x) => x && idOf(x) === me)) return true;
  if ((t.participants || []).some((p) => idOf(p) === me)) return true;
  if (t.project && await Project.exists({ _id: idOf(t.project), members: user._id })) return true;   // project collaborators
  if (user.role === 'hr') return false;                           // HR sees only tasks it handled, not the whole company
  if (user.can(P.TASKS_ASSIGN)) return inScope(user, idOf(t.assignee));
  return false;
}

// Authorization for "actor hands a task to target" - used for create AND transfer.
async function assertCanAssign(actor, target) {
  if (!target || target.status !== 'active') throw new ApiError(400, 'Assignee not found in your company or not active');
  if (String(target._id) === String(actor._id)) throw new ApiError(400, 'You cannot assign a task to yourself');
  const rule = taskTargetRule(actor.role, target.role);
  if (rule === 'denied') throw new ApiError(403, `A ${nice(actor.role)} cannot assign tasks to a ${nice(target.role)}`);
  if (rule === 'scope' && !(await inScope(actor, target._id))) throw new ApiError(403, 'You can only assign tasks to people in your team');
  if (actor.role === 'team_leader' && !(await ledTeamMemberIds(actor)).includes(String(target._id))) throw new ApiError(403, 'You can only assign tasks to employees in your own teams');
}

exports.assignable = asyncHandler(async (req, res) => {
  const me = req.user, role = me.role; let q = null;
  if (role === 'company_admin') q = { role: { $in: ['hr', 'team_leader', 'employee'] } };
  else if (role === 'hr') q = { role: 'team_leader' };
  else if (role === 'team_leader') q = { _id: { $in: await ledTeamMemberIds(me) } };
  else if (me.can(P.TASKS_ASSIGN)) { const ids = await scopeUserIds(me); q = ids ? { _id: { $in: ids } } : {}; }
  if (!q) return res.json([]);
  res.json(await User.find({ ...q, status: 'active', _id: { ...(q._id || {}), $ne: me._id } }).select('name employeeId role designation team').populate('designation team', 'name').sort('name'));
});

exports.listTasks = asyncHandler(async (req, res) => {
  const me = req.user, view = req.query.view || (req.query.mine === 'true' ? 'mine' : 'tracking');
  const f = {};
  if (view === 'mine') f.assignee = me._id;
  else if (view === 'incoming') { f.assignee = me._id; f.status = 'todo'; }
  else if (me.role === 'company_admin' || me.can(P.PROJECTS_READ_ALL)) { /* whole company */ }
  else if (me.role === 'hr') f.participants = me._id;
  else if (me.can(P.TASKS_ASSIGN)) { const ids = (await scopeUserIds(me)) || []; f.$or = [{ participants: me._id }, { assignee: { $in: ids } }]; }
  else f.assignee = me._id;
  ['status', 'project', 'priority'].forEach((k) => { if (req.query[k] && view !== 'incoming') f[k] = String(req.query[k]); });
  if (req.query.assignee && view === 'tracking') f.assignee = String(req.query.assignee);
  res.json(await Task.find(f).select('-history -comments -submissions').populate(LIGHT_POP).sort({ dueDate: 1, createdAt: -1 }).limit(500).then((a) => a.map(present)));
});

exports.getTask = asyncHandler(async (req, res) => {
  const t = await Task.findById(req.params.id).populate(FULL_POP);
  if (!t || !(await canViewTask(req.user, t))) throw new ApiError(404, 'Task not found');
  const me = String(req.user._id), mine = idOf(t.assignee) === me, admin = req.user.role === 'company_admin';
  const reviewer = [t.assignedBy, t.createdBy].some((x) => x && idOf(x) === me) || admin;
  res.json({ ...present(t), perms: {
    isHolder: mine,
    canTransfer: (mine || admin) && ['todo', 'in_progress'].includes(t.status) && req.user.can(P.TASKS_ASSIGN),
    canSubmit: mine && ['todo', 'in_progress'].includes(t.status),
    canReview: reviewer && !mine && t.status === 'review',
    canEdit: (admin || [t.assignedBy, t.createdBy].some((x) => x && idOf(x) === me)) && t.status !== 'done',
    canDelete: admin || idOf(t.createdBy) === me,
  } });
});


// ---- planning fields: start date, dependencies, recurrence, milestone, estimate ----
async function planFields(body, taskId) {
  const out = {};
  if (body.startDate !== undefined) { const d = body.startDate ? new Date(body.startDate) : null; if (d && isNaN(d)) throw new ApiError(400, 'Invalid start date'); out.startDate = d || undefined; }
  if (body.estimateMinutes !== undefined) out.estimateMinutes = Math.max(0, Math.round(+body.estimateMinutes || 0)) || undefined;
  if (body.milestone !== undefined) out.milestone = body.milestone || undefined;
  if (body.recurrence !== undefined) {
    const fr = body.recurrence?.freq || '';
    if (!['', 'daily', 'weekly', 'monthly'].includes(fr)) throw new ApiError(400, 'Invalid recurrence');
    out.recurrence = fr ? { freq: fr, until: body.recurrence.until ? new Date(body.recurrence.until) : undefined, nextRun: nextRunFrom(new Date(), fr) } : { freq: '' };
  }
  if (body.dependsOn !== undefined) {
    let ids = Array.isArray(body.dependsOn) ? body.dependsOn.map(String) : [];
    ids = [...new Set(ids)].filter((i) => !taskId || i !== String(taskId));
    const found = await Task.find({ _id: { $in: ids } }).select('dependsOn');       // tenant-scoped: cross-company ids are dropped
    if (found.length !== ids.length) throw new ApiError(400, 'A dependency task was not found');
    if (taskId) { // cycle check: walk the prerequisites of each dependency looking for this task
      const seen = new Set(); const stack = [...ids];
      while (stack.length) { const cur = stack.pop(); if (cur === String(taskId)) throw new ApiError(400, 'Dependencies cannot form a cycle'); if (seen.has(cur)) continue; seen.add(cur); const t = await Task.findById(cur).select('dependsOn'); (t?.dependsOn || []).forEach((d) => stack.push(String(d))); }
    }
    out.dependsOn = ids;
  }
  return out;
}
function nextRunFrom(d, freq) { const x = new Date(d); if (freq === 'daily') x.setDate(x.getDate() + 1); else if (freq === 'weekly') x.setDate(x.getDate() + 7); else if (freq === 'monthly') x.setMonth(x.getMonth() + 1); return x; }
exports.nextRunFrom = nextRunFrom;
async function assertDepsDone(t) {
  if (!t.dependsOn?.length) return;
  const open = await Task.find({ _id: { $in: t.dependsOn }, status: { $ne: 'done' } }).select('title');
  if (open.length) throw new ApiError(409, `Blocked by unfinished task(s): ${open.map((o) => o.title).join(', ')}`);
}

exports.createTask = withCleanup(async (req, res) => {
  const title = str(req.body.title, 200);
  if (title.length < 2) throw new ApiError(400, 'Task title is required');
  const priority = req.body.priority || 'medium';
  if (!PRIORITIES.includes(priority)) throw new ApiError(400, 'Invalid priority');
  const due = req.body.dueDate ? new Date(req.body.dueDate) : undefined;
  if (due && isNaN(due)) throw new ApiError(400, 'Invalid deadline');
  const target = await User.findById(str(req.body.assignee, 40));
  await assertCanAssign(req.user, target);
  if (req.body.project) { if (!(await Project.findById(str(req.body.project, 40)))) throw new ApiError(404, 'Project not found'); }
  const t = await Task.create({
    project: req.body.project || undefined, title, description: str(req.body.description, 5000), priority, dueDate: due, ...(await planFields(typeof req.body.recurrence === 'string' ? { ...req.body, recurrence: JSON.parse(req.body.recurrence || '{}'), dependsOn: [].concat(req.body.dependsOn || []) } : { ...req.body, dependsOn: [].concat(req.body.dependsOn || []) })),
    assignee: target._id, assignedBy: req.user._id, createdBy: req.user._id, participants: [req.user._id, target._id], attachments: filesOf(req),
    history: [hist(req, 'created', { note: title }), hist(req, 'assigned', { to: target._id, toName: target.name })],
  });
  notify(target._id, { title: req.user.role === 'company_admin' && target.role === 'hr' ? 'Incoming task' : 'New task assigned', message: `${req.user.name} assigned you "${title}"`, type: 'task', link: '/tasks' });
  audit(req, 'create', 'Task', t._id, { assignee: target.name });
  res.status(201).json(present(await Task.findById(t._id).populate(FULL_POP)));
});

exports.transferTask = asyncHandler(async (req, res) => {
  const t = await Task.findById(req.params.id);
  if (!t) throw new ApiError(404, 'Task not found');
  const me = String(req.user._id);
  if (String(t.assignee) !== me && req.user.role !== 'company_admin') throw new ApiError(403, 'Only the person currently holding this task can transfer it');
  if (!['todo', 'in_progress'].includes(t.status)) throw new ApiError(409, 'Only open tasks can be transferred');
  const target = await User.findById(str(req.body.assignee, 40));
  await assertCanAssign(req.user, target);
  if (String(target._id) === String(t.assignee)) throw new ApiError(400, 'Task is already assigned to this person');
  const prev = await User.findById(t.assignee).select('name');
  // title, description, deadline, priority and attachments are deliberately NOT touched
  t.assignee = target._id; t.assignedBy = req.user._id; t.status = 'todo'; t.progress = 0;
  t.participants.addToSet(req.user._id, target._id);
  t.history.push(hist(req, 'transferred', { to: target._id, toName: target.name, note: str(req.body.note, 1000), meta: { from: prev?.name } }));
  await t.save();
  notify(target._id, { title: 'Task received', message: `${req.user.name} transferred "${t.title}" to you`, type: 'task', link: '/tasks' });
  if (t.createdBy && String(t.createdBy) !== me) notify(t.createdBy, { title: 'Task transferred', message: `"${t.title}" moved from ${prev?.name} to ${target.name}`, type: 'task', link: '/tasks' });
  audit(req, 'transfer', 'Task', t._id, { from: prev?.name, to: target.name });
  res.json(present(await Task.findById(t._id).populate(FULL_POP)));
});

exports.updateTask = asyncHandler(async (req, res) => {
  const t = await Task.findById(req.params.id);
  if (!t) throw new ApiError(404, 'Task not found');
  const me = String(req.user._id);
  const isHolder = String(t.assignee) === me;
  const isEditor = req.user.role === 'company_admin' || [t.createdBy, t.assignedBy].some((x) => x && String(x) === me);
  if (!isHolder && !isEditor) throw new ApiError(403, 'Forbidden');
  const b = req.body;
  if (b.status !== undefined || b.progress !== undefined) {
    if ((b.status === 'in_progress' || Number(b.progress) > 0) && isHolder) await assertDepsDone(t);
    if (!isHolder) throw new ApiError(403, 'Only the person holding the task can update its progress');
    if (['review', 'done'].includes(t.status)) throw new ApiError(409, 'This task is already submitted or completed');
    if (b.status !== undefined && b.status !== t.status) {
      if (!['todo', 'in_progress'].includes(b.status)) throw new ApiError(400, 'Use "Submit work" to finish a task');
      t.history.push(hist(req, 'status_changed', { meta: { from: t.status, to: b.status } })); t.status = b.status;
    }
    if (b.progress !== undefined) {
      const n = Number(b.progress);
      if (!Number.isFinite(n) || n < 0 || n > 100) throw new ApiError(400, 'Progress must be 0-100');
      const note = str(b.note, 500);
      if (n !== t.progress || note) {
        t.progress = Math.round(n); t.history.push(hist(req, 'progress_updated', { note: note || undefined, meta: { progress: t.progress } }));
        if (note) t.comments.push({ user: req.user._id, text: `Progress ${t.progress}%: ${note}` });
        notify([t.assignedBy, t.createdBy].filter((x) => x && String(x) !== me), { title: 'Task progress', message: `${req.user.name} updated "${t.title}" to ${t.progress}%`, type: 'task', link: '/tasks' });
      }
      if (t.progress > 0 && t.status === 'todo') { t.status = 'in_progress'; t.history.push(hist(req, 'status_changed', { meta: { from: 'todo', to: 'in_progress' } })); }
    }
  }
  const planKeys = ['startDate', 'dependsOn', 'recurrence', 'milestone', 'estimateMinutes'].filter((k) => b[k] !== undefined);
  if (planKeys.length) { if (!isEditor || t.status === 'done') throw new ApiError(403, 'You cannot edit this task'); t.set(await planFields(b, t._id)); }
  const edits = ['title', 'description', 'priority', 'dueDate'].filter((k) => b[k] !== undefined);
  if (edits.length) {
    if (!isEditor || t.status === 'done') throw new ApiError(403, 'You cannot edit this task');
    if (b.title !== undefined) { const v = str(b.title, 200); if (v.length < 2) throw new ApiError(400, 'Title is required'); t.title = v; }
    if (b.description !== undefined) t.description = str(b.description, 5000);
    if (b.priority !== undefined) { if (!PRIORITIES.includes(b.priority)) throw new ApiError(400, 'Invalid priority'); t.priority = b.priority; }
    if (b.dueDate !== undefined) { const d = b.dueDate ? new Date(b.dueDate) : undefined; if (d && isNaN(d)) throw new ApiError(400, 'Invalid deadline'); t.dueDate = d; }
    t.history.push(hist(req, 'edited', { note: edits.join(', ') }));
  }
  await t.save();
  res.json(present(await Task.findById(t._id).populate(FULL_POP)));
});

exports.submitWork = withCleanup(async (req, res) => {
  const t = await Task.findById(req.params.id);
  if (!t) throw new ApiError(404, 'Task not found');
  if (String(t.assignee) !== String(req.user._id)) throw new ApiError(403, 'Only the person holding the task can submit work');
  if (!['todo', 'in_progress'].includes(t.status)) throw new ApiError(409, 'This task is already submitted or completed');
  await assertDepsDone(t);
  const note = str(req.body.note, 2000), files = filesOf(req);
  if (!note && !files.length) throw new ApiError(400, 'Add a note or attach your completed work');
  t.submissions.push({ by: req.user._id, byName: req.user.name, note, files });
  t.status = 'review'; t.progress = 100; t.submittedAt = new Date();
  t.history.push(hist(req, 'submitted', { note }));
  await t.save();
  notify([t.assignedBy, t.createdBy].filter((x) => x && String(x) !== String(req.user._id)), { title: 'Work submitted', message: `${req.user.name} submitted "${t.title}" for review`, type: 'task', link: '/tasks' });
  audit(req, 'submit', 'Task', t._id);
  res.json(present(await Task.findById(t._id).populate(FULL_POP)));
});

exports.reviewTask = asyncHandler(async (req, res) => {
  const t = await Task.findById(req.params.id);
  if (!t) throw new ApiError(404, 'Task not found');
  const me = String(req.user._id);
  const reviewer = req.user.role === 'company_admin' || [t.assignedBy, t.createdBy].some((x) => x && String(x) === me);
  if (!reviewer || String(t.assignee) === me) throw new ApiError(403, 'Only the person who assigned this task can review it');
  if (t.status !== 'review') throw new ApiError(409, 'Task is not waiting for review');
  const note = str(req.body.note, 1000);
  const doer = await User.findById(t.assignee).select('name');
  if (req.body.approve === true) {
    t.status = 'done'; t.progress = 100; t.completedAt = new Date(); t.completedBy = t.assignee; t.reviewNote = note;
    t.history.push(hist(req, 'completed', { to: t.assignee, toName: doer?.name, note }));
  } else {
    if (!note) throw new ApiError(400, 'Please explain what needs to change');
    t.status = 'in_progress'; t.progress = Math.min(t.progress, 90); t.reviewNote = note;
    t.history.push(hist(req, 'returned', { to: t.assignee, toName: doer?.name, note }));
  }
  await t.save();
  notify(t.assignee, { title: t.status === 'done' ? 'Task approved' : 'Task returned', message: `"${t.title}" was ${t.status === 'done' ? 'approved' : 'sent back'} by ${req.user.name}${note ? `: ${note}` : ''}`, type: 'task', link: '/tasks' });
  audit(req, t.status === 'done' ? 'approve' : 'return', 'Task', t._id);
  res.json(present(await Task.findById(t._id).populate(FULL_POP)));
});

exports.downloadFile = asyncHandler(async (req, res) => {
  const t = await Task.findById(req.params.id);
  if (!t || !(await canViewTask(req.user, t))) throw new ApiError(404, 'Task not found');
  const all = [...t.attachments, ...t.submissions.flatMap((s) => s.files)];
  const f = all.find((x) => String(x._id) === req.params.fileId);
  if (!f) throw new ApiError(404, 'File not found');
  const abs = path.resolve(upload.ROOT, f.path);
  if (!abs.startsWith(path.resolve(upload.ROOT, String(req.user.tenantId)) + path.sep)) throw new ApiError(403, 'Forbidden');   // tenant folder jail
  audit(req, 'download', 'TaskFile', t._id, { file: f.originalName });
  res.download(abs, f.originalName);
});

exports.commentTask = asyncHandler(async (req, res) => {
  const t = await Task.findById(req.params.id);
  if (!t || !(await canViewTask(req.user, t))) throw new ApiError(404, 'Task not found');
  const text = str(req.body.text, 2000);
  if (!text) throw new ApiError(400, 'Comment cannot be empty');
  t.comments.push({ user: req.user._id, text }); await t.save();
  notify([t.assignee, t.assignedBy, t.createdBy].filter((x) => x && String(x) !== String(req.user._id)), { title: 'New comment', message: `${req.user.name} commented on "${t.title}"`, type: 'task', link: '/tasks' });
  res.json(present(await Task.findById(t._id).populate(FULL_POP)));
});

exports.deleteTask = asyncHandler(async (req, res) => {
  const t = await Task.findById(req.params.id);
  if (!t) throw new ApiError(404, 'Task not found');
  if (req.user.role !== 'company_admin' && String(t.createdBy || t.assignedBy) !== String(req.user._id)) throw new ApiError(403, 'Only the task creator or company admin can delete a task');
  [...t.attachments, ...t.submissions.flatMap((s) => s.files)].forEach((f) => fs.unlink(path.resolve(upload.ROOT, f.path), () => {}));
  await t.deleteOne(); audit(req, 'delete', 'Task', t._id, { title: t.title });
  res.json({ message: 'Task deleted' });
});

// Team leader / manager view: task counts per person
exports.teamProgress = asyncHandler(async (req, res) => {
  const ids = await scopeUserIds(req.user);
  const mongoose = require('mongoose');
  const m = req.user.role === 'hr' ? { participants: req.user._id } : ids ? { assignee: { $in: ids.map((i) => new mongoose.Types.ObjectId(i)) } } : {};
  const agg = await Task.aggregate([{ $match: m }, { $group: { _id: { a: '$assignee', s: '$status' }, n: { $sum: 1 } } }]);
  const users = await User.find({ _id: { $in: [...new Set(agg.map((a) => a._id.a))] } }).select('name');
  const nm = Object.fromEntries(users.map((u) => [String(u._id), u.name]));
  const out = {};
  agg.forEach((a) => { const k = String(a._id.a); out[k] = out[k] || { name: nm[k], todo: 0, in_progress: 0, review: 0, done: 0 }; out[k][a._id.s] = a.n; });
  res.json(Object.values(out));
});

exports._projectFilter = projectFilter; exports._isProjectLead = isProjectLead; exports._isProjectMember = isProjectMember;
