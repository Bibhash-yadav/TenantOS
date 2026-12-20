const bcrypt = require('bcryptjs');
const { z } = require('zod');
const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const platformConfig = require('../utils/platformConfig');
const { Tenant, User, Plan, Invoice, SupportTicket, AuditLog, PlatformSetting, Session, Counter, Designation, Department, LeaveType } = require('../models');
const fs = require('fs');
const path = require('path');
const upload = require('../middleware/upload');
const resetPasswordFor = require('../utils/passwordReset');
const { computeTerm } = require('../utils/subscriptionRules');
const { notifyPerm } = require('../utils/notify');
const { P } = require('../constants/permissions');
const { als } = require('../context');
const defaults = require('../utils/defaults');
const audit = require('../utils/audit');
const { tempPassword } = require('../utils/tokens');

exports.listTenants = asyncHandler(async (req, res) => {
  const f = {}; if (req.query.status) f.status = req.query.status;
  if (req.query.search) f.name = new RegExp(String(req.query.search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  const tenants = await Tenant.find(f).populate('plan', 'name').sort('-createdAt');
  const counts = await User.aggregate([{ $match: { tenantId: { $in: tenants.map((t) => t._id) } } }, { $group: { _id: '$tenantId', n: { $sum: 1 } } }]);
  const m = Object.fromEntries(counts.map((c) => [String(c._id), c.n]));
  res.json(tenants.map((t) => ({ ...t.toObject(), userCount: m[String(t._id)] || 0 })));
});
exports.createTenant = asyncHandler(async (req, res) => {
  const { name, email, adminName, planId, phone } = z.object({ name: z.string().min(2), email: z.string().email(), adminName: z.string().min(2), planId: z.string().optional(), phone: z.string().optional() }).parse(req.body);
  await require('../utils/emailGuard').assertEmailAvailable(email);   // one company at a time
  const plan = planId ? await Plan.findById(planId) : await Plan.findOne({ name: 'Free' });
  const t = await Tenant.create({ tenantCode: `TEN${String(await Counter.next('tenant')).padStart(3, '0')}`, name, email, phone, plan: plan?._id, planStartedAt: new Date(), planExpiresAt: new Date(Date.now() + (plan?.durationDays || 3) * 864e5) });
  const pw = tempPassword();
  await als.run({ tenantId: String(t._id) }, async () => {
    await Designation.insertMany(defaults.designations); await Department.insertMany(defaults.departments); await LeaveType.insertMany(defaults.leaveTypes);
    await User.create({ name: adminName, email, password: await bcrypt.hash(pw, 12), role: 'company_admin', mustChangePassword: true, employeeId: `EMP-${String(await Counter.next(`${t._id}:employee`)).padStart(4, '0')}`, joiningDate: new Date() });
  });
  audit(req, 'create', 'Tenant', t._id);
  res.status(201).json({ tenant: t, adminEmail: email, temporaryPassword: pw });
});
exports.updateTenant = asyncHandler(async (req, res) => {
  const t = await Tenant.findById(req.params.id);
  if (!t) throw new ApiError(404, 'Company not found');
  ['name', 'email', 'phone', 'address', 'website', 'industry'].forEach((k) => { if (req.body[k] !== undefined) t[k] = req.body[k]; });
  if (req.body.plan) { t.plan = req.body.plan; if (req.body.planExpiresAt) t.planExpiresAt = req.body.planExpiresAt; }
  await t.save(); audit(req, 'update', 'Tenant', t._id); res.json(t);
});
exports.setStatus = asyncHandler(async (req, res) => {
  const status = req.body.status;
  if (!['active', 'suspended'].includes(status)) throw new ApiError(400, 'status must be active or suspended');
  const upd = status === 'suspended' ? { status, suspendedReason: 'manual', suspendedAt: new Date() } : { status, $unset: { suspendedReason: 1, suspendedAt: 1 } };
  const t = await Tenant.findByIdAndUpdate(req.params.id, upd, { new: true });
  if (!t) throw new ApiError(404, 'Company not found');
  if (status === 'suspended') { await User.updateMany({ tenantId: t._id }, { $inc: { tokenVersion: 1 } }); }
  audit(req, status === 'suspended' ? 'suspend' : 'activate', 'Tenant', t._id); res.json(t);
});
exports.listUsers = asyncHandler(async (req, res) => {
  const f = { role: { $ne: 'super_admin' } }; if (req.query.tenant) f.tenantId = String(req.query.tenant);
  if (req.query.role && req.query.role !== 'super_admin') f.role = String(req.query.role);
  if (req.query.search) { const r = new RegExp(String(req.query.search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'); f.$or = [{ name: r }, { email: r }]; }
  res.json(await User.find(f).populate('tenantId', 'name tenantCode').select('name email role status tenantId lastLoginAt').sort('-createdAt').limit(300));
});
exports.listPlans = asyncHandler(async (req, res) => res.json(await Plan.find().sort('price')));
exports.savePlan = asyncHandler(async (req, res) => {
  const body = z.object({ name: z.string().min(2), price: z.number().min(0), durationDays: z.number().int().min(1).default(30), maxEmployees: z.number().int().min(1), modules: z.array(z.string()), active: z.boolean().default(true) }).parse(req.body);
  const p = req.params.id ? await Plan.findByIdAndUpdate(req.params.id, body, { new: true, runValidators: true }) : await Plan.create(body);
  if (!p) throw new ApiError(404, 'Plan not found');
  audit(req, req.params.id ? 'update' : 'create', 'Plan', p._id); res.status(req.params.id ? 200 : 201).json(p);
});
exports.invoices = asyncHandler(async (req, res) => {
  const f = {}; if (req.query.status) f.status = String(req.query.status); if (req.query.tenant) f.tenantId = String(req.query.tenant);
  res.json(await Invoice.find(f).select('-paymentProof.path').populate('tenantId', 'name tenantCode email').populate('requestedBy reviewedBy', 'name email').sort('-createdAt').limit(300));
});
exports.invoiceProof = asyncHandler(async (req, res) => {
  const inv = await Invoice.findById(req.params.id);
  if (!inv?.paymentProof?.path) throw new ApiError(404, 'No payment proof on this request');
  const abs = path.resolve(upload.ROOT, inv.paymentProof.path);
  if (!abs.startsWith(path.resolve(upload.ROOT) + path.sep)) throw new ApiError(403, 'Forbidden');
  res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(inv.paymentProof.originalName || 'proof')}"`);
  res.type(inv.paymentProof.mime || 'application/octet-stream').sendFile(abs);
});
const notifyCompanyAdmins = (tenantId, payload) => als.run({ tenantId: String(tenantId) }, () => notifyPerm(P.SUBSCRIPTION_MANAGE, payload));

// Only the Super Admin can reach this (route is under requireRole('super_admin')). The claim is atomic, so a
// request can be approved/rejected exactly once even with concurrent clicks or replayed calls.
exports.approveInvoice = asyncHandler(async (req, res) => {
  if (req.body.verified !== true) throw new ApiError(400, 'Confirm you verified the payment (verified: true)');
  const inv = await Invoice.findById(req.params.id);
  if (!inv) throw new ApiError(404, 'Purchase request not found');
  if (inv.status !== 'pending') throw new ApiError(409, `This request was already ${inv.status}`);
  const [tenant, plan] = await Promise.all([Tenant.findById(inv.tenantId), Plan.findById(inv.plan)]);
  if (!tenant || !plan) throw new ApiError(400, 'Company or plan no longer exists');
  const employees = await User.countDocuments({ tenantId: tenant._id, status: { $ne: 'resigned' } });
  if (employees > plan.maxEmployees) throw new ApiError(400, `Company has ${employees} employees but ${plan.name} allows ${plan.maxEmployees}. Reject the request instead.`);
  const term = computeTerm({ plan, currentPlanId: tenant.plan, currentExpiry: tenant.planExpiresAt, currentStart: tenant.planStartedAt });
  const no = await Counter.next('invoice');
  const claimed = await Invoice.findOneAndUpdate({ _id: inv._id, status: 'pending' }, { $set: {
    status: 'paid', reviewedBy: req.user._id, reviewedAt: new Date(), reviewNote: String(req.body.note || '').slice(0, 500),
    invoiceNo: `INV-${new Date().getFullYear()}-${String(no).padStart(5, '0')}`, paymentRef: inv.transactionId, periodStart: term.startsAt, periodEnd: term.expiresAt,
  }, $unset: { rejectionReason: 1 } }, { new: true }).catch((e) => { if (e.code === 11000) throw new ApiError(409, 'This transaction ID is already attached to another approved payment'); throw e; });
  if (!claimed) throw new ApiError(409, 'This request was already processed');
  try {
    await Tenant.updateOne({ _id: tenant._id }, { plan: plan._id, planStartedAt: term.startsAt, planExpiresAt: term.expiresAt, subscriptionStatus: 'active', status: 'active', $unset: { suspendedReason: 1, suspendedAt: 1 } });   // paying reactivates an expired workspace
  } catch (e) {                                                          // never leave a paid invoice without an activated plan
    await Invoice.updateOne({ _id: inv._id }, { $set: { status: 'pending' }, $unset: { reviewedBy: 1, reviewedAt: 1, invoiceNo: 1, periodStart: 1, periodEnd: 1 } });
    throw e;
  }
  audit(req, 'approve_payment', 'Invoice', inv._id, { company: tenant.name, plan: plan.name, amount: inv.amount, transactionId: inv.transactionId, expiresAt: term.expiresAt }, tenant._id);
  await notifyCompanyAdmins(tenant._id, { title: 'Payment approved', message: `Your ${plan.name} plan is now active until ${term.expiresAt.toDateString()}.`, type: 'subscription', link: '/subscription' });
  res.json(claimed);
});
exports.rejectInvoice = asyncHandler(async (req, res) => {
  const reason = String(req.body.reason || '').trim().slice(0, 500);
  if (reason.length < 3) throw new ApiError(400, 'Please give a rejection reason');
  const claimed = await Invoice.findOneAndUpdate({ _id: req.params.id, status: 'pending' }, { $set: { status: 'rejected', reviewedBy: req.user._id, reviewedAt: new Date(), rejectionReason: reason } }, { new: true });
  if (!claimed) throw new ApiError(409, 'This request was not found or was already processed');
  await Tenant.updateOne({ _id: claimed.tenantId }, { subscriptionStatus: 'rejected' });
  audit(req, 'reject_payment', 'Invoice', claimed._id, { reason, transactionId: claimed.transactionId }, claimed.tenantId);
  await notifyCompanyAdmins(claimed.tenantId, { title: 'Payment rejected', message: `Your ${claimed.planName} purchase was rejected: ${reason}`, type: 'subscription', link: '/subscription' });
  res.json(claimed);
});
// Super admin may reset anyone's password (company admins included). Same service/policy/logging as the company route.
exports.resetUserPassword = asyncHandler(async (req, res) => {
  const u = await User.findById(req.params.id);
  if (!u) throw new ApiError(404, 'User not found');
  res.json(await resetPasswordFor(req, u));
});
exports.audit = asyncHandler(async (req, res) => {
  const f = {}; if (req.query.tenant) f.tenantId = req.query.tenant; if (req.query.action) f.action = req.query.action;
  const page = Math.max(1, +req.query.page || 1), limit = 50;
  const [data, total] = await Promise.all([AuditLog.find(f).populate('tenantId', 'name').sort('-createdAt').skip((page - 1) * limit).limit(limit), AuditLog.countDocuments(f)]);
  res.json({ data, total, page, pages: Math.ceil(total / limit) });
});
exports.settings = asyncHandler(async (req, res) => res.json(Object.fromEntries((await PlatformSetting.find({ key: { $in: Object.keys(SETTING_RULES) } })).map((s) => [s.key, s.value]))));
const SETTING_RULES = {
  platformName: (v) => { v = String(v ?? '').trim(); if (v.length < 2 || v.length > 60) throw new ApiError(400, 'Platform name must be 2-60 characters'); return v; },
  supportEmail: (v) => { v = String(v ?? '').trim(); if (v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) throw new ApiError(400, 'Support email is not a valid email address'); return v; },
  paymentInstructions: (v) => String(v ?? '').slice(0, 2000),
  payUpiId: (v) => String(v ?? '').trim().slice(0, 100),
  payAccountName: (v) => String(v ?? '').trim().slice(0, 100),
  payBankName: (v) => String(v ?? '').trim().slice(0, 100),
  payAccountNumber: (v) => String(v ?? '').replace(/\s+/g, '').slice(0, 40),
  payIfsc: (v) => String(v ?? '').trim().toUpperCase().slice(0, 20),
  payQr: (v) => {                                   // payment QR image stored as a small data URL; '' removes it
    v = String(v ?? ''); if (!v) return '';
    if (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(v)) throw new ApiError(400, 'QR must be a PNG, JPG or WebP image');
    if (v.length > 700000) throw new ApiError(400, 'QR image is too large (max ~500 KB)');
    return v;
  },
  maintenanceMode: (v) => v === true || v === 'true',
  maintenanceMessage: (v) => String(v ?? '').trim().slice(0, 300),
};
exports.saveSettings = asyncHandler(async (req, res) => {
  const changed = [];
  for (const [k, rule] of Object.entries(SETTING_RULES)) {     // only known keys are accepted; internal keys (migration:*) can never be overwritten from here
    if (!(k in req.body)) continue;
    await PlatformSetting.updateOne({ key: k }, { value: rule(req.body[k]) }, { upsert: true }); changed.push(k);
  }
  platformConfig.invalidate();
  audit(req, 'update', 'PlatformSettings', null, { keys: changed, ...(changed.includes('maintenanceMode') ? { maintenanceMode: rule_bool(req.body.maintenanceMode) } : {}) });
  res.json({ message: 'Saved' });
});
const rule_bool = (v) => v === true || v === 'true';
// Support tickets (all tenants)
exports.tickets = asyncHandler(async (req, res) => res.json(await SupportTicket.find(req.query.status ? { status: req.query.status } : {}).populate('tenantId', 'name tenantCode').populate('createdBy', 'name').sort('-createdAt')));
exports.ticketReply = asyncHandler(async (req, res) => {
  const t = await SupportTicket.findById(req.params.id);
  if (!t) throw new ApiError(404, 'Ticket not found');
  if (req.body.text) t.replies.push({ user: req.user._id, userName: `${req.user.name} (Support)`, text: String(req.body.text).slice(0, 3000) });
  if (req.body.status) t.status = req.body.status;
  await t.save(); res.json(t);
});

// Company-side ticket endpoints
exports.myTickets = asyncHandler(async (req, res) => res.json(await SupportTicket.find().sort('-createdAt')));
exports.createTicket = asyncHandler(async (req, res) => res.status(201).json(await SupportTicket.create({ subject: req.body.subject, description: req.body.description, priority: req.body.priority, createdBy: req.user._id })));
exports.myTicketReply = asyncHandler(async (req, res) => {
  const t = await SupportTicket.findById(req.params.id);
  if (!t) throw new ApiError(404, 'Ticket not found');
  t.replies.push({ user: req.user._id, userName: req.user.name, text: String(req.body.text || '').slice(0, 3000) }); await t.save(); res.json(t);
});
