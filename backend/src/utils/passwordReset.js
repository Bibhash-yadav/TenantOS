const bcrypt = require('bcryptjs');
const { User, Session } = require('../models');
const { canResetPassword } = require('../policies');
const { tempPassword } = require('./tokens');
const ApiError = require('./ApiError');
const audit = require('./audit');
const { notify } = require('./notify');
const { ledTeamMemberIds } = require('./scope');

const facts = (u) => ({ id: String(u._id), role: u.role, tenantId: u.tenantId ? String(u.tenantId) : undefined });

// Single enforcement point for every password reset (company route AND platform route).
// Every attempt - allowed or denied - is written to the audit log (action reset_password / reset_password_denied).
module.exports = async function resetPassword(req, target, { tenant } = {}) {
  const actor = req.user;
  const opts = {};
  if (actor.role === 'team_leader') {
    opts.teamLeaderResetEnabled = !!tenant?.settings?.allowTeamLeaderPasswordReset;
    opts.targetInActorTeam = (await ledTeamMemberIds(actor)).includes(String(target._id));
  }
  const verdict = canResetPassword(facts(actor), facts(target), opts);
  const meta = { targetId: String(target._id), targetName: target.name, targetEmail: target.email, targetRole: target.role, actorRole: actor.role };
  if (!verdict.allowed) {
    await audit(req, 'reset_password_denied', 'User', target._id, { ...meta, reason: verdict.reason }, target.tenantId);
    throw new ApiError(403, verdict.reason);
  }
  const pw = tempPassword();
  await User.updateOne({ _id: target._id }, { $set: { password: await bcrypt.hash(pw, 12), mustChangePassword: true, passwordChangedAt: new Date(), failedLogins: 0 }, $unset: { lockUntil: 1 }, $inc: { tokenVersion: 1 } });
  await Session.deleteMany({ user: target._id });
  await audit(req, 'reset_password', 'User', target._id, meta, target.tenantId);
  return { temporaryPassword: pw };
};
