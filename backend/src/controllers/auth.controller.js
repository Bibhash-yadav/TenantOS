const bcrypt = require('bcryptjs');
const { z } = require('zod');
const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { signAccess, newRefreshToken, hash } = require('../utils/tokens');
const { als } = require('../context');
const { Tenant, User, Session, Plan, Counter, Designation, Department, LeaveType } = require('../models');
const defaults = require('../utils/defaults');
const audit = require('../utils/audit');

const strongPw = z.string().min(8).regex(/[A-Z]/, 'Needs an uppercase letter').regex(/[a-z]/, 'Needs a lowercase letter').regex(/\d/, 'Needs a digit');
exports.schemas = {
  register: z.object({ companyName: z.string().min(2).max(120), adminName: z.string().min(2).max(80), email: z.string().email(), password: strongPw, phone: z.string().max(20).optional() }),
  login: z.object({ email: z.string().email(), password: z.string().min(1) }),
  changePw: z.object({ currentPassword: z.string().min(1), newPassword: strongPw }),
};

const refreshDays = () => Number(process.env.REFRESH_TOKEN_DAYS) || 7;

async function issueTokens(user, req) {
  const refreshToken = newRefreshToken();
  await Session.create({ user: user._id, tokenHash: hash(refreshToken), userAgent: req.headers['user-agent'], ip: req.ip, expiresAt: new Date(Date.now() + refreshDays() * 864e5) });
  return { accessToken: signAccess(user), refreshToken };
}
async function profile(user) {
  const u = await User.findById(user._id).populate('department designation reportingManager', 'name').populate({ path: 'team', select: 'name leader', populate: { path: 'leader', select: 'name email' } }).populate({ path: 'teams', select: 'name leader', populate: { path: 'leader', select: 'name email' } });
  const out = u.toSafe();
  if (u.tenantId) { const t = await Tenant.findById(u.tenantId).populate('plan'); out.tenant = t; }
  return out;
}

exports.registerCompany = asyncHandler(async (req, res) => {
  const { companyName, adminName, email, password, phone } = req.body;
  if (await User.findOne({ email: email.toLowerCase() })) throw new ApiError(409, 'Email already registered');
  const free = await Plan.findOne({ name: 'Free' });
  const seq = await Counter.next('tenant');
  const tenant = await Tenant.create({
    tenantCode: `TEN${String(seq).padStart(3, '0')}`, name: companyName, email, phone,
    plan: free?._id, planExpiresAt: free ? new Date(Date.now() + 3650 * 864e5) : undefined,   // Free plan: no expiry in practice
  });
  const tid = tenant._id;
  // seed defaults explicitly with tenantId (no request context here)
  await als.run({ tenantId: String(tid) }, async () => {
    await Designation.insertMany(defaults.designations);
    await Department.insertMany(defaults.departments);
    await LeaveType.insertMany(defaults.leaveTypes);
    const n = await Counter.next(`${tid}:employee`);
    await User.create({ name: adminName, email, password: await bcrypt.hash(password, 12), role: 'company_admin', employeeId: `EMP-${String(n).padStart(4, '0')}`, joiningDate: new Date() });
  });
  res.status(201).json({ message: 'Company registered. You can now log in.', tenantCode: tenant.tenantCode });
});

exports.login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email: email.toLowerCase() }).select('+password');
  const bad = new ApiError(401, 'Invalid email or password');
  if (!user) { await bcrypt.compare(password, '$2a$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvali'); throw bad; }
  if (user.lockUntil && user.lockUntil > new Date()) throw new ApiError(423, 'Account temporarily locked. Try again later.');
  if (!(await bcrypt.compare(password, user.password))) {
    user.failedLogins += 1;
    if (user.failedLogins >= 5) { user.lockUntil = new Date(Date.now() + 15 * 60000); user.failedLogins = 0; }
    await user.save({ validateBeforeSave: false });
    throw bad;
  }
  if (user.status !== 'active') throw new ApiError(403, 'Account is not active');
  if (user.tenantId) {
    const t = await Tenant.findById(user.tenantId);
    if (!t || t.status !== 'active') throw new ApiError(403, 'Company account is suspended');
  }
  user.failedLogins = 0; user.lockUntil = undefined; user.lastLoginAt = new Date();
  await user.save({ validateBeforeSave: false });
  const tokens = await issueTokens(user, req);
  req.user = user; audit(req, 'login', 'User', user._id);
  res.json({ ...tokens, user: await profile(user) });
});

exports.refresh = asyncHandler(async (req, res) => {
  const { refreshToken } = req.body;
  if (!refreshToken) throw new ApiError(400, 'refreshToken required');
  const s = await Session.findOne({ tokenHash: hash(refreshToken) });
  if (!s || s.expiresAt < new Date()) throw new ApiError(401, 'Session expired');
  const user = await User.findById(s.user);
  if (!user || user.status !== 'active') throw new ApiError(401, 'Account inactive');
  await s.deleteOne();                                      // rotate
  res.json(await issueTokens(user, req));
});

exports.logout = asyncHandler(async (req, res) => {
  if (req.body.refreshToken) await Session.deleteOne({ tokenHash: hash(req.body.refreshToken) });
  res.json({ message: 'Logged out' });
});
exports.logoutAll = asyncHandler(async (req, res) => {
  await Session.deleteMany({ user: req.user._id });
  req.user.tokenVersion += 1; await req.user.save({ validateBeforeSave: false });
  res.json({ message: 'All sessions revoked' });
});
exports.sessions = asyncHandler(async (req, res) => res.json(await Session.find({ user: req.user._id }).select('userAgent ip createdAt expiresAt')));
exports.revokeSession = asyncHandler(async (req, res) => {
  await Session.deleteOne({ _id: req.params.id, user: req.user._id });
  res.json({ message: 'Session revoked' });
});
exports.me = asyncHandler(async (req, res) => res.json(await profile(req.user)));
exports.changePassword = asyncHandler(async (req, res) => {
  const u = await User.findById(req.user._id).select('+password');
  if (!(await bcrypt.compare(req.body.currentPassword, u.password))) throw new ApiError(400, 'Current password is incorrect');
  u.password = await bcrypt.hash(req.body.newPassword, 12);
  u.mustChangePassword = false; u.passwordChangedAt = new Date(); u.tokenVersion += 1;
  await u.save({ validateBeforeSave: false });
  await Session.deleteMany({ user: u._id });
  audit(req, 'change_password', 'User', u._id);
  res.json({ message: 'Password changed. Please log in again.' });
});
