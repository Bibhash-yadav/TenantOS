// Run: npm test   (needs devDependency mongodb-memory-server; it downloads a mongod binary on first run)
const { test, before, after } = require('node:test');
const assert = require('node:assert');
process.env.JWT_SECRET = 'test-secret-test-secret-123456';
process.env.NODE_ENV = 'test';
const http = require('http');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

let mongod, server, base;
const call = async (method, path, body, token) => {
  const r = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, body: await r.json().catch(() => ({})) };
};

before(async () => {
  mongod = await MongoMemoryServer.create();
  await require('../src/config/db')(mongod.getUri());
  const { Plan } = require('../src/models');
  const { MODULES } = require('../src/models/Plan');
  await Plan.create({ name: 'Free', price: 0, maxEmployees: 10, modules: MODULES });
  server = http.createServer(require('../src/app')).listen(0);
  base = `http://127.0.0.1:${server.address().port}/api`;
});
after(async () => { server.close(); await mongoose.disconnect(); await mongod.stop(); });

test('tenant A can never read or modify tenant B data', async () => {
  const mk = async (n) => { await call('POST', '/auth/register-company', { companyName: n, adminName: 'Admin ' + n, email: `${n}@x.com`, password: 'Passw0rd!' }); return (await call('POST', '/auth/login', { email: `${n}@x.com`, password: 'Passw0rd!' })).body; };
  const a = await mk('alpha'), b = await mk('beta');
  // each tenant has its own seeded departments
  const da = (await call('GET', '/departments?limit=100', null, a.accessToken)).body;
  const db = (await call('GET', '/departments?limit=100', null, b.accessToken)).body;
  assert.ok(da.total > 0 && db.total > 0);
  const aIds = new Set(da.data.map((d) => d._id));
  assert.ok(db.data.every((d) => !aIds.has(d._id)), 'department ids must not overlap');
  // direct id access across tenants -> 404
  assert.equal((await call('GET', `/departments/${db.data[0]._id}`, null, a.accessToken)).status, 404);
  assert.equal((await call('PUT', `/departments/${db.data[0]._id}`, { name: 'hacked' }, a.accessToken)).status, 404);
  assert.equal((await call('DELETE', `/departments/${db.data[0]._id}`, null, a.accessToken)).status, 404);
  // employees list isolated
  const ea = (await call('GET', '/employees', null, a.accessToken)).body;
  assert.equal(ea.total, 1);
  assert.equal(ea.data[0].email, 'alpha@x.com');
  // body tenantId injection is ignored
  const created = await call('POST', '/departments', { name: 'Evil', tenantId: b.user.tenantId }, a.accessToken);
  assert.equal(created.status, 201);
  assert.equal(created.body.tenantId, a.user.tenantId);
});

test('employees cannot reach admin endpoints; unauthenticated is rejected', async () => {
  assert.equal((await call('GET', '/employees')).status, 401);
  const a = (await call('POST', '/auth/login', { email: 'alpha@x.com', password: 'Passw0rd!' })).body;
  const c = await call('POST', '/employees', { name: 'Emp One', email: 'emp1@x.com' }, a.accessToken);
  assert.equal(c.status, 201);
  const e = (await call('POST', '/auth/login', { email: 'emp1@x.com', password: c.body.temporaryPassword })).body;
  assert.equal((await call('GET', '/employees', null, e.accessToken)).status, 403);
  assert.equal((await call('GET', '/payroll', null, e.accessToken)).status, 403);
  assert.equal((await call('GET', '/platform/stats', null, e.accessToken)).status, 403);
});
