const bcrypt = require('bcryptjs');
const { z } = require('zod');
const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { tempPassword } = require('../utils/tokens');
const facts = (u) => ({ id: String(u._id), role: u.role, tenantId: u.tenantId ? String(u.tenantId) : undefined });
const assertManage = (actor, target) => { const v = canManageUser(facts(actor), facts(target)); if (!v.allowed) throw new ApiError(403, v.reason); };
const { User, Counter, Onboarding, Department } = require('../models');
const { COMPANY_ROLES, P } = require('../constants/permissions');
const { canManageUser, canAssignRole } = require('../policies');
const resetPasswordFor = require('../utils/passwordReset');
const { joinTeam, teamIdsOf } = require('../utils/teams');
const teamCtl = require('./team.controller');
const { Team } = require('../models');
const defaults = require('../utils/defaults');
const { notify } = require('../utils/notify');
const { scopeUserIds, inScope } = require('../utils/scope');
const audit = require('../utils/audit');

const POP = [{ path: 'department', select: 'name' }, { path: 'designation', select: 'name level' }, { path: 'team', select: 'name' }, { path: 'teams', select: 'name' }, { path: 'reportingManager', select: 'name employeeId' }];
const oid = z.string().regex(/^[a-f\d]{24}$/i).optional().or(z.literal('').transform(() => undefined));
exports.schemas = {
  create: z.object({
    name: z.string().min(2), email: z.string().email(), phone: z.string().optional(), gender: z.enum(['male', 'female', 'other', '']).optional(),
    dob: z.coerce.date().optional(), address: z.string().optional(), joiningDate: z.coerce.date().optional(),
    department: oid, designation: oid, team: oid, reportingManager: oid, role: z.enum(COMPANY_ROLES).optional(),
    extraPermissions: z.array(z.string()).optional(),
  }),
};
const emailGuard = require('../utils/emailGuard');
const { getTenantId } = require('../context');
const WRITABLE = ['name', 'phone', 'gender', 'dob', 'address', 'joiningDate', 'department', 'designation', 'team', 'reportingManager', 'status', 'emergencyContact'];

async function assertEmployeeLimit(req) {
  const max = req.tenant.plan?.maxEmployees ?? 0;
  const count = await User.countDocuments({ status: { $ne: 'resigned' } });
  if (count >= max) throw new ApiError(402, `Employee limit (${max}) of your plan reached. Upgrade to add more.`);
}
async function assertNoCycle(userId, managerId) {
  let cur = managerId; const seen = new Set();
  while (cur) {
    if (String(cur) === String(userId)) throw new ApiError(400, 'Reporting manager would create a circular hierarchy');
    if (seen.has(String(cur))) break; seen.add(String(cur));
    cur = (await User.findById(cur).select('reportingManager'))?.reportingManager;
  }
}

exports.list = asyncHandler(async (req, res) => {
  const page = Math.max(1, +req.query.page || 1), limit = Math.min(500, +req.query.limit || 20);
  const f = {};
  ['department', 'designation', 'team', 'status', 'role', 'reportingManager'].forEach((k) => { if (req.query[k]) f[k] = String(req.query[k]); });
  if (req.query.search) { const r = new RegExp(String(req.query.search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'); f.$or = [{ name: r }, { email: r }, { employeeId: r }]; }
  const [data, total] = await Promise.all([User.find(f).populate(POP).sort('name').skip((page - 1) * limit).limit(limit), User.countDocuments(f)]);
  res.json({ data, total, page, pages: Math.ceil(total / limit) });
});
exports.directory = asyncHandler(async (req, res) =>
  res.json(await User.find({ status: 'active' }).select('name employeeId department designation team role').populate('department designation team', 'name').sort('name')));
exports.team = asyncHandler(async (req, res) => {
  const ids = await scopeUserIds(req.user);
  res.json(await User.find(ids ? { _id: { $in: ids } } : {}).populate(POP).sort('name'));
});
exports.get = asyncHandler(async (req, res) => {
  if (String(req.params.id) !== String(req.user._id) && !req.user.can(P.EMPLOYEES_READ) && !(await inScope(req.user, req.params.id))) throw new ApiError(403, 'Forbidden');
  const u = await User.findById(req.params.id).populate(POP);
  if (!u) throw new ApiError(404, 'Employee not found');
  res.json(u.toSafe());
});

exports.create = asyncHandler(async (req, res) => {
  await assertEmployeeLimit(req);
  const body = { ...req.body };
  if (body.extraPermissions?.length && !req.user.can(P.ROLES_MANAGE)) throw new ApiError(403, 'You cannot assign extra permissions');
  if (body.role && body.role !== 'employee') {
    const v = canAssignRole(facts(req.user), { id: 'new', role: 'employee', tenantId: req.user.tenantId }, body.role, req.user.can(P.ROLES_MANAGE));
    if (!v.allowed) throw new ApiError(403, v.reason);
  }
  const existing = await User.findOne({ email: body.email.toLowerCase() });
  if (existing) throw new ApiError(409, existing.status === 'resigned' ? 'This person resigned from your company earlier. Open their record and set the status back to Active to re-hire them.' : 'This email already has an account in your company');
  await emailGuard.assertEmailAvailable(body.email, { tenantId: getTenantId() });   // not active in any other company
  const pw = tempPassword();
  const n = await Counter.next(`${req.tenant._id}:employee`);
  const user = await User.create({ ...body, password: await bcrypt.hash(pw, 12), mustChangePassword: true, employeeId: `EMP-${String(n).padStart(4, '0')}`, joiningDate: body.joiningDate || new Date() });
  await Onboarding.create({ user: user._id, items: defaults.onboardingChecklist.map((title) => ({ title })), joiningInstructions: `Welcome to ${req.tenant.name}! Log in with your email and the temporary password, then change it.` });
  notify(user._id, { title: 'Welcome!', message: 'Your account has been created.', type: 'employee' });
  if (user.reportingManager) notify(user.reportingManager, { title: 'New team member', message: `${user.name} now reports to you.`, type: 'employee' });
  audit(req, 'create', 'Employee', user._id);
  res.status(201).json({ user: (await User.findById(user._id).populate(POP)).toSafe(), temporaryPassword: pw });   // shown once
});

exports.update = asyncHandler(async (req, res) => {
  const u = await User.findById(req.params.id);
  if (!u) throw new ApiError(404, 'Employee not found');
  assertManage(req.user, u);
  const isSelf = String(u._id) === String(req.user._id);
  const hadTeams = teamIdsOf(u);
  const body = {};
  WRITABLE.forEach((k) => { if (req.body[k] !== undefined) body[k] = req.body[k] === '' ? undefined : req.body[k]; });
  if (isSelf) { delete body.status; }
  if (body.status && body.status !== 'resigned' && u.status === 'resigned') await emailGuard.assertEmailAvailable(u.email, { tenantId: getTenantId(), excludeUserId: u._id });   // re-hire only if the email is not now used elsewhere
  // Email (= the login id) can be changed by someone who manages this employee. It must stay unique inside this company.
  let emailChange;
  if (req.body.email !== undefined) {
    const email = String(req.body.email).trim().toLowerCase();
    if (email !== u.email) {
      if (isSelf) throw new ApiError(400, 'You cannot change your own login email here. Ask another admin.');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ApiError(400, 'Enter a valid email address');
      if (await User.findOne({ email, _id: { $ne: u._id } })) throw new ApiError(409, 'This email already has an account in your company');
      await emailGuard.assertEmailAvailable(email, { tenantId: getTenantId(), excludeUserId: u._id });
      emailChange = { from: u.email, to: email }; body.email = email; u.tokenVersion += 1;     // old sessions end; they sign in with the new email
    }
  }
  if (body.reportingManager) await assertNoCycle(u._id, body.reportingManager);
  if (body.team) { const tm = await Team.findById(body.team); if (!tm) throw new ApiError(400, 'Team not found in your company'); }
  if (body.status && body.status !== 'active') { if (String(u._id) === String(req.user._id)) throw new ApiError(400, 'You cannot deactivate yourself'); u.tokenVersion += 1; }
  const joinId = body.team; delete body.team;           // choosing a team here ADDS the employee to it (multi-team)
  u.set(body); await u.save();
  if (joinId && !hadTeams.includes(String(joinId))) { await joinTeam([u._id], joinId); await teamCtl.recordMembershipChange(req, u, null, joinId); }
  audit(req, 'update', 'Employee', u._id, emailChange ? { fields: Object.keys(body), email: emailChange } : Object.keys(body));
  if (emailChange) notify(u._id, { title: 'Login email changed', message: `Your login email is now ${emailChange.to}. Please sign in again with it.`, type: 'employee' });
  res.json((await User.findById(u._id).populate(POP)).toSafe());
});

// Self-service: only a small set of personal fields
exports.updateMe = asyncHandler(async (req, res) => {
  const allowed = ['phone', 'address', 'emergencyContact', 'dob', 'gender'];
  allowed.forEach((k) => { if (req.body[k] !== undefined) req.user[k] = req.body[k]; });
  await req.user.save();
  res.json((await User.findById(req.user._id).populate(POP)).toSafe());
});

exports.setRole = asyncHandler(async (req, res) => {
  const { role, extraPermissions } = req.body;
  if (role && !COMPANY_ROLES.includes(role)) throw new ApiError(400, 'Invalid role');
  const u = await User.findById(req.params.id);
  if (!u) throw new ApiError(404, 'Employee not found');
  const hasRolesManage = req.user.can(P.ROLES_MANAGE);
  if (Array.isArray(extraPermissions) && !hasRolesManage) throw new ApiError(403, 'You cannot assign extra permissions');
  if (role && role !== u.role) {
    const v = canAssignRole(facts(req.user), facts(u), role, hasRolesManage);
    if (!v.allowed) throw new ApiError(403, v.reason);
    if (u.role === 'team_leader' && (await Team.exists({ leader: u._id }))) throw new ApiError(409, 'This Team Leader still leads a team. Assign a different leader to those teams first.');
  } else if (!hasRolesManage) throw new ApiError(403, 'You are not allowed to change permissions');
  if (String(u._id) === String(req.user._id) && role && role !== 'company_admin') {
    const admins = await User.countDocuments({ role: 'company_admin', status: 'active' });
    if (admins <= 1) throw new ApiError(400, 'Company needs at least one admin');
  }
  const before = u.role;
  if (role) u.role = role;
  if (Array.isArray(extraPermissions)) u.extraPermissions = extraPermissions;
  u.tokenVersion += 1;                                   // force re-login so new permissions apply
  await u.save();
  audit(req, 'set_role', 'Employee', u._id, { from: before, role, extraPermissions });
  res.json(u.toSafe());
});

// Hierarchy is enforced in utils/passwordReset.js -> policies.canResetPassword (not just in the UI).
exports.resetPassword = asyncHandler(async (req, res) => {
  const u = await User.findById(req.params.id);
  if (!u) throw new ApiError(404, 'Employee not found');
  res.json(await resetPasswordFor(req, u, { tenant: req.tenant }));
});

// Organization hierarchy tree built from reportingManager links
exports.orgTree = asyncHandler(async (req, res) => {
  const users = await User.find({ status: 'active' }).select('name employeeId designation department reportingManager role').populate('designation department', 'name rank');
  const byId = {}; users.forEach((u) => { byId[String(u._id)] = { id: u._id, name: u.name, employeeId: u.employeeId, designation: u.designation?.name, department: u.department?.name, children: [] }; });
  const roots = [];
  users.forEach((u) => { const n = byId[String(u._id)]; const p = u.reportingManager && byId[String(u.reportingManager)]; (p ? p.children : roots).push(n); });
  res.json(roots);
});

// Anyone created before onboarding existed (or by another path, e.g. the company's first admin) gets a record on demand.
const newOnboarding = (user, tenantName) => ({ user: user._id, items: defaults.onboardingChecklist.map((title) => ({ title })), joiningInstructions: `Welcome to ${tenantName || 'the team'}! Log in with your email and the temporary password, then change it.` });
async function backfillOnboarding(req) {
  const have = new Set((await Onboarding.find().select('user').lean()).map((o) => String(o.user)));
  const missing = (await User.find({ status: 'active' }).select('_id')).filter((u) => !have.has(String(u._id)));
  if (missing.length) { try { await Onboarding.insertMany(missing.map((u) => newOnboarding(u, req.tenant?.name)), { ordered: false }); } catch (e) { if (e.code !== 11000 && !e.writeErrors) throw e; } }
}
exports.onboarding = asyncHandler(async (req, res) => { await backfillOnboarding(req); res.json(await Onboarding.find().populate('user', 'name employeeId joiningDate').sort('-createdAt')); });

// HR updates the joining details of one employee: joining date, welcome/joining instructions, overall status.
exports.updateOnboarding = asyncHandler(async (req, res) => {
  const o = await Onboarding.findById(req.params.id).populate('user'); if (!o) throw new ApiError(404, 'Not found');
  assertManage(req.user, o.user);
  const { joiningInstructions, status, joiningDate } = req.body;
  if (joiningInstructions !== undefined) o.joiningInstructions = String(joiningInstructions).slice(0, 2000);
  if (status !== undefined) { if (!['in_progress', 'completed'].includes(status)) throw new ApiError(400, 'Invalid status'); o.status = status; }
  if (joiningDate) { const d = new Date(joiningDate); if (isNaN(d)) throw new ApiError(400, 'Invalid joining date'); o.user.joiningDate = d; await o.user.save(); }
  await o.save(); notify(o.user._id, { title: 'Joining details updated', message: 'HR updated your joining details.', type: 'onboarding', link: '/joining' });
  audit(req, 'update', 'Onboarding', o._id, { joiningInstructions: joiningInstructions !== undefined, status, joiningDate });
  res.json(await Onboarding.findById(o._id).populate('user', 'name employeeId joiningDate'));
});
exports.addOnboardingItem = asyncHandler(async (req, res) => {
  const title = String(req.body.title || '').trim(); if (!title) throw new ApiError(400, 'Task title is required');
  const o = await Onboarding.findById(req.params.id); if (!o) throw new ApiError(404, 'Not found');
  o.items.push({ title: title.slice(0, 200) }); o.status = 'in_progress'; await o.save(); audit(req, 'add_item', 'Onboarding', o._id, { title });
  res.status(201).json(o);
});
exports.removeOnboardingItem = asyncHandler(async (req, res) => {
  const o = await Onboarding.findById(req.params.id); if (!o) throw new ApiError(404, 'Not found');
  const it = o.items.id(req.params.itemId); if (!it) throw new ApiError(404, 'Item not found');
  it.deleteOne(); await o.save(); audit(req, 'remove_item', 'Onboarding', o._id); res.json(o);
});
exports.toggleOnboardingItem = asyncHandler(async (req, res) => {
  const o = await Onboarding.findById(req.params.id);
  if (!o) throw new ApiError(404, 'Not found');
  const item = o.items.id(req.params.itemId);
  if (!item) throw new ApiError(404, 'Item not found');
  item.done = !item.done; item.doneAt = item.done ? new Date() : undefined;
  o.status = o.items.every((i) => i.done) ? 'completed' : 'in_progress';
  await o.save(); res.json(o);
});
exports.myOnboarding = asyncHandler(async (req, res) => {
  let o = await Onboarding.findOne({ user: req.user._id });
  if (!o) o = await Onboarding.create(newOnboarding(req.user, req.tenant?.name));
  res.json(o);
});
