const bcrypt = require('bcryptjs');
const { z } = require('zod');
const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { signAccess, newRefreshToken, hash } = require('../utils/tokens');
const { als } = require('../context');
const { Tenant, User, Session, Plan, Counter, Designation, Department, LeaveType, PendingRegistration } = require('../models');
const defaults = require('../utils/defaults');
const audit = require('../utils/audit');
const crypto = require('crypto');
const platformConfig = require('../utils/platformConfig');
const emailGuard = require('../utils/emailGuard');
const guard = require('../utils/subscriptionGuard');
const { P } = require('../constants/permissions');
const { sendEmail, emailEnabled } = require('../utils/channels');

const strongPw = z.string().min(8).regex(/[A-Z]/, 'Needs an uppercase letter').regex(/[a-z]/, 'Needs a lowercase letter').regex(/\d/, 'Needs a digit');
exports.schemas = {
  register: z.object({ companyName: z.string().min(2).max(120), adminName: z.string().min(2).max(80), email: z.string().email(), password: strongPw, phone: z.string().max(20).optional() }),
  verifyRegistration: z.object({ email: z.string().email(), otp: z.string().regex(/^\d{6}$/, 'Enter the 6-digit code') }),
  resendRegistration: z.object({ email: z.string().email() }),
  login: z.object({ email: z.string().email(), password: z.string().min(1), tenantCode: z.string().max(20).optional() }),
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

// ---------- Company registration with email OTP (2-step verification) ----------
// Only the public "register your company" flow uses this. Employees created by an admin are NOT affected.
const OTP_TTL_MIN = Number(process.env.OTP_TTL_MINUTES) || 10;
const OTP_MAX_ATTEMPTS = 5, OTP_MAX_RESENDS = 5, OTP_RESEND_GAP_SEC = 30;
const otpHash = (email, otp) => hash(`${email}:${otp}:${process.env.JWT_SECRET}`);
const maskEmail = (e) => e.replace(/^(.).*(@.*)$/, (_, a, b) => `${a}***${b}`);

async function sendRegistrationOtp(pending) {
  const otp = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
  pending.otpHash = otpHash(pending.email, otp);
  pending.otpExpiresAt = new Date(Date.now() + OTP_TTL_MIN * 60000);
  pending.expiresAt = new Date(Date.now() + 24 * 3600000);
  pending.attempts = 0; pending.lastSentAt = new Date();
  await pending.save();
  const text = `Hello ${pending.adminName},\n\nYour ${(await platformConfig.get()).platformName || 'TenantOS'} verification code is ${otp}\nIt expires in ${OTP_TTL_MIN} minutes.\n\nIf you did not try to register ${pending.companyName}, you can ignore this email.`;
  if (emailEnabled()) {
    const ok = await sendEmail(pending.email, `Your ${(await platformConfig.get()).platformName || 'TenantOS'} verification code`, text);
    if (!ok) throw new ApiError(502, 'Could not send the verification email. Please try again.');
  } else if (process.env.NODE_ENV === 'production') {
    throw new ApiError(503, 'Email is not configured on the server (SMTP_*). Verification code cannot be sent.');
  } else {
    console.log(`[2FA-dev] SMTP not configured. Verification code for ${pending.email}: ${otp}`);   // development only
  }
}

// Step 1: validate details, park them as a pending registration and email a 6-digit code. Nothing is created yet.
exports.registerCompany = asyncHandler(async (req, res) => {
  const { companyName, adminName, password, phone } = req.body;
  const email = req.body.email.toLowerCase();
  await platformConfig.assertNotInMaintenance(null);
  await emailGuard.assertEmailAvailable(email, { neutral: true });          // one company at a time; public endpoint, so the answer does not reveal where the email is used
  let pending = await PendingRegistration.findOne({ email });
  if (pending?.lastSentAt && Date.now() - pending.lastSentAt < OTP_RESEND_GAP_SEC * 1000) throw new ApiError(429, `Please wait ${OTP_RESEND_GAP_SEC} seconds before requesting another code`);
  if (!pending) pending = new PendingRegistration({ email });
  Object.assign(pending, { companyName, adminName, phone, passwordHash: await bcrypt.hash(password, 12) });
  await sendRegistrationOtp(pending);
  res.status(202).json({ verificationRequired: true, email, maskedEmail: maskEmail(email), expiresInMinutes: OTP_TTL_MIN, message: 'We sent a 6-digit code to your email.' });
});

exports.resendRegistrationOtp = asyncHandler(async (req, res) => {
  const email = req.body.email.toLowerCase();
  const pending = await PendingRegistration.findOne({ email });
  if (!pending) throw new ApiError(404, 'No pending registration for this email. Please register again.');
  if (pending.resends >= OTP_MAX_RESENDS) throw new ApiError(429, 'Too many codes requested. Please register again later.');
  if (pending.lastSentAt && Date.now() - pending.lastSentAt < OTP_RESEND_GAP_SEC * 1000) throw new ApiError(429, `Please wait ${OTP_RESEND_GAP_SEC} seconds before requesting another code`);
  pending.resends += 1;
  await sendRegistrationOtp(pending);
  res.json({ message: 'A new code has been sent.', expiresInMinutes: OTP_TTL_MIN });
});

// Step 2: check the code, then create the company + first admin exactly as before.
exports.verifyRegistration = asyncHandler(async (req, res) => {
  const email = req.body.email.toLowerCase();
  await platformConfig.assertNotInMaintenance(null);
  const pending = await PendingRegistration.findOne({ email });
  if (!pending) throw new ApiError(404, 'No pending registration for this email. Please register again.');
  if (pending.attempts >= OTP_MAX_ATTEMPTS) { await pending.deleteOne(); throw new ApiError(429, 'Too many wrong codes. Please register again.'); }
  if (!pending.otpExpiresAt || pending.otpExpiresAt < new Date()) throw new ApiError(410, 'This code has expired. Request a new one.');
  const given = Buffer.from(otpHash(email, req.body.otp)), want = Buffer.from(pending.otpHash || '');
  if (given.length !== want.length || !crypto.timingSafeEqual(given, want)) {
    pending.attempts += 1; await pending.save();
    throw new ApiError(400, `Incorrect code. ${OTP_MAX_ATTEMPTS - pending.attempts} attempt(s) left.`);
  }
  try { await emailGuard.assertEmailAvailable(email, { neutral: true }); } catch (e) { await pending.deleteOne(); throw e; }
  const { companyName, adminName, phone, passwordHash } = pending;
  const free = await Plan.findOne({ name: 'Free' });
  const seq = await Counter.next('tenant');
  const tenant = await Tenant.create({
    tenantCode: `TEN${String(seq).padStart(3, '0')}`, name: companyName, email, phone,
    plan: free?._id, planStartedAt: new Date(), planExpiresAt: free ? new Date(Date.now() + (free.durationDays || 3) * 864e5) : undefined,   // Free plan is a trial; length is set by the Super Admin
  });
  const tid = tenant._id;
  // seed defaults explicitly with tenantId (no request context here)
  await als.run({ tenantId: String(tid) }, async () => {
    await Designation.insertMany(defaults.designations);
    await Department.insertMany(defaults.departments);
    await LeaveType.insertMany(defaults.leaveTypes);
    const n = await Counter.next(`${tid}:employee`);
    await User.create({ name: adminName, email, password: passwordHash, role: 'company_admin', employeeId: `EMP-${String(n).padStart(4, '0')}`, joiningDate: new Date() });
  });
  await pending.deleteOne();
  res.status(201).json({ message: 'Email verified. Company registered. You can now log in.', tenantCode: tenant.tenantCode });
});

exports.login = asyncHandler(async (req, res) => {
  const { password } = req.body; const email = req.body.email.toLowerCase();
  const DUMMY = '$2a$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvali';
  const bad = new ApiError(401, 'Invalid email or password');
  // One email can have one account in EACH company, so collect them all and see which ones this password opens.
  let pool = await User.find({ email }).select('+password');
  if (req.body.tenantCode) {
    const t = await Tenant.findOne({ tenantCode: String(req.body.tenantCode).toUpperCase() });
    pool = t ? pool.filter((u) => String(u.tenantId) === String(t._id)) : [];
  }
  if (!pool.length) { await bcrypt.compare(password, DUMMY); throw bad; }
  const now = new Date(); const open = pool.filter((u) => !(u.lockUntil && u.lockUntil > now));
  if (!open.length) throw new ApiError(423, 'Account temporarily locked. Try again later.');
  const matched = [];
  for (const u of open) if (await bcrypt.compare(password, u.password)) matched.push(u);
  if (!matched.length) {                                    // wrong password: count the failure against every account of this email
    for (const u of open) {
      u.failedLogins += 1;
      if (u.failedLogins >= 5) { u.lockUntil = new Date(Date.now() + 15 * 60000); u.failedLogins = 0; }
      await u.save({ validateBeforeSave: false });
    }
    throw bad;
  }
  // Keep only accounts that can actually sign in (active user in an active company)
  const tenants = new Map((await Tenant.find({ _id: { $in: matched.map((u) => u.tenantId).filter(Boolean) } })).map((t) => [String(t._id), t]));
  for (const t of tenants.values()) await guard.suspendIfExpired(t);      // expired plan -> suspended before we decide who may sign in
  const expiredOk = (u, t) => t?.suspendedReason === 'subscription_expired' && u.can(P.SUBSCRIPTION_MANAGE);   // admins may sign in to renew
  const usable = matched.filter((u) => u.status === 'active' && (!u.tenantId || tenants.get(String(u.tenantId))?.status === 'active' || expiredOk(u, tenants.get(String(u.tenantId)))));
  if (!usable.length) {
    const m = matched[0];
    if (m.status !== 'active') throw new ApiError(403, 'Account is not active');
    if (tenants.get(String(m.tenantId))?.suspendedReason === 'subscription_expired') throw new ApiError(403, 'Your company subscription has expired and the workspace is suspended. Ask your Company Admin to renew the plan.');
    throw new ApiError(403, 'Company account is suspended');
  }
  if (usable.length > 1) {
    // Legacy data only (new accounts cannot share an email). Never list company names: the person must type their own Company Code,
    // so nobody learns which companies an email belongs to.
    return res.json({ needCompanyCode: true });
  }
  const user = usable[0];
  await platformConfig.assertNotInMaintenance(user);          // checked after the password so the status is not leaked to strangers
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
