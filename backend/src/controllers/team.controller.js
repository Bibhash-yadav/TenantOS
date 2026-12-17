const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { Team, User, Department } = require('../models');
const { P } = require('../constants/permissions');
const { notify } = require('../utils/notify');
const audit = require('../utils/audit');
const { joinTeam, leaveTeam, leaveAll, memberQuery, teamIdsOf } = require('../utils/teams');

const MIN_MEMBERS = 2;
const POP = [{ path: 'department', select: 'name' }, { path: 'leader', select: 'name employeeId email' }];
const clean = (s, max) => String(s ?? '').trim().slice(0, max);
const ids = (a) => [...new Set((Array.isArray(a) ? a : []).map(String))];
const canManage = (u) => u.can(P.TEAMS_MANAGE) || u.can(P.ORG_MANAGE);
const seesAll = (u) => canManage(u) || u.can(P.EMPLOYEES_READ) || u.can(P.PROJECTS_READ_ALL) || u.can(P.REPORTS_VIEW);

const entry = (req, action, extra = {}) => ({ action, by: req.user._id, byName: req.user.name, at: new Date(), ...extra });
const push = (teamId, e) => Team.updateOne({ _id: teamId }, { $push: { history: e } });

// Same-company validation is automatic (tenant plugin); these add business rules.
async function loadLeader(leaderId) {
  const leader = await User.findById(leaderId);
  if (!leader || leader.status !== 'active') throw new ApiError(400, 'Team leader not found in your company');
  if (leader.role !== 'team_leader') throw new ApiError(400, `${leader.name} is not a Team Leader. Change their role to Team Leader first.`);
  return leader;
}
async function loadMembers(userIds, { teamId } = {}) {
  const list = ids(userIds);
  if (!list.length) return [];
  const users = await User.find({ _id: { $in: list } });
  if (users.length !== list.length) throw new ApiError(400, 'One or more selected users do not exist in your company');
  for (const u of users) {
    if (u.status !== 'active') throw new ApiError(400, `${u.name} is not an active employee`);
    if (u.role !== 'employee') throw new ApiError(400, `${u.name} is not an Employee (role: ${u.role}). Only employees can be team members.`);
  }
  return users;
}
async function visibleTo(req, team) {
  if (seesAll(req.user)) return true;
  if (String(team.leader) === String(req.user._id)) return true;
  return teamIdsOf(req.user).includes(String(team._id));
}

exports.list = asyncHandler(async (req, res) => {
  const f = {};
  if (!seesAll(req.user)) f.$or = [{ leader: req.user._id }, { _id: { $in: teamIdsOf(req.user) } }];
  if (req.query.department) f.department = String(req.query.department);
  if (req.query.search) f.name = new RegExp(String(req.query.search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  const teams = await Team.find(f).select('-history').populate(POP).sort('name').lean();
  const counts = await Promise.all(teams.map((t) => User.countDocuments({ ...memberQuery(t._id), status: 'active' })));
  res.json({ data: teams.map((t, i) => ({ ...t, memberCount: counts[i] })), total: teams.length });
});

exports.detail = asyncHandler(async (req, res) => {
  const t = await Team.findById(req.params.id).populate(POP);
  if (!t || !(await visibleTo(req, t))) throw new ApiError(404, 'Team not found');
  const members = await User.find({ ...memberQuery(t._id), status: 'active' }).select('name employeeId email phone designation role teams').populate('designation', 'name').populate('teams', 'name').sort('name');
  const out = t.toObject();
  if (!canManage(req.user)) delete out.history;       // history is for HR / admins
  res.json({ team: out, members, canManage: canManage(req.user), isLeader: String(t.leader?._id) === String(req.user._id) });
});

exports.create = asyncHandler(async (req, res) => {
  const name = clean(req.body.name, 100);
  if (name.length < 2) throw new ApiError(400, 'Team name is required');
  const memberIds = ids(req.body.members);
  if (memberIds.length < MIN_MEMBERS) throw new ApiError(400, `A team needs at least ${MIN_MEMBERS} employees`);
  if (req.body.department && !(await Department.findById(req.body.department))) throw new ApiError(400, 'Department not found in your company');
  const leader = req.body.leader ? await loadLeader(req.body.leader) : null;
  const members = await loadMembers(memberIds);
  if (await Team.findOne({ name: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') })) throw new ApiError(409, 'A team with this name already exists');

  const team = await Team.create({ name, description: clean(req.body.description, 1000), department: req.body.department || undefined, leader: leader?._id, createdBy: req.user._id, history: [entry(req, 'created', { note: name })] });
  await joinTeam(members.map((m) => m._id), team._id);
  if (leader) await push(team._id, entry(req, 'leader_assigned', { user: leader._id, userName: leader.name }));
  for (const m of members) await push(team._id, entry(req, 'member_added', { user: m._id, userName: m.name }));
  notify(members.map((m) => m._id), { title: 'Added to a team', message: `You are now part of team "${name}"${leader ? ` led by ${leader.name}` : ''}.`, type: 'team', link: '/teams' });
  if (leader) notify(leader._id, { title: 'Team assigned', message: `You are now Team Leader of "${name}" (${members.length} members).`, type: 'team', link: '/teams' });
  audit(req, 'create', 'Team', team._id, { name, members: members.length, leader: leader?.name });
  res.status(201).json(await Team.findById(team._id).populate(POP));
});

exports.update = asyncHandler(async (req, res) => {
  const t = await Team.findById(req.params.id);
  if (!t) throw new ApiError(404, 'Team not found');
  const changes = [];
  if (req.body.name !== undefined) {
    const name = clean(req.body.name, 100); if (name.length < 2) throw new ApiError(400, 'Team name is required');
    if (name !== t.name) { if (await Team.findOne({ _id: { $ne: t._id }, name })) throw new ApiError(409, 'A team with this name already exists'); changes.push(`name: ${t.name} -> ${name}`); t.name = name; }
  }
  if (req.body.description !== undefined) { t.description = clean(req.body.description, 1000); changes.push('description'); }
  if (req.body.department !== undefined) {
    if (req.body.department && !(await Department.findById(req.body.department))) throw new ApiError(400, 'Department not found in your company');
    t.department = req.body.department || undefined; changes.push('department');
  }
  if (changes.length) t.history.push(entry(req, 'updated', { note: changes.join('; ') }));
  await t.save(); audit(req, 'update', 'Team', t._id, changes);
  res.json(await Team.findById(t._id).populate(POP));
});

exports.remove = asyncHandler(async (req, res) => {
  const t = await Team.findById(req.params.id);
  if (!t) throw new ApiError(404, 'Team not found');
  await leaveAll(t._id);
  await t.deleteOne(); audit(req, 'delete', 'Team', t._id, { name: t.name });
  res.json({ message: 'Team deleted' });
});

exports.addMembers = asyncHandler(async (req, res) => {
  const t = await Team.findById(req.params.id);
  if (!t) throw new ApiError(404, 'Team not found');
  const members = await loadMembers(req.body.userIds, { teamId: t._id });
  if (!members.length) throw new ApiError(400, 'Select at least one employee');
  const fresh = members.filter((m) => !teamIdsOf(m).includes(String(t._id)));
  if (!fresh.length) throw new ApiError(409, 'Selected employees are already members of this team');
  await joinTeam(fresh.map((m) => m._id), t._id);
  for (const m of fresh) await push(t._id, entry(req, 'member_added', { user: m._id, userName: m.name }));
  notify(fresh.map((m) => m._id), { title: 'Added to a team', message: `You were added to team "${t.name}".`, type: 'team', link: '/teams' });
  audit(req, 'add_members', 'Team', t._id, { users: fresh.map((m) => m.name) });
  res.json({ added: fresh.length });
});

exports.removeMember = asyncHandler(async (req, res) => {
  const t = await Team.findById(req.params.id);
  if (!t) throw new ApiError(404, 'Team not found');
  const u = await User.findOne({ _id: req.params.userId, ...memberQuery(t._id) });
  if (!u) throw new ApiError(404, 'This user is not a member of the team');
  await leaveTeam(u._id, t._id);
  await push(t._id, entry(req, 'member_removed', { user: u._id, userName: u.name }));
  notify(u._id, { title: 'Removed from team', message: `You were removed from team "${t.name}".`, type: 'team' });
  audit(req, 'remove_member', 'Team', t._id, { user: u.name });
  const left = await User.countDocuments({ ...memberQuery(t._id), status: 'active' });
  res.json({ message: 'Member removed', remaining: left, warning: left < MIN_MEMBERS ? `Team now has fewer than ${MIN_MEMBERS} members` : undefined });
});

exports.setLeader = asyncHandler(async (req, res) => {
  const t = await Team.findById(req.params.id).populate('leader', 'name');
  if (!t) throw new ApiError(404, 'Team not found');
  const prev = t.leader;
  if (!req.body.leaderId) {
    if (!prev) return res.json(t);
    t.leader = undefined; t.history.push(entry(req, 'leader_removed', { user: prev._id, userName: prev.name })); await t.save();
    audit(req, 'remove_leader', 'Team', t._id, { prev: prev.name });
    return res.json(await Team.findById(t._id).populate(POP));
  }
  const leader = await loadLeader(req.body.leaderId);
  if (prev && String(prev._id) === String(leader._id)) throw new ApiError(400, `${leader.name} is already the leader of this team`);
  t.leader = leader._id;
  t.history.push(entry(req, prev ? 'leader_changed' : 'leader_assigned', { user: leader._id, userName: leader.name, note: prev ? `from ${prev.name}` : undefined }));
  await t.save();
  notify(leader._id, { title: 'Team assigned', message: `You are now Team Leader of "${t.name}".`, type: 'team', link: '/teams' });
  if (prev) notify(prev._id, { title: 'Team leadership changed', message: `You are no longer Team Leader of "${t.name}".`, type: 'team' });
  audit(req, prev ? 'change_leader' : 'assign_leader', 'Team', t._id, { leader: leader.name, prev: prev?.name });
  res.json(await Team.findById(t._id).populate(POP));
});

// Used by the employee controller when a team is set through the employee form, so history stays complete.
exports.recordMembershipChange = async (req, userDoc, oldTeamId, newTeamId) => {
  if (String(oldTeamId || '') === String(newTeamId || '')) return;
  if (oldTeamId) await push(oldTeamId, entry(req, 'member_removed', { user: userDoc._id, userName: userDoc.name }));
  if (newTeamId) await push(newTeamId, entry(req, 'member_added', { user: userDoc._id, userName: userDoc.name }));
};
