// Full five-role workflow + unauthorized-access tests.  Run: npm test   (needs devDependency mongodb-memory-server)
const { test, before, after } = require('node:test');
const assert = require('node:assert');
process.env.JWT_SECRET = 'test-secret-test-secret-123456';
process.env.NODE_ENV = 'test';
const http = require('http');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

let mongod, server, base, M;
const hdr = (t) => (t ? { Authorization: `Bearer ${t}` } : {});
const call = async (method, path, body, token) => {
  const r = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...hdr(token) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, body: await r.json().catch(() => ({})) };
};
const form = async (method, path, fields, files, token) => {
  const fd = new FormData();
  Object.entries(fields).forEach(([k, v]) => v !== undefined && fd.append(k, v));
  (files || []).forEach(([name, filename, type, content]) => fd.append(name, new Blob([content], { type }), filename));
  const r = await fetch(base + path, { method, headers: hdr(token), body: fd });
  return { status: r.status, body: await r.json().catch(() => ({})) };
};
const login = async (email, password) => (await call('POST', '/auth/login', { email, password })).body;

const ctx = {};   // shared fixtures
before(async () => {
  mongod = await MongoMemoryServer.create();
  await require('../src/config/db')(mongod.getUri());
  M = require('../src/models');
  const { MODULES } = require('../src/models/Plan');
  await M.Plan.create({ name: 'Free', price: 0, maxEmployees: 25, modules: ['employees', 'departments', 'attendance', 'leave', 'tasks'] });
  ctx.pro = await M.Plan.create({ name: 'Professional', price: 2999, durationDays: 30, maxEmployees: 250, modules: MODULES });
  await M.User.create({ name: 'Super', email: 'sa@x.com', password: await bcrypt.hash('Test-only-Passw0rd', 4), role: 'super_admin' });
  server = http.createServer(require('../src/app')).listen(0);
  base = `http://127.0.0.1:${server.address().port}/api`;

  // Company A with all five roles
  await call('POST', '/auth/register-company', { companyName: 'Acme', adminName: 'Alice Admin', email: 'ca@a.com', password: 'Passw0rd!' });
  ctx.sa = (await login('sa@x.com', 'Test-only-Passw0rd')).accessToken;
  ctx.ca = await login('ca@a.com', 'Passw0rd!');
  const mk = async (name, email, role) => {
    const c = await call('POST', '/employees', { name, email, role }, ctx.ca.accessToken);
    assert.equal(c.status, 201, `create ${role}: ${JSON.stringify(c.body)}`);
    const l = await login(email, c.body.temporaryPassword);
    return { id: c.body.user._id, token: l.accessToken, user: l.user };
  };
  ctx.hr = await mk('Hannah HR', 'hr@a.com', 'hr');
  ctx.tl = await mk('Tom Lead', 'tl@a.com', 'team_leader');
  ctx.e1 = await mk('Eve One', 'e1@a.com', 'employee');
  ctx.e2 = await mk('Evan Two', 'e2@a.com', 'employee');
  ctx.e3 = await mk('Ella Outside', 'e3@a.com', 'employee');      // not in any team
  // Company B (isolation checks)
  await call('POST', '/auth/register-company', { companyName: 'Beta', adminName: 'Bob Admin', email: 'ca@b.com', password: 'Passw0rd!' });
  ctx.cb = await login('ca@b.com', 'Passw0rd!');
});
after(async () => { server.close(); await mongoose.disconnect(); await mongod.stop(); });

test('HR creates a team: needs >=2 employees, valid same-company leader, history kept', async () => {
  const bad1 = await call('POST', '/teams', { name: 'Solo', members: [ctx.e1.id] }, ctx.hr.token);
  assert.equal(bad1.status, 400);
  const bad2 = await call('POST', '/teams', { name: 'BadLead', members: [ctx.e1.id, ctx.e2.id], leader: ctx.e3.id }, ctx.hr.token);   // employee is not a team leader
  assert.equal(bad2.status, 400);
  const bobId = (await call('GET', '/employees', null, ctx.cb.accessToken)).body.data[0]._id;
  const bad3 = await call('POST', '/teams', { name: 'Cross', members: [ctx.e1.id, bobId] }, ctx.hr.token);                                 // other company's user
  assert.equal(bad3.status, 400);
  const ok = await call('POST', '/teams', { name: 'Platform', description: 'Core', members: [ctx.e1.id, ctx.e2.id], leader: ctx.tl.id }, ctx.hr.token);
  assert.equal(ok.status, 201, JSON.stringify(ok.body));
  ctx.team = ok.body;
  const d = await call('GET', `/teams/${ctx.team._id}/detail`, null, ctx.hr.token);
  assert.equal(d.body.members.length, 2);
  assert.ok(d.body.team.history.some((h) => h.action === 'created') && d.body.team.history.filter((h) => h.action === 'member_added').length === 2 && d.body.team.history.some((h) => h.action === 'leader_assigned'));
  // employees / non-HR cannot create or modify teams
  assert.equal((await call('POST', '/teams', { name: 'X', members: [ctx.e1.id, ctx.e2.id] }, ctx.e1.token)).status, 403);
  assert.equal((await call('DELETE', `/teams/${ctx.team._id}`, null, ctx.tl.token)).status, 403);
  assert.equal((await call('PUT', `/teams/${ctx.team._id}/leader`, { leaderId: ctx.tl.id }, ctx.e1.token)).status, 403);
  // team leader sees only own team; employee sees own team & leader
  assert.equal((await call('GET', '/teams', null, ctx.tl.token)).body.total, 1);
  const mine = await call('GET', '/auth/me', null, ctx.e1.token);
  assert.equal(mine.body.team.leader.name, 'Tom Lead');
  // remove + re-add member is recorded
  assert.equal((await call('DELETE', `/teams/${ctx.team._id}/members/${ctx.e2.id}`, null, ctx.hr.token)).status, 200);
  assert.equal((await call('POST', `/teams/${ctx.team._id}/members`, { userIds: [ctx.e2.id] }, ctx.hr.token)).status, 200);
  const h = (await call('GET', `/teams/${ctx.team._id}/detail`, null, ctx.hr.token)).body.team.history;
  assert.ok(h.some((x) => x.action === 'member_removed'));
});

test('one employee can belong to several teams at the same time', async () => {
  const t2 = await call('POST', '/teams', { name: 'Guild', members: [ctx.e1.id, ctx.e3.id] }, ctx.hr.token);   // e1 is already in "Platform"
  assert.equal(t2.status, 201, JSON.stringify(t2.body));
  const list = await call('GET', '/teams', null, ctx.hr.token);
  assert.ok(list.body.data.length >= 2);
  const me = await call('GET', '/auth/me', null, ctx.e1.token);
  assert.equal((me.body.teams || []).length, 2, 'e1 sees both teams');
  assert.equal((await call('DELETE', `/teams/${t2.body._id}`, null, ctx.hr.token)).status, 200);
  const me2 = await call('GET', '/auth/me', null, ctx.e1.token);
  assert.equal((me2.body.teams || []).length, 1, 'still in the first team');
});

test('projects: members can add more people; outsiders cannot; project tasks visible to members', async () => {
  const pr = await call('POST', '/projects', { name: 'Apollo', members: [ctx.e1.id] }, ctx.ca.accessToken);
  assert.equal(pr.status, 201, JSON.stringify(pr.body));
  const add = await call('POST', `/projects/${pr.body._id}/members`, { userIds: [ctx.e2.id] }, ctx.e1.token);   // a plain member adds a colleague
  assert.equal(add.status, 200, JSON.stringify(add.body));
  assert.equal((await call('POST', `/projects/${pr.body._id}/members`, { userIds: [ctx.e3.id] }, ctx.e3.token)).status, 403, 'non-member cannot add');
  assert.equal((await call('DELETE', `/projects/${pr.body._id}/members/${ctx.e2.id}`, null, ctx.e1.token)).status, 403, 'plain member cannot remove');
  const d = await call('GET', `/projects/${pr.body._id}`, null, ctx.e2.token);
  assert.equal(d.status, 200); assert.equal(d.body.project.members.length >= 3, true);
  assert.equal((await call('GET', `/projects/${pr.body._id}`, null, ctx.e3.token)).status, 404, 'outsider cannot open it');
  const other = await call('POST', '/projects/' + pr.body._id + '/members', { userIds: [ctx.e3.id] }, ctx.cb.accessToken);
  assert.ok([403, 404].includes(other.status), 'other company cannot touch it');
});

test('task flow: Company Admin -> HR -> Team Leader -> Employee, details preserved, history complete', async () => {
  const due = '2027-03-01';
  const c = await form('POST', '/tasks', { title: 'Quarterly audit', description: 'Audit all vendors', priority: 'urgent', dueDate: due, assignee: ctx.hr.id }, [['files', 'brief.pdf', 'application/pdf', '%PDF-1.4 test']], ctx.ca.accessToken);
  assert.equal(c.status, 201, JSON.stringify(c.body));
  const id = c.body._id;
  const inc = await call('GET', '/tasks?view=incoming', null, ctx.hr.token);
  assert.ok(inc.body.some((t) => t._id === id), 'appears in HR incoming');
  // HR can read all details incl. attachment
  const hd = await call('GET', `/tasks/${id}`, null, ctx.hr.token);
  assert.equal(hd.body.attachments.length, 1); assert.equal(hd.body.attachments[0].path, undefined);
  // hierarchy: HR cannot skip the Team Leader, cannot hand to admin
  assert.equal((await call('POST', `/tasks/${id}/transfer`, { assignee: ctx.e1.id }, ctx.hr.token)).status, 403);
  assert.equal((await call('POST', `/tasks/${id}/transfer`, { assignee: ctx.ca.user._id }, ctx.hr.token)).status, 403);
  // someone who does not hold the task cannot transfer it
  assert.equal((await call('POST', `/tasks/${id}/transfer`, { assignee: ctx.tl.id }, ctx.e1.token)).status, 403);
  const t1 = await call('POST', `/tasks/${id}/transfer`, { assignee: ctx.tl.id, note: 'Please staff this' }, ctx.hr.token);
  assert.equal(t1.status, 200, JSON.stringify(t1.body));
  assert.ok((await call('GET', '/tasks?view=incoming', null, ctx.tl.token)).body.some((t) => t._id === id), 'TL received it');
  assert.ok(!(await call('GET', '/tasks?view=incoming', null, ctx.hr.token)).body.some((t) => t._id === id), 'HR no longer holds it');
  assert.ok((await call('GET', '/tasks?view=tracking', null, ctx.hr.token)).body.some((t) => t._id === id), 'HR can still track it');
  // TL may only assign to own team members
  assert.equal((await call('POST', `/tasks/${id}/transfer`, { assignee: ctx.e3.id }, ctx.tl.token)).status, 403);
  assert.equal((await call('POST', `/tasks/${id}/transfer`, { assignee: ctx.hr.id }, ctx.tl.token)).status, 403);
  const t2 = await call('POST', `/tasks/${id}/transfer`, { assignee: ctx.e1.id }, ctx.tl.token);
  assert.equal(t2.status, 200, JSON.stringify(t2.body));
  // original details preserved through both transfers
  const fin = t2.body;
  assert.equal(fin.title, 'Quarterly audit'); assert.equal(fin.description, 'Audit all vendors'); assert.equal(fin.priority, 'urgent');
  assert.equal(new Date(fin.dueDate).toISOString().slice(0, 10), due); assert.equal(fin.attachments.length, 1);
  assert.equal(fin.attachments[0].originalName, 'brief.pdf');
  // employee works on it
  assert.ok((await call('GET', '/tasks?view=mine', null, ctx.e1.token)).body.some((t) => t._id === id));
  assert.equal((await call('PUT', `/tasks/${id}`, { progress: 40 }, ctx.e1.token)).body.progress, 40);
  assert.equal((await call('PUT', `/tasks/${id}`, { status: 'done' }, ctx.e1.token)).status, 400, 'cannot self-complete');
  assert.ok([403, 404].includes((await call('PUT', `/tasks/${id}`, { progress: 90 }, ctx.e2.token)).status), 'non-holder cannot update progress');
  const sub = await form('POST', `/tasks/${id}/submit`, { note: 'All vendors audited' }, [['files', 'report.pdf', 'application/pdf', '%PDF-1.4 report']], ctx.e1.token);
  assert.equal(sub.status, 200, JSON.stringify(sub.body)); assert.equal(sub.body.status, 'review');
  assert.equal((await call('POST', `/tasks/${id}/review`, { approve: true }, ctx.e2.token)).status, 403, 'strangers cannot approve');
  assert.equal((await call('POST', `/tasks/${id}/review`, { approve: true }, ctx.e1.token)).status, 403, 'doer cannot approve own work');
  const done = await call('POST', `/tasks/${id}/review`, { approve: true, note: 'Great' }, ctx.tl.token);
  assert.equal(done.status, 200); assert.equal(done.body.status, 'done');
  const full = (await call('GET', `/tasks/${id}`, null, ctx.ca.accessToken)).body;
  const acts = full.history.map((h) => h.action);
  assert.deepEqual(acts.filter((a) => ['created', 'assigned', 'transferred', 'submitted', 'completed'].includes(a)), ['created', 'assigned', 'transferred', 'transferred', 'submitted', 'completed']);
  assert.equal(full.completedBy.name, 'Eve One'); assert.equal(full.createdBy.name, 'Alice Admin');
  // file download is permission checked
  const fid = full.attachments[0]._id;
  const dl = await fetch(`${base}/tasks/${id}/files/${fid}`, { headers: hdr(ctx.e1.token) });
  assert.equal(dl.status, 200);
  assert.equal((await fetch(`${base}/tasks/${id}/files/${fid}`, { headers: hdr(ctx.cb.accessToken) })).status, 404, 'other company blocked');
  ctx.taskId = id;
});

test('task isolation & authorization: other company, wrong roles, direct API calls', async () => {
  assert.equal((await call('GET', `/tasks/${ctx.taskId}`, null, ctx.cb.accessToken)).status, 404);
  assert.equal((await call('GET', `/tasks/${ctx.taskId}`, null, ctx.e3.token)).status, 404, 'unrelated employee');
  assert.equal((await call('POST', '/tasks', { title: 'x1', assignee: ctx.e1.id }, ctx.e1.token)).status, 403, 'employee cannot create tasks');
  const hrToEmp = await form('POST', '/tasks', { title: 'HR direct', assignee: ctx.e1.id }, [], ctx.hr.token);
  assert.equal(hrToEmp.status, 403, 'HR may only assign to team leaders');
  const tlToOut = await form('POST', '/tasks', { title: 'TL outside', assignee: ctx.e3.id }, [], ctx.tl.token);
  assert.equal(tlToOut.status, 403, 'TL only to own team');
  const bobEmp = (await call('GET', '/employees', null, ctx.cb.accessToken)).body.data[0]._id;
  assert.equal((await form('POST', '/tasks', { title: 'cross', assignee: bobEmp }, [], ctx.ca.accessToken)).status, 400, 'cannot assign across companies');
  assert.equal((await call('GET', '/tasks?view=tracking', null, ctx.cb.accessToken)).body.length, 0);
});

test('password reset hierarchy is enforced by the API and logged', async () => {
  const caId = ctx.ca.user._id;
  const reset = (id, token) => call('POST', `/employees/${id}/reset-password`, null, token);
  assert.equal((await reset(caId, ctx.hr.token)).status, 403, 'HR must NOT reset Company Admin');
  assert.equal((await reset(ctx.hr.id, ctx.tl.token)).status, 403);
  assert.equal((await reset(ctx.tl.id, ctx.e1.token)).status, 403);
  assert.equal((await reset(ctx.e2.id, ctx.e1.token)).status, 403);
  assert.equal((await reset(ctx.hr.id, ctx.hr.token)).status, 403, 'self via reset API');
  const okHrTl = await reset(ctx.tl.id, ctx.hr.token);   assert.equal(okHrTl.status, 200); assert.ok(okHrTl.body.temporaryPassword);
  assert.equal((await reset(ctx.e3.id, ctx.hr.token)).status, 200);
  assert.equal((await reset(ctx.hr.id, ctx.ca.accessToken)).status, 200, 'Company Admin resets HR');
  // HR cannot change a company admin's account or role either
  assert.equal((await call('PUT', `/employees/${caId}`, { status: 'inactive' }, ctx.hr.token)).status, 403);
  assert.equal((await call('PATCH', `/employees/${caId}/role`, { role: 'employee' }, ctx.hr.token)).status, 403);
  assert.equal((await call('PATCH', `/employees/${ctx.e1.id}/role`, { role: 'hr' }, ctx.hr.token)).status, 403, 'HR cannot mint HR');
  // old tokens of a reset user are revoked; new temp password works
  assert.equal((await call('GET', '/auth/me', null, ctx.tl.token)).status, 401);
  ctx.tl.token = (await login('tl@a.com', okHrTl.body.temporaryPassword)).accessToken;
  // Team Leader reset: off by default, then enabled by company admin, and only for own team members
  const tlNew = await reset(ctx.e1.id, ctx.tl.token); assert.equal(tlNew.status, 403);
  assert.equal((await call('PUT', '/company', { settings: { allowTeamLeaderPasswordReset: true } }, ctx.ca.accessToken)).status, 200);
  ctx.tl.token = (await login('tl@a.com', okHrTl.body.temporaryPassword)).accessToken;
  assert.equal((await reset(ctx.e1.id, ctx.tl.token)).status, 200);
  assert.equal((await reset(ctx.e3.id, ctx.tl.token)).status, 403, 'not in TL team');
  // other company's admin cannot touch company A users
  assert.equal((await reset(ctx.e1.id, ctx.cb.accessToken)).status, 404);
  // Company Admin cannot use the platform API; Super Admin resets Company Admin through it
  assert.equal((await call('POST', `/platform/users/${caId}/reset-password`, null, ctx.ca.accessToken)).status, 403);
  const saReset = await call('POST', `/platform/users/${caId}/reset-password`, null, ctx.sa);
  assert.equal(saReset.status, 200);
  ctx.ca = await login('ca@a.com', saReset.body.temporaryPassword);          // old admin token was revoked by the reset
  assert.ok(ctx.ca.accessToken);
  const dbLogs = await M.AuditLog.find({ action: { $in: ['reset_password', 'reset_password_denied'] } });
  assert.ok(dbLogs.some((l) => l.action === 'reset_password_denied') && dbLogs.some((l) => l.action === 'reset_password'));
});

test('paid plan: request stays pending, nothing unlocks until Super Admin approves; no duplicates', async () => {
  const ca = (await call('POST', '/auth/login', { email: 'ca@b.com', password: 'Passw0rd!' })).body.accessToken;   // company B admin
  assert.equal((await call('GET', '/payroll', null, ca)).status, 402, 'paid feature locked');
  assert.equal((await call('POST', '/subscription/change', { planId: ctx.pro._id }, ca)).status, 400, 'cannot switch to paid directly');
  assert.equal((await form('POST', '/subscription/request', { planId: String(ctx.pro._id), transactionId: 'UTR1234567' }, [], ca)).status, 400, 'proof required');
  const rq = await form('POST', '/subscription/request', { planId: String(ctx.pro._id), transactionId: 'UTR1234567', amount: '1', status: 'paid' }, [['proof', 'p.png', 'image/png', 'PNGDATA']], ca);
  assert.equal(rq.status, 201, JSON.stringify(rq.body));
  assert.equal(rq.body.status, 'pending'); assert.equal(rq.body.amount, 2999, 'amount from server plan, not client');
  let cur = (await call('GET', '/subscription', null, ca)).body;
  assert.equal(cur.plan.name, 'Free'); assert.equal(cur.subscriptionStatus, 'pending_approval');
  assert.equal((await call('GET', '/payroll', null, ca)).status, 402, 'still locked while pending');
  assert.equal((await form('POST', '/subscription/request', { planId: String(ctx.pro._id), transactionId: 'UTR7654321' }, [['proof', 'p.png', 'image/png', 'X']], ca)).status, 409, 'one pending at a time');
  // company B cannot approve; neither can an HR/employee of company A
  const id = rq.body._id;
  assert.equal((await call('POST', `/platform/invoices/${id}/approve`, { verified: true }, ca)).status, 403);
  assert.ok([401, 403].includes((await call('POST', `/platform/invoices/${id}/approve`, { verified: true }, ctx.hr.token)).status));
  // super admin sees it with proof
  const list = (await call('GET', '/platform/invoices?status=pending', null, ctx.sa)).body;
  assert.equal(list.length, 1); assert.equal(list[0].transactionId, 'UTR1234567'); assert.equal(list[0].tenantId.name, 'Beta');
  const proof = await fetch(`${base}/platform/invoices/${id}/proof`, { headers: hdr(ctx.sa) }); assert.equal(proof.status, 200);
  assert.equal((await call('POST', `/platform/invoices/${id}/approve`, {}, ctx.sa)).status, 400, 'explicit verification required');
  const ap = await call('POST', `/platform/invoices/${id}/approve`, { verified: true }, ctx.sa);
  assert.equal(ap.status, 200); assert.equal(ap.body.status, 'paid');
  assert.equal((await call('POST', `/platform/invoices/${id}/approve`, { verified: true }, ctx.sa)).status, 409, 'no double activation');
  assert.equal((await call('POST', `/platform/invoices/${id}/reject`, { reason: 'late reject' }, ctx.sa)).status, 409);
  cur = (await call('GET', '/subscription', null, ca)).body;
  assert.equal(cur.plan.name, 'Professional'); assert.equal(cur.subscriptionStatus, 'active'); assert.ok(new Date(cur.expiresAt) > new Date());
  assert.equal((await call('GET', '/payroll', null, ca)).status, 200, 'unlocked after approval');
  assert.ok((await call('GET', '/notifications', null, ca)).body.data.some((n) => /approved/i.test(n.title)), 'company admin notified');
  // transaction id cannot be reused by another company; rejection path keeps plan unchanged and shows reason
  const caA = ctx.ca.accessToken;
  assert.equal((await form('POST', '/subscription/request', { planId: String(ctx.pro._id), transactionId: 'UTR1234567' }, [['proof', 'p.png', 'image/png', 'X']], caA)).status, 409);
  const rq2 = await form('POST', '/subscription/request', { planId: String(ctx.pro._id), transactionId: 'UTR9999999' }, [['proof', 'p.png', 'image/png', 'X']], caA);
  assert.equal(rq2.status, 201);
  const rj = await call('POST', `/platform/invoices/${rq2.body._id}/reject`, { reason: 'Amount mismatch' }, ctx.sa);
  assert.equal(rj.status, 200);
  const curA = (await call('GET', '/subscription', null, caA)).body;
  assert.equal(curA.plan.name, 'Free'); assert.equal(curA.lastRequest.status, 'rejected'); assert.equal(curA.lastRequest.rejectionReason, 'Amount mismatch');
  assert.equal((await call('GET', '/payroll', null, caA)).status, 402);
});

test('other roles cannot reach platform endpoints', async () => {
  for (const t of [ctx.ca.accessToken, ctx.hr.token, ctx.tl.token, ctx.e1.token]) {
    assert.ok([401, 403].includes((await call('GET', '/platform/invoices', null, t)).status));    // 401 when the token was revoked by an earlier reset
    assert.ok([401, 403].includes((await call('GET', '/platform/tenants', null, t)).status));
  }
  assert.equal((await call('GET', '/platform/invoices')).status, 401);
});
