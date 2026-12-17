// Pure-logic tests (no database): node --test tests/policies.test.js
const { test } = require('node:test');
const assert = require('node:assert');
const { canResetPassword, canManageUser, canAssignRole, taskTargetRule } = require('../src/policies');
const { computeTerm, validTransactionId, canTransition } = require('../src/utils/subscriptionRules');

const T1 = 'tenantA', T2 = 'tenantB';
const u = (id, role, tenantId = T1) => ({ id, role, tenantId });
const SA = u('sa', 'super_admin', undefined), CA = u('ca', 'company_admin'), HR = u('hr', 'hr'), TL = u('tl', 'team_leader'), EMP = u('e1', 'employee');

test('password reset: full role matrix', () => {
  const cases = [
    // [actor, target, expected]
    [SA, CA, true], [SA, HR, true], [SA, TL, true], [SA, EMP, true], [SA, u('x', 'super_admin', undefined), false],
    [CA, HR, true], [CA, TL, true], [CA, EMP, true], [CA, u('ca2', 'company_admin'), false], [CA, SA, false],
    [HR, CA, false], [HR, SA, false], [HR, u('hr2', 'hr'), false], [HR, TL, true], [HR, EMP, true], [HR, u('ceo', 'ceo'), false],
    [TL, CA, false], [TL, HR, false], [TL, u('tl2', 'team_leader'), false], [EMP, u('e2', 'employee'), false], [EMP, TL, false], [EMP, HR, false], [EMP, CA, false],
  ];
  for (const [a, t, exp] of cases) assert.equal(canResetPassword(a, t).allowed, exp, `${a.role} -> ${t.role} expected ${exp}`);
});
test('password reset: cannot reset yourself or cross-company', () => {
  assert.equal(canResetPassword(HR, HR).allowed, false);
  assert.equal(canResetPassword(CA, u('h2', 'hr', T2)).allowed, false);
  assert.equal(canResetPassword(HR, u('e9', 'employee', T2)).allowed, false);
  assert.equal(canResetPassword(SA, u('h2', 'hr', T2)).allowed, true);       // super admin spans companies
});
test('password reset: team leader needs company flag AND team membership', () => {
  assert.equal(canResetPassword(TL, EMP).allowed, false);
  assert.equal(canResetPassword(TL, EMP, { teamLeaderResetEnabled: true }).allowed, false);
  assert.equal(canResetPassword(TL, EMP, { teamLeaderResetEnabled: true, targetInActorTeam: false }).allowed, false);
  assert.equal(canResetPassword(TL, EMP, { teamLeaderResetEnabled: true, targetInActorTeam: true }).allowed, true);
});
test('manage user: HR cannot modify company admin / CEO, can modify TL & employees', () => {
  assert.equal(canManageUser(HR, CA).allowed, false);
  assert.equal(canManageUser(HR, u('c', 'ceo')).allowed, false);
  assert.equal(canManageUser(HR, TL).allowed, true);
  assert.equal(canManageUser(HR, EMP).allowed, true);
  assert.equal(canManageUser(TL, HR).allowed, false);
  assert.equal(canManageUser(CA, HR).allowed, true);
  assert.equal(canManageUser(HR, u('hr3', 'hr', T2)).allowed, false);
});
test('role assignment: HR limited to employee<->team_leader; nobody escalates', () => {
  assert.equal(canAssignRole(HR, EMP, 'team_leader', false).allowed, true);
  assert.equal(canAssignRole(HR, TL, 'employee', false).allowed, true);
  assert.equal(canAssignRole(HR, EMP, 'hr', false).allowed, false);
  assert.equal(canAssignRole(HR, EMP, 'company_admin', false).allowed, false);
  assert.equal(canAssignRole(HR, CA, 'employee', false).allowed, false);
  assert.equal(canAssignRole(TL, EMP, 'team_leader', false).allowed, false);
  assert.equal(canAssignRole(CA, EMP, 'hr', true).allowed, true);
  assert.equal(canAssignRole(CA, EMP, 'super_admin', true).allowed, false);
  assert.equal(canAssignRole(u('m', 'manager'), EMP, 'company_admin', true).allowed, false);   // manager with roles.manage cannot mint admins
});
test('task hierarchy: CA -> HR/TL/EMP, HR -> TL only, TL -> EMP only', () => {
  assert.equal(taskTargetRule('company_admin', 'hr'), 'allowed');
  assert.equal(taskTargetRule('company_admin', 'team_leader'), 'allowed');
  assert.equal(taskTargetRule('company_admin', 'employee'), 'allowed');
  assert.equal(taskTargetRule('company_admin', 'company_admin'), 'denied');
  assert.equal(taskTargetRule('hr', 'team_leader'), 'allowed');
  assert.equal(taskTargetRule('hr', 'employee'), 'denied');
  assert.equal(taskTargetRule('hr', 'company_admin'), 'denied');
  assert.equal(taskTargetRule('team_leader', 'employee'), 'allowed');
  assert.equal(taskTargetRule('team_leader', 'hr'), 'denied');
  assert.equal(taskTargetRule('employee', 'employee'), 'denied');
  assert.equal(taskTargetRule('manager', 'employee'), 'scope');
});
test('subscription: term calculation, renewals and transaction ids', () => {
  const now = new Date('2026-01-01T00:00:00Z');
  const plan = { _id: 'p1', durationDays: 30 };
  const fresh = computeTerm({ now, plan, currentPlanId: 'free' });
  assert.equal(fresh.expiresAt.toISOString(), '2026-01-31T00:00:00.000Z'); assert.equal(fresh.renewing, false);
  const renew = computeTerm({ now, plan, currentPlanId: 'p1', currentExpiry: new Date('2026-01-11T00:00:00Z'), currentStart: new Date('2025-12-12T00:00:00Z') });
  assert.equal(renew.expiresAt.toISOString(), '2026-02-10T00:00:00.000Z'); assert.equal(renew.renewing, true);
  const expired = computeTerm({ now, plan, currentPlanId: 'p1', currentExpiry: new Date('2025-12-01T00:00:00Z') });
  assert.equal(expired.renewing, false);
  assert.ok(validTransactionId('UTR123456789') && validTransactionId('pay_abc-123/9'));
  assert.ok(!validTransactionId('') && !validTransactionId('ab') && !validTransactionId('<script>alert(1)</script>'));
  assert.ok(canTransition('pending', 'paid') && canTransition('pending', 'rejected'));
  assert.ok(!canTransition('paid', 'paid') && !canTransition('rejected', 'paid') && !canTransition('paid', 'rejected'));
});
