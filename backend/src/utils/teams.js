// Team membership helpers. An employee can belong to SEVERAL teams: `User.teams` is the source of
// truth, `User.team` mirrors the first one (legacy field used by older screens and the employee form).
const User = require('../models/User');

const idList = (u) => [...new Set([...(u.teams || []).map(String), ...(u.team ? [String(u.team)] : [])])];
exports.teamIdsOf = idList;
exports.memberQuery = (teamId) => ({ $or: [{ teams: teamId }, { team: teamId }] });

exports.joinTeam = async (userIds, teamId) => {
  if (!userIds.length) return;
  await User.updateMany({ _id: { $in: userIds } }, { $addToSet: { teams: teamId } });
  await User.updateMany({ _id: { $in: userIds }, team: { $exists: false } }, { $set: { team: teamId } });
};

// remove one user from one team and keep the primary `team` field consistent
exports.leaveTeam = async (userId, teamId) => {
  const u = await User.findById(userId); if (!u) return;
  const left = idList(u).filter((t) => t !== String(teamId));
  await User.updateOne({ _id: u._id }, { $set: { teams: left }, ...(left.length ? { team: left[0] } : {}), ...(left.length ? {} : { $unset: { team: 1 } }) });
};

exports.leaveAll = async (teamId) => {
  const users = await User.find(exports.memberQuery(teamId)).select('_id');
  for (const u of users) await exports.leaveTeam(u._id, teamId);
};
