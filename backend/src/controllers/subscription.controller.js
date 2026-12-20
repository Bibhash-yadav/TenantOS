const fs = require('fs');
const path = require('path');
const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { Plan, Tenant, Invoice, User, Counter, PlatformSetting } = require('../models');
const { notify, notifyPerm } = require('../utils/notify');
const { als } = require('../context');
const { P } = require('../constants/permissions');
const upload = require('../middleware/upload');
const { validTransactionId } = require('../utils/subscriptionRules');
const audit = require('../utils/audit');

const PROOF_TYPES = ['image/png', 'image/jpeg', 'application/pdf'];
const NO_PATH = '-paymentProof.path';

exports.plans = asyncHandler(async (req, res) => res.json(await Plan.find({ active: true }).sort('price')));

exports.current = asyncHandler(async (req, res) => {
  const t = await Tenant.findById(req.tenant._id).populate('plan');
  const employees = await User.countDocuments({ status: { $ne: 'resigned' } });
  const daysLeft = t.planExpiresAt ? Math.ceil((t.planExpiresAt - new Date()) / 864e5) : null;
  const [pending, last] = await Promise.all([Invoice.findOne({ status: 'pending' }).select(NO_PATH), Invoice.findOne().sort('-createdAt').select(NO_PATH)]);
  const keys = ['paymentInstructions', 'payUpiId', 'payAccountName', 'payBankName', 'payAccountNumber', 'payIfsc', 'payQr'];
  const rows = await als.run({ tenantId: null }, () => PlatformSetting.find({ key: { $in: keys } }).lean());
  const pv = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  res.json({
    paymentInstructions: pv.paymentInstructions || '',
    paymentDetails: { upiId: pv.payUpiId || '', accountName: pv.payAccountName || '', bankName: pv.payBankName || '', accountNumber: pv.payAccountNumber || '', ifsc: pv.payIfsc || '', qr: pv.payQr || '' },
    plan: t.plan, startedAt: t.planStartedAt, expiresAt: t.planExpiresAt, daysLeft, expired: daysLeft !== null && daysLeft < 0, suspended: t.status !== 'active', suspendedReason: t.suspendedReason || null,
    subscriptionStatus: pending ? 'pending_approval' : t.subscriptionStatus,
    pendingRequest: pending, lastRequest: last,                         // lastRequest.status === 'rejected' carries rejectionReason
    usage: { employees, maxEmployees: t.plan?.maxEmployees },
  });
});

// Paid plan -> only creates a PENDING purchase request. Nothing is activated here, ever.
exports.request = asyncHandler(async (req, res) => {
  const discard = () => req.file && fs.unlink(req.file.path, () => {});
  try {
    const plan = await Plan.findById(String(req.body.planId || ''));
    if (!plan || !plan.active) throw new ApiError(404, 'Plan not found');
    if (!(plan.price > 0)) throw new ApiError(400, 'The selected plan is free - switch to it directly instead of requesting a purchase');
    const transactionId = String(req.body.transactionId || '').trim();
    if (!validTransactionId(transactionId)) throw new ApiError(400, 'Enter a valid transaction ID (4-64 letters, digits, - _ / .)');
    if (!req.file) throw new ApiError(400, 'Upload your payment proof (PNG, JPG or PDF)');
    if (!PROOF_TYPES.includes(req.file.mimetype)) throw new ApiError(400, 'Payment proof must be a PNG, JPG or PDF');
    const employees = await User.countDocuments({ status: { $ne: 'resigned' } });
    if (employees > plan.maxEmployees) throw new ApiError(400, `You have ${employees} employees; ${plan.name} allows ${plan.maxEmployees}.`);
    // platform-wide duplicate check (outside this company's scope); the unique indexes remain the race-proof backstop
    if (await als.run({ tenantId: null }, () => Invoice.findOne({ transactionId, status: { $in: ['pending', 'paid'] } }).select('_id'))) throw new ApiError(409, 'This transaction ID has already been used');
    if (await Invoice.findOne({ status: 'pending' })) throw new ApiError(409, 'You already have a pending purchase request. Wait for approval or cancel it first.');

    const year = new Date().getFullYear();
    let inv;
    try {
      inv = await Invoice.create({
        plan: plan._id, planName: plan.name, amount: plan.price,        // amount comes from the plan, never from the client
        requestNo: `PR-${year}-${String(await Counter.next('purchase')).padStart(5, '0')}`,
        status: 'pending', method: String(req.body.method || 'manual').slice(0, 30), transactionId, notes: String(req.body.notes || '').slice(0, 500),
        paymentProof: { path: path.relative(upload.ROOT, req.file.path), originalName: req.file.originalname, mime: req.file.mimetype, size: req.file.size },
        requestedBy: req.user._id,
      });
    } catch (e) {
      if (e.code === 11000) throw new ApiError(409, e.keyPattern?.transactionId ? 'This transaction ID has already been used' : 'You already have a pending purchase request');
      throw e;
    }
    await Tenant.updateOne({ _id: req.tenant._id }, { subscriptionStatus: 'pending_approval' });
    await als.run({ tenantId: null }, async () => {                       // notify super admins (platform scope)
      const admins = await User.find({ role: 'super_admin', status: 'active' }).select('_id');
      await notify(admins.map((a) => a._id), { title: 'Payment approval needed', message: `${req.tenant.name} requested the ${plan.name} plan (${plan.price})`, type: 'subscription', link: '/sa/approvals' });
    });
    audit(req, 'purchase_request', 'Invoice', inv._id, { plan: plan.name, amount: plan.price, transactionId });
    res.status(201).json(await Invoice.findById(inv._id).select(NO_PATH));
  } catch (e) { discard(); throw e; }
});

exports.cancelRequest = asyncHandler(async (req, res) => {
  const inv = await Invoice.findOneAndUpdate({ _id: req.params.id, status: 'pending' }, { $set: { status: 'cancelled' } }, { new: true });
  if (!inv) throw new ApiError(404, 'No pending request found');
  await Tenant.updateOne({ _id: req.tenant._id }, { subscriptionStatus: 'active' });
  audit(req, 'cancel_purchase_request', 'Invoice', inv._id);
  res.json({ message: 'Request cancelled' });
});

// Free plan only (no payment involved). Paid plans can ONLY be activated by the Super Admin approving a request.
exports.change = asyncHandler(async (req, res) => {
  const plan = await Plan.findById(String(req.body.planId || ''));
  if (!plan || !plan.active) throw new ApiError(404, 'Plan not found');
  if (plan.price <= 0 && req.tenant.status !== 'active') throw new ApiError(400, 'Your workspace is suspended. Buy a paid plan to reactivate it.');
  if (plan.price <= 0) throw new ApiError(400, 'The Free plan is a one-time trial given at sign-up. Buy a paid plan to continue.');
  if (plan.price > 0) throw new ApiError(400, 'Paid plans need a payment request that the Super Admin approves. Use POST /subscription/request.');
  const employees = await User.countDocuments({ status: { $ne: 'resigned' } });
  if (employees > plan.maxEmployees) throw new ApiError(400, `You have ${employees} employees; ${plan.name} allows ${plan.maxEmployees}. Remove employees before switching.`);
  await Tenant.updateOne({ _id: req.tenant._id }, { plan: plan._id, planStartedAt: new Date(), planExpiresAt: new Date(Date.now() + (plan.durationDays || 3) * 864e5) });
  audit(req, 'switch_to_free_plan', 'Subscription', plan._id, { plan: plan.name });
  res.json({ message: `Switched to ${plan.name}` });
});

exports.invoices = asyncHandler(async (req, res) => res.json(await Invoice.find().select(NO_PATH).populate('requestedBy', 'name').sort('-createdAt')));

// Called on a schedule (see app.js) to warn companies whose plan expires within 7 days
exports.expiryAlerts = async () => {
  const soon = await Tenant.find({ planExpiresAt: { $gt: new Date(), $lt: new Date(Date.now() + 7 * 864e5) }, status: 'active' }).populate('plan');
  for (const t of soon) if (t.plan?.price > 0) await als.run({ tenantId: String(t._id) }, () => notifyPerm(P.SUBSCRIPTION_MANAGE, { title: 'Subscription expiring', message: `Your ${t.plan.name} plan expires on ${t.planExpiresAt.toDateString()}`, type: 'subscription', link: '/subscription' }));
};
