const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { verifyAccess } = require('../utils/tokens');
const { als } = require('../context');
const User = require('../models/User');
const Tenant = require('../models/Tenant');
const platformConfig = require('../utils/platformConfig');
const guard = require('../utils/subscriptionGuard');
const { P } = require('../constants/permissions');

// Authenticates, verifies tenant membership/status/plan expiry, then runs the rest of the
// request inside the tenant context so every query is auto-scoped.
exports.protect = asyncHandler(async (req, res, next) => {
  const h = req.headers.authorization || '';
  if (!h.startsWith('Bearer ')) throw new ApiError(401, 'Authentication required');
  const payload = verifyAccess(h.slice(7));
  const user = await User.findById(payload.sub);              // no tenant context yet
  if (!user || user.status !== 'active') throw new ApiError(401, 'Account inactive or not found');
  if ((user.tokenVersion || 0) !== payload.ver) throw new ApiError(401, 'Session revoked');
  if (String(user.tenantId || '') !== String(payload.tid || '')) throw new ApiError(401, 'Token/tenant mismatch');

  req.user = user;
  if (user.role === 'super_admin') return als.run({ tenantId: null }, next);

  await platformConfig.assertNotInMaintenance(user);          // maintenance mode: only Super Admin gets through
  const tenant = await Tenant.findById(user.tenantId).populate('plan');
  if (!tenant) throw new ApiError(401, 'Company not found');
  await guard.suspendIfExpired(tenant);                       // plan period over and not renewed -> suspend now
  if (tenant.status !== 'active') {
    if (tenant.suspendedReason === 'subscription_expired') {
      // restricted mode: only people who manage the subscription get in, and only the renewal routes work (global 402 guard)
      if (!user.can(P.SUBSCRIPTION_MANAGE)) throw new ApiError(403, 'Your company subscription has expired and the workspace is suspended. Ask your Company Admin to renew the plan.');
    } else throw new ApiError(403, 'Company account is suspended. Contact support.');
  }
  req.tenant = tenant;
  req.planExpired = tenant.status !== 'active' || !!(tenant.planExpiresAt && tenant.planExpiresAt < new Date());
  als.run({ tenantId: String(tenant._id) }, next);
});

exports.requireRole = (...roles) => (req, _res, next) =>
  roles.includes(req.user.role) ? next() : next(new ApiError(403, 'Forbidden'));

exports.requirePerm = (...perms) => (req, _res, next) =>
  perms.some((p) => req.user.can(p)) ? next() : next(new ApiError(403, 'You do not have permission for this action'));

// Blocks tenant routes when the plan has expired or the module is not in the plan.
exports.requireModule = (name) => (req, _res, next) => {
  if (req.planExpired) return next(new ApiError(402, 'Subscription expired. Please renew your plan.'));
  const mods = req.tenant?.plan?.modules || [];
  return mods.includes(name) ? next() : next(new ApiError(402, `The "${name}" module is not included in your plan. Upgrade to use it.`));
};

// Core features (tasks, teams) are not tied to a plan module; they only stop when the subscription has expired.
exports.requireActivePlan = (req, _res, next) => (req.planExpired ? next(new ApiError(402, 'Subscription expired. Please renew your plan.')) : next());

exports.tenantOnly = (req, _res, next) => (req.tenant ? next() : next(new ApiError(403, 'Company account required')));
