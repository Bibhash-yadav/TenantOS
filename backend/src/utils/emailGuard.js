// One person (email) may belong to only ONE company at a time.
// An email is "taken" while any account with it, in any company, is not 'resigned'.
// It becomes free for another company once HR completes the exit/resignation (account status -> 'resigned').
const { User } = require('../models');
const { als } = require('../context');
const ApiError = require('./ApiError');

exports.TAKEN_MSG = 'This email is currently in use at another company. The employee must resign there (exit completed by that company\'s HR) before joining a new company.';

exports.NEUTRAL_MSG = 'This email address cannot be used to register. Use a different email, or contact support.';

// neutral: for public (not signed-in) endpoints, so the response does not confirm that an email exists elsewhere
exports.assertEmailAvailable = async (email, { tenantId, excludeUserId, neutral } = {}) => {
  email = String(email).trim().toLowerCase();
  const q = { email, status: { $ne: 'resigned' } };
  if (excludeUserId) q._id = { $ne: excludeUserId };
  const rows = await als.run({ tenantId: null }, () => User.find(q).select('tenantId role').lean());   // platform-wide lookup, ignores tenant scoping on purpose
  if (rows.some((r) => r.role === 'super_admin')) throw new ApiError(409, neutral ? exports.NEUTRAL_MSG : 'This email address is reserved');
  const elsewhere = rows.filter((r) => !tenantId || String(r.tenantId) !== String(tenantId));
  if (elsewhere.length) throw new ApiError(409, neutral ? exports.NEUTRAL_MSG : exports.TAKEN_MSG);
};
