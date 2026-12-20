const test = require('node:test'); const assert = require('node:assert');
const Module = require('module');
// Stub the DB-bound modules so the guard's decision logic can be tested without MongoDB
const calls = { tenantUpdate: 0, userUpdate: 0, notify: 0 };
const stubs = {
  '../models/Tenant': { findOneAndUpdate: async (f, u) => { calls.tenantUpdate++; return { ...u }; }, find: async () => [] },
  '../models/User': { updateMany: async () => { calls.userUpdate++; } },
  '../context': { als: { run: (_c, fn) => fn() } },
  './notify': { notifyPerm: async () => { calls.notify++; } },
  '../constants/permissions': { P: { SUBSCRIPTION_MANAGE: 'subscription.manage' } },
};
const orig = Module._load;
Module._load = function (req, parent, ...r) { return (parent?.filename || '').endsWith('subscriptionGuard.js') && stubs[req] ? stubs[req] : orig.call(this, req, parent, ...r); };
const g = require('../src/utils/subscriptionGuard');
Module._load = orig;
const day = 864e5;
test('isExpired only for active tenants past expiry', () => {
  assert.ok(g.isExpired({ status: 'active', planExpiresAt: new Date(Date.now() - day) }));
  assert.ok(!g.isExpired({ status: 'active', planExpiresAt: new Date(Date.now() + day) }));
  assert.ok(!g.isExpired({ status: 'suspended', planExpiresAt: new Date(Date.now() - day) }));
  assert.ok(!g.isExpired({ status: 'active' }));
});
test('suspendIfExpired suspends once and signs out non-admins', async () => {
  const t = { _id: 'a', status: 'active', planExpiresAt: new Date(Date.now() - day) };
  assert.equal(await g.suspendIfExpired(t), true);
  assert.equal(t.status, 'suspended'); assert.equal(t.suspendedReason, 'subscription_expired');
  assert.equal(calls.userUpdate, 1); assert.equal(calls.notify, 1);
  assert.equal(await g.suspendIfExpired(t), false);     // already suspended: no repeat
  assert.equal(calls.tenantUpdate, 1);
});
test('not expired -> untouched', async () => {
  const t = { _id: 'b', status: 'active', planExpiresAt: new Date(Date.now() + day) };
  assert.equal(await g.suspendIfExpired(t), false); assert.equal(t.status, 'active');
});
