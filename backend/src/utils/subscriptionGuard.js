const Tenant = require('../models/Tenant');
const User = require('../models/User');
const { als } = require('../context');
const { notifyPerm } = require('./notify');
const { P } = require('../constants/permissions');

// A company whose plan period has ended and was not renewed is suspended automatically.
// Company admins can still sign in (restricted mode) so they can pay and reactivate; everyone else is locked out.
const isExpired = (t, now = new Date()) => !!(t && t.status === 'active' && t.planExpiresAt && t.planExpiresAt < now);
exports.isExpired = isExpired;

// Atomic: only one caller wins, so notifications/token bumps happen once.
exports.suspendIfExpired = async (tenant) => {
  const now = new Date();
  if (!isExpired(tenant, now)) return false;
  const won = await Tenant.findOneAndUpdate(
    { _id: tenant._id, status: 'active', planExpiresAt: { $lt: now } },
    { $set: { status: 'suspended', suspendedReason: 'subscription_expired', suspendedAt: now } }, { new: true });
  if (!won) return false;
  tenant.status = 'suspended'; tenant.suspendedReason = 'subscription_expired'; tenant.suspendedAt = now;
  // sign everyone out except company admins, who keep access to the renewal screen
  await als.run({ tenantId: null }, () => User.updateMany({ tenantId: tenant._id, role: { $ne: 'company_admin' } }, { $inc: { tokenVersion: 1 } }));
  await als.run({ tenantId: String(tenant._id) }, () => notifyPerm(P.SUBSCRIPTION_MANAGE, {
    title: 'Workspace suspended', type: 'warning', link: '/subscription',
    message: 'Your subscription has expired, so the workspace is suspended. Renew your plan to reactivate it.' })).catch(() => {});
  console.log(`[subscription] ${tenant.tenantCode || tenant._id} suspended: plan expired`);
  return true;
};

exports.sweep = async () => {
  const due = await Tenant.find({ status: 'active', planExpiresAt: { $lt: new Date() } });
  let n = 0; for (const t of due) if (await exports.suspendIfExpired(t)) n += 1;
  return n;
};

// For manual re-activation / approved payment
exports.clearSuspension = { $unset: { suspendedReason: 1, suspendedAt: 1 } };
