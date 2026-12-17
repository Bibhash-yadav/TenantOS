/**
 * Pure authorization policies (no DB access) - unit tested in tests/policies.test.js.
 * Controllers load the facts (roles, company, team membership) and call these functions.
 * actor/target shape: { id, role, tenantId }
 */
const { ROLE_RANK } = require('./constants/permissions');
const rank = (r) => ROLE_RANK[r] || 0;
const same = (a, b) => String(a) === String(b);
const allow = () => ({ allowed: true });
const deny = (reason) => ({ allowed: false, reason });

// ---------------------------------------------------------------- password reset
const RESET_TARGETS = {
  super_admin: ['company_admin', 'ceo', 'hr', 'dept_head', 'manager', 'team_leader', 'employee'],
  company_admin: ['ceo', 'hr', 'dept_head', 'manager', 'team_leader', 'employee'],
  hr: ['team_leader', 'employee'],
  team_leader: ['employee'],                       // only when the company admin enabled it + target is in the leader's team
};
function canResetPassword(actor, target, opts = {}) {
  if (!actor || !target) return deny('Unknown user');
  if (same(actor.id, target.id)) return deny('Use "Change password" for your own account');
  if (target.role === 'super_admin') return deny('Super Admin passwords cannot be reset through this API');
  if (actor.role !== 'super_admin' && !same(actor.tenantId, target.tenantId)) return deny('User belongs to a different company');
  const targets = RESET_TARGETS[actor.role];
  if (!targets) return deny('Your role is not allowed to reset passwords');
  if (!targets.includes(target.role)) return deny('You cannot reset the password of a user with a higher or equal role');
  if (actor.role === 'team_leader') {
    if (!opts.teamLeaderResetEnabled) return deny('Your company admin has not enabled password resets for team leaders');
    if (!opts.targetInActorTeam) return deny('This employee is not a member of your team');
  }
  return allow();
}

// ---------------------------------------------------------------- managing another user's record
function canManageUser(actor, target) {
  if (same(actor.id, target.id)) return allow();
  if (actor.role === 'super_admin') return allow();
  if (!same(actor.tenantId, target.tenantId)) return deny('User belongs to a different company');
  if (target.role === 'super_admin') return deny('Forbidden');
  if (actor.role === 'company_admin') return allow();
  return rank(actor.role) > rank(target.role) ? allow() : deny('You cannot modify a user with a higher or equal role');
}

// ---------------------------------------------------------------- role assignment
const HR_ASSIGNABLE = ['employee', 'team_leader'];
function canAssignRole(actor, target, newRole, actorHasRolesManage) {
  if (!ROLE_RANK[newRole] || newRole === 'super_admin') return deny('Invalid role');
  if (same(actor.id, target.id) && newRole !== actor.role && actor.role !== 'company_admin') return deny('You cannot change your own role');
  if (actorHasRolesManage) {
    if (actor.role === 'company_admin') return allow();
    return rank(newRole) < rank(actor.role) && rank(target.role) < rank(actor.role) ? allow() : deny('You cannot grant a role equal to or above your own');
  }
  if (actor.role === 'hr') {
    return HR_ASSIGNABLE.includes(newRole) && HR_ASSIGNABLE.includes(target.role) ? allow() : deny('HR can only switch users between Employee and Team Leader');
  }
  return deny('You are not allowed to assign roles');
}

// ---------------------------------------------------------------- task assignment / transfer
// Company Admin -> HR | Team Leader | Employee ; HR -> Team Leader ; Team Leader -> Employee (own team members only)
const TASK_TARGETS = { company_admin: ['hr', 'team_leader', 'employee'], hr: ['team_leader'], team_leader: ['employee'] };
const LEGACY_ASSIGNERS = ['manager', 'dept_head'];        // keep the original reporting-chain behaviour
function taskTargetRule(actorRole, targetRole) {
  if (TASK_TARGETS[actorRole]) return TASK_TARGETS[actorRole].includes(targetRole) ? 'allowed' : 'denied';
  if (LEGACY_ASSIGNERS.includes(actorRole)) return 'scope';       // caller must verify reporting-chain scope
  return 'denied';
}

module.exports = { canResetPassword, canManageUser, canAssignRole, taskTargetRule, RESET_TARGETS, TASK_TARGETS, rank };
