
const bcrypt = require('bcryptjs');
const { z } = require('zod');
const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { signAccess, newRefreshToken, hash } = require('../utils/tokens');
const { als } = require('../context');
const {
  Tenant,
  User,
  Session,
  Plan,
  Counter,
  Designation,
  Department,
  LeaveType,
  PendingRegistration
} = require('../models');
const defaults = require('../utils/defaults');
const audit = require('../utils/audit');
const crypto = require('crypto');
const { sendEmail, emailEnabled } = require('../utils/channels');

// =========================================================
// VALIDATION SCHEMAS
// =========================================================

const strongPw = z.string()
  .min(8)
  .regex(/[A-Z]/, 'Needs an uppercase letter')
  .regex(/[a-z]/, 'Needs a lowercase letter')
  .regex(/\d/, 'Needs a digit');

exports.schemas = {
  register: z.object({
    companyName: z.string().min(2).max(120),
    adminName: z.string().min(2).max(80),
    email: z.string().email(),
    password: strongPw,
    phone: z.string().max(20).optional()
  }),

  verifyRegistration: z.object({
    email: z.string().email(),
    otp: z.string().regex(/^\d{6}$/, 'Enter the 6-digit code')
  }),

  resendRegistration: z.object({
    email: z.string().email()
  }),

  login: z.object({
    email: z.string().email(),
    password: z.string().min(1)
  }),

  changePw: z.object({
    currentPassword: z.string().min(1),
    newPassword: strongPw
  })
};

// =========================================================
// TOKEN HELPERS
// =========================================================

const refreshDays = () =>
  Number(process.env.REFRESH_TOKEN_DAYS) || 7;

async function issueTokens(user, req) {
  const refreshToken = newRefreshToken();

  await Session.create({
    user: user._id,
    tokenHash: hash(refreshToken),
    userAgent: req.headers['user-agent'],
    ip: req.ip,
    expiresAt: new Date(Date.now() + refreshDays() * 864e5)
  });

  return {
    accessToken: signAccess(user),
    refreshToken
  };
}

async function profile(user) {
  const u = await User.findById(user._id)
    .populate('department designation reportingManager', 'name')
    .populate({
      path: 'team',
      select: 'name leader',
      populate: {
        path: 'leader',
        select: 'name email'
      }
    })
    .populate({
      path: 'teams',
      select: 'name leader',
      populate: {
        path: 'leader',
        select: 'name email'
      }
    });

  const out = u.toSafe();

  if (u.tenantId) {
    const t = await Tenant.findById(u.tenantId).populate('plan');
    out.tenant = t;
  }

  return out;
}

// =========================================================
// REGISTRATION OTP CONFIGURATION
// =========================================================

const OTP_TTL_MIN = Number(process.env.OTP_TTL_MINUTES) || 10;
const OTP_MAX_ATTEMPTS = 5;
const OTP_MAX_RESENDS = 5;
const OTP_RESEND_GAP_SEC = 30;

const otpHash = (email, otp) =>
  hash(`${email}:${otp}:${process.env.JWT_SECRET}`);

const maskEmail = (email) =>
  email.replace(/^(.).*(@.*)$/, (_, a, b) => `${a}***${b}`);

// =========================================================
// HTML EMAIL HELPERS
// =========================================================

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[char]);
}

function createOtpEmail({
  adminName,
  companyName,
  otp,
  expiryMinutes
}) {
  const safeName = escapeHtml(adminName);
  const safeCompany = escapeHtml(companyName);
  const safeOtp = escapeHtml(otp);

  const text = `
Hello ${adminName},

Welcome to TenantOS!

Your company registration verification code is:

${otp}

This code expires in ${expiryMinutes} minutes.

You are registering ${companyName} on TenantOS.

If you did not request this verification code, please ignore this email.

Thank you,
TenantOS Team
  `.trim();

  const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>TenantOS Verification Code</title>
</head>

<body style="
  margin:0;
  padding:0;
  background:#f3f4f6;
  font-family:Arial,Helvetica,sans-serif;
  color:#172033;
">

<table width="100%" cellpadding="0" cellspacing="0"
  role="presentation"
  style="background:#f3f4f6;padding:35px 12px;">

<tr>
<td align="center">

<table width="100%" cellpadding="0" cellspacing="0"
  role="presentation"
  style="
    max-width:560px;
    background:#ffffff;
    border-radius:18px;
    overflow:hidden;
    border:1px solid #e5e7eb;
  ">

<!-- HEADER -->
<tr>
<td style="
  padding:32px 25px;
  text-align:center;
  background:linear-gradient(135deg,#4338ca,#6366f1,#7c3aed);
">

<div style="
  color:#ffffff;
  font-size:29px;
  font-weight:800;
  letter-spacing:-1px;
">
  TenantOS
</div>

<div style="
  color:#e0e7ff;
  font-size:13px;
  margin-top:8px;
">
  Smart Workplace Management Platform
</div>

</td>
</tr>

<!-- CONTENT -->
<tr>
<td style="padding:35px 28px 25px;">

<h2 style="
  margin:0 0 15px;
  font-size:23px;
  color:#111827;
">
  Verify your email address
</h2>

<p style="
  margin:0 0 18px;
  font-size:15px;
  line-height:1.7;
  color:#4b5563;
">
  Hello <strong>${safeName}</strong>,
</p>

<p style="
  margin:0 0 18px;
  font-size:15px;
  line-height:1.7;
  color:#4b5563;
">
  Thank you for registering
  <strong>${safeCompany}</strong> with TenantOS.
  Please use the verification code below to complete
  your company registration.
</p>

<!-- OTP BOX -->
<table width="100%" cellpadding="0" cellspacing="0"
  role="presentation"
  style="margin:25px 0;">

<tr>
<td align="center" style="
  padding:25px 15px;
  background:#eef2ff;
  border:1px solid #c7d2fe;
  border-radius:14px;
">

<div style="
  color:#6366f1;
  font-size:12px;
  font-weight:700;
  letter-spacing:2px;
  margin-bottom:12px;
">
  YOUR VERIFICATION CODE
</div>

<div style="
  font-size:35px;
  font-weight:800;
  letter-spacing:9px;
  color:#312e81;
">
  ${safeOtp}
</div>

</td>
</tr>
</table>

<p style="
  margin:0 0 15px;
  font-size:14px;
  line-height:1.7;
  color:#4b5563;
  text-align:center;
">
  This verification code expires in
  <strong>${expiryMinutes} minutes</strong>.
</p>

<!-- SECURITY NOTE -->
<table width="100%" cellpadding="0" cellspacing="0"
  role="presentation"
  style="
    margin-top:25px;
    background:#fffbeb;
    border-left:4px solid #f59e0b;
    border-radius:6px;
  ">

<tr>
<td style="
  padding:14px 16px;
  color:#92400e;
  font-size:13px;
  line-height:1.7;
">
  <strong>Security reminder</strong><br>
  Never share this verification code with anyone.
  TenantOS will never ask you to disclose it.
</td>
</tr>
</table>

<p style="
  margin:25px 0 0;
  font-size:13px;
  line-height:1.7;
  color:#6b7280;
">
  If you did not request this verification code,
  you can safely ignore this email.
</p>

</td>
</tr>

<!-- FOOTER -->
<tr>
<td style="
  padding:22px;
  background:#f9fafb;
  border-top:1px solid #e5e7eb;
  text-align:center;
">

<div style="
  color:#374151;
  font-size:13px;
  font-weight:700;
">
  TenantOS Team
</div>

<div style="
  margin-top:7px;
  color:#9ca3af;
  font-size:12px;
">
  Smart Workplace Management Platform
</div>

<div style="
  margin-top:13px;
  color:#9ca3af;
  font-size:11px;
">
  This is an automated email. Please do not reply.
</div>

</td>
</tr>

</table>

</td>
</tr>
</table>

</body>
</html>
  `.trim();

  return { text, html };
}

// =========================================================
// SEND REGISTRATION OTP
// =========================================================

async function sendRegistrationOtp(pending) {
  const otp = String(
    crypto.randomInt(0, 1000000)
  ).padStart(6, '0');

  pending.otpHash = otpHash(pending.email, otp);

  pending.otpExpiresAt = new Date(
    Date.now() + OTP_TTL_MIN * 60000
  );

  pending.expiresAt = new Date(
    Date.now() + 24 * 3600000
  );

  pending.attempts = 0;
  pending.lastSentAt = new Date();

  await pending.save();

  const { text, html } = createOtpEmail({
    adminName: pending.adminName,
    companyName: pending.companyName,
    otp,
    expiryMinutes: OTP_TTL_MIN
  });

  if (emailEnabled()) {
    const ok = await sendEmail(
      pending.email,
      'Your TenantOS verification code',
      text,
      html
    );

    if (!ok) {
      throw new ApiError(
        502,
        'Could not send the verification email. Please try again.'
      );
    }

  } else if (process.env.NODE_ENV === 'production') {
    throw new ApiError(
      503,
      'Email is not configured. Please configure BREVO_API_KEY or SMTP settings.'
    );

  } else {
    console.log(
      `[2FA-dev] Email not configured. Verification code for ${pending.email}: ${otp}`
    );
  }
}

// =========================================================
// STEP 1: COMPANY REGISTRATION
// =========================================================

exports.registerCompany = asyncHandler(async (req, res) => {
  const {
    companyName,
    adminName,
    password,
    phone
  } = req.body;

  const email = req.body.email.toLowerCase();

  if (await User.findOne({ email })) {
    throw new ApiError(409, 'Email already registered');
  }

  let pending = await PendingRegistration.findOne({ email });

  if (
    pending?.lastSentAt &&
    Date.now() - pending.lastSentAt <
      OTP_RESEND_GAP_SEC * 1000
  ) {
    throw new ApiError(
      429,
      `Please wait ${OTP_RESEND_GAP_SEC} seconds before requesting another code`
    );
  }

  if (!pending) {
    pending = new PendingRegistration({ email });
  }

  Object.assign(pending, {
    companyName,
    adminName,
    phone,
    passwordHash: await bcrypt.hash(password, 12)
  });

  await sendRegistrationOtp(pending);

  res.status(202).json({
    verificationRequired: true,
    email,
    maskedEmail: maskEmail(email),
    expiresInMinutes: OTP_TTL_MIN,
    message: 'We sent a 6-digit code to your email.'
  });
});

// =========================================================
// RESEND REGISTRATION OTP
// =========================================================

exports.resendRegistrationOtp = asyncHandler(async (req, res) => {
  const email = req.body.email.toLowerCase();

  const pending = await PendingRegistration.findOne({ email });

  if (!pending) {
    throw new ApiError(
      404,
      'No pending registration for this email. Please register again.'
    );
  }

  if (pending.resends >= OTP_MAX_RESENDS) {
    throw new ApiError(
      429,
      'Too many codes requested. Please register again later.'
    );
  }

  if (
    pending.lastSentAt &&
    Date.now() - pending.lastSentAt <
      OTP_RESEND_GAP_SEC * 1000
  ) {
    throw new ApiError(
      429,
      `Please wait ${OTP_RESEND_GAP_SEC} seconds before requesting another code`
    );
  }

  pending.resends += 1;

  await sendRegistrationOtp(pending);

  res.json({
    message: 'A new code has been sent.',
    expiresInMinutes: OTP_TTL_MIN
  });
});

// =========================================================
// STEP 2: VERIFY REGISTRATION OTP
// =========================================================

exports.verifyRegistration = asyncHandler(async (req, res) => {
  const email = req.body.email.toLowerCase();

  const pending = await PendingRegistration.findOne({ email });

  if (!pending) {
    throw new ApiError(
      404,
      'No pending registration for this email. Please register again.'
    );
  }

  if (pending.attempts >= OTP_MAX_ATTEMPTS) {
    await pending.deleteOne();

    throw new ApiError(
      429,
      'Too many wrong codes. Please register again.'
    );
  }

  if (
    !pending.otpExpiresAt ||
    pending.otpExpiresAt < new Date()
  ) {
    throw new ApiError(
      410,
      'This code has expired. Request a new one.'
    );
  }

  const given = Buffer.from(
    otpHash(email, req.body.otp)
  );

  const want = Buffer.from(
    pending.otpHash || ''
  );

  if (
    given.length !== want.length ||
    !crypto.timingSafeEqual(given, want)
  ) {
    pending.attempts += 1;
    await pending.save();

    throw new ApiError(
      400,
      `Incorrect code. ${OTP_MAX_ATTEMPTS - pending.attempts} attempt(s) left.`
    );
  }

  if (await User.findOne({ email })) {
    await pending.deleteOne();

    throw new ApiError(409, 'Email already registered');
  }

  const {
    companyName,
    adminName,
    phone,
    passwordHash
  } = pending;

  const free = await Plan.findOne({ name: 'Free' });

  const seq = await Counter.next('tenant');

  const tenant = await Tenant.create({
    tenantCode: `TEN${String(seq).padStart(3, '0')}`,
    name: companyName,
    email,
    phone,
    plan: free?._id,
    planExpiresAt: free
      ? new Date(Date.now() + 3650 * 864e5)
      : undefined
  });

  const tid = tenant._id;

  await als.run(
    { tenantId: String(tid) },
    async () => {
      await Designation.insertMany(defaults.designations);
      await Department.insertMany(defaults.departments);
      await LeaveType.insertMany(defaults.leaveTypes);

      const n = await Counter.next(`${tid}:employee`);

      await User.create({
        name: adminName,
        email,
        password: passwordHash,
        role: 'company_admin',
        employeeId: `EMP-${String(n).padStart(4, '0')}`,
        joiningDate: new Date()
      });
    }
  );

  await pending.deleteOne();

  res.status(201).json({
    message: 'Email verified. Company registered. You can now log in.',
    tenantCode: tenant.tenantCode
  });
});

// =========================================================
// LOGIN
// =========================================================

exports.login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  const user = await User.findOne({
    email: email.toLowerCase()
  }).select('+password');

  const bad = new ApiError(
    401,
    'Invalid email or password'
  );

  if (!user) {
    await bcrypt.compare(
      password,
      '$2a$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvali'
    );

    throw bad;
  }

  if (user.lockUntil && user.lockUntil > new Date()) {
    throw new ApiError(
      423,
      'Account temporarily locked. Try again later.'
    );
  }

  if (!(await bcrypt.compare(password, user.password))) {
    user.failedLogins += 1;

    if (user.failedLogins >= 5) {
      user.lockUntil = new Date(Date.now() + 15 * 60000);
      user.failedLogins = 0;
    }

    await user.save({ validateBeforeSave: false });

    throw bad;
  }

  if (user.status !== 'active') {
    throw new ApiError(403, 'Account is not active');
  }

  if (user.tenantId) {
    const t = await Tenant.findById(user.tenantId);

    if (!t || t.status !== 'active') {
      throw new ApiError(403, 'Company account is suspended');
    }
  }

  user.failedLogins = 0;
  user.lockUntil = undefined;
  user.lastLoginAt = new Date();

  await user.save({ validateBeforeSave: false });

  const tokens = await issueTokens(user, req);

  req.user = user;

  audit(req, 'login', 'User', user._id);

  res.json({
    ...tokens,
    user: await profile(user)
  });
});

// =========================================================
// REFRESH TOKEN
// =========================================================

exports.refresh = asyncHandler(async (req, res) => {
  const { refreshToken } = req.body;

  if (!refreshToken) {
    throw new ApiError(400, 'refreshToken required');
  }

  const s = await Session.findOne({
    tokenHash: hash(refreshToken)
  });

  if (!s || s.expiresAt < new Date()) {
    throw new ApiError(401, 'Session expired');
  }

  const user = await User.findById(s.user);

  if (!user || user.status !== 'active') {
    throw new ApiError(401, 'Account inactive');
  }

  await s.deleteOne();

  res.json(await issueTokens(user, req));
});

// =========================================================
// LOGOUT
// =========================================================

exports.logout = asyncHandler(async (req, res) => {
  if (req.body.refreshToken) {
    await Session.deleteOne({
      tokenHash: hash(req.body.refreshToken)
    });
  }

  res.json({ message: 'Logged out' });
});

// =========================================================
// LOGOUT ALL
// =========================================================

exports.logoutAll = asyncHandler(async (req, res) => {
  await Session.deleteMany({
    user: req.user._id
  });

  req.user.tokenVersion += 1;

  await req.user.save({
    validateBeforeSave: false
  });

  res.json({ message: 'All sessions revoked' });
});

// =========================================================
// SESSIONS
// =========================================================

exports.sessions = asyncHandler(async (req, res) => {
  res.json(
    await Session.find({ user: req.user._id })
      .select('userAgent ip createdAt expiresAt')
  );
});

// =========================================================
// REVOKE SESSION
// =========================================================

exports.revokeSession = asyncHandler(async (req, res) => {
  await Session.deleteOne({
    _id: req.params.id,
    user: req.user._id
  });

  res.json({ message: 'Session revoked' });
});

// =========================================================
// CURRENT USER
// =========================================================

exports.me = asyncHandler(async (req, res) => {
  res.json(await profile(req.user));
});

// =========================================================
// CHANGE PASSWORD
// =========================================================

exports.changePassword = asyncHandler(async (req, res) => {
  const u = await User.findById(req.user._id)
    .select('+password');

  if (
    !(await bcrypt.compare(
      req.body.currentPassword,
      u.password
    ))
  ) {
    throw new ApiError(
      400,
      'Current password is incorrect'
    );
  }

  u.password = await bcrypt.hash(
    req.body.newPassword,
    12
  );

  u.mustChangePassword = false;
  u.passwordChangedAt = new Date();
  u.tokenVersion += 1;

  await u.save({
    validateBeforeSave: false
  });

  await Session.deleteMany({
    user: u._id
  });

  audit(req, 'change_password', 'User', u._id);

  res.json({
    message: 'Password changed. Please log in again.'
  });
});
