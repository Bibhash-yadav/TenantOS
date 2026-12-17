// UI-only mirror of the backend policy, used to hide buttons that would be refused.
// The BACKEND (policies.js) is the real enforcement point; never rely on this for security.
export const roleLabel = (r) => ({ super_admin: 'Super Admin', company_admin: 'Company Admin', ceo: 'CEO / Director', hr: 'HR', dept_head: 'Department Head', manager: 'Manager', team_leader: 'Team Leader', employee: 'Employee' }[r] || String(r || '').replace(/_/g, ' '));
const RESET = { super_admin: ['company_admin', 'ceo', 'hr', 'dept_head', 'manager', 'team_leader', 'employee'], company_admin: ['ceo', 'hr', 'dept_head', 'manager', 'team_leader', 'employee'], hr: ['team_leader', 'employee'], team_leader: ['employee'] };
export const canResetUI = (actor, target, tlEnabled) => {
  if (!actor || !target || String(actor._id) === String(target._id)) return false;
  if (actor.role === 'team_leader' && !tlEnabled) return false;
  return (RESET[actor.role] || []).includes(target.role);
};
export const assignableRoles = (actor) => (actor.role === 'hr' ? ['employee', 'team_leader'] : ['employee', 'team_leader', 'manager', 'dept_head', 'hr', 'ceo', 'company_admin']);
export const canChangeRoleUI = (actor, target) => (actor.role === 'company_admin' ? true : actor.role === 'hr' && ['employee', 'team_leader'].includes(target.role));
