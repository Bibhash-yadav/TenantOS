// Pure helpers for subscription approval (unit tested).
const DAY = 864e5;

// New expiry for an approved purchase. Renewing the same, still-active plan extends from its current expiry.
exports.computeTerm = ({ now = new Date(), plan, currentPlanId, currentExpiry, currentStart }) => {
  const renewing = currentPlanId && String(currentPlanId) === String(plan._id) && currentExpiry && new Date(currentExpiry) > now;
  const startsAt = renewing ? (currentStart || now) : now;
  const base = renewing ? new Date(currentExpiry) : now;
  return { startsAt, expiresAt: new Date(base.getTime() + plan.durationDays * DAY), renewing: !!renewing };
};

const TXN = /^[A-Za-z0-9][A-Za-z0-9\-_/.]{3,63}$/;
exports.validTransactionId = (s) => TXN.test(String(s || '').trim());
// A purchase request may only leave 'pending' once.
exports.canTransition = (from, to) => from === 'pending' && ['paid', 'rejected', 'cancelled'].includes(to);
