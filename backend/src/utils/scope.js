const User = require('../models/User');
const Team = require('../models/Team');
const { SCOPED_ROLES, P } = require('../constants/permissions');

// Active employees that belong to teams led by this user
exports.ledTeamMemberIds = async (user) => {
  const teams = await Team.find({ leader: user._id }).select('_id');
  if (!teams.length) return [];
  const members = await User.find({ $or: [{ teams: { $in: teams.map((t) => t._id) } }, { team: { $in: teams.map((t) => t._id) } }], status: 'active' }).select('_id');
  return members.map((m) => String(m._id));
};

// Returns null when the user may see everyone, else an array of user ids
// (self + reporting chain [+ department for dept heads] [+ members of led teams for team leaders]).
exports.scopeUserIds = async (user) => {
  if (user.can(P.ATTENDANCE_VIEW_ALL) || user.can(P.EMPLOYEES_READ)) return null;
  const ids = new Set([String(user._id)]);
  if (SCOPED_ROLES.includes(user.role)) {
    const all = await User.find({ status: 'active' }).select('_id reportingManager department team');
    const children = {};
    all.forEach((u) => { if (u.reportingManager) (children[String(u.reportingManager)] ||= []).push(String(u._id)); });
    const q = [String(user._id)];
    while (q.length) { const c = q.shift(); (children[c] || []).forEach((k) => { if (!ids.has(k)) { ids.add(k); q.push(k); } }); }
    if (user.role === 'dept_head' && user.department) all.filter((u) => String(u.department) === String(user.department)).forEach((u) => ids.add(String(u._id)));
    if (user.role === 'team_leader') (await exports.ledTeamMemberIds(user)).forEach((i) => ids.add(i));
  }
  return [...ids];
};
exports.inScope = async (user, targetId) => {
  const ids = await exports.scopeUserIds(user);
  return ids === null || ids.includes(String(targetId));
};
