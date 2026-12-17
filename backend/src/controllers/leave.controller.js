const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { LeaveRequest, LeaveBalance, LeaveType, User } = require('../models');
const { eachDay, isWeekend } = require('../utils/dates');
const { notify, notifyPerm } = require('../utils/notify');
const { scopeUserIds } = require('../utils/scope');
const { P } = require('../constants/permissions');
const audit = require('../utils/audit');

async function ensureBalances(userId, year) {
  const types = await LeaveType.find();
  for (const t of types) {
    await LeaveBalance.updateOne({ user: userId, leaveType: t._id, year }, { $setOnInsert: { allocated: t.daysPerYear, used: 0 } }, { upsert: true });
  }
}
// Weekdays only (weekends are not deducted)
const countDays = (from, to) => eachDay(from, to).filter((d) => !isWeekend(d)).length;

exports.balances = asyncHandler(async (req, res) => {
  const year = +req.query.year || new Date().getFullYear();
  const userId = req.query.user && req.user.can(P.LEAVE_APPROVE) ? req.query.user : req.user._id;
  await ensureBalances(userId, year);
  res.json(await LeaveBalance.find({ user: userId, year }).populate('leaveType', 'name code paid'));
});

exports.apply = asyncHandler(async (req, res) => {
  const { leaveType, from, to, reason } = req.body;
  if (!leaveType || !from || !to) throw new ApiError(400, 'leaveType, from and to are required');
  if (to < from) throw new ApiError(400, '"to" date cannot be before "from"');
  const type = await LeaveType.findById(leaveType);
  if (!type) throw new ApiError(404, 'Leave type not found');
  const days = countDays(from, to);
  if (days === 0) throw new ApiError(400, 'Selected range has no working days');
  const overlap = await LeaveRequest.findOne({ user: req.user._id, status: { $in: ['pending', 'approved'] }, from: { $lte: to }, to: { $gte: from } });
  if (overlap) throw new ApiError(409, 'You already have a leave request overlapping these dates');
  const year = +from.slice(0, 4);
  await ensureBalances(req.user._id, year);
  const bal = await LeaveBalance.findOne({ user: req.user._id, leaveType, year });
  if (type.paid && bal.allocated - bal.used < days) throw new ApiError(400, `Insufficient balance: ${bal.allocated - bal.used} day(s) left`);
  const reqDoc = await LeaveRequest.create({ user: req.user._id, leaveType, from, to, days, reason });
  const approverIds = req.user.reportingManager ? [req.user.reportingManager] : [];
  notify(approverIds, { title: 'Leave request', message: `${req.user.name} applied for ${days} day(s) of ${type.name}`, type: 'leave', link: '/leave' });
  notifyPerm(P.LEAVE_MANAGE, { title: 'Leave request', message: `${req.user.name} applied for ${days} day(s) of ${type.name}`, type: 'leave', link: '/leave' });
  res.status(201).json(reqDoc);
});

exports.mine = asyncHandler(async (req, res) => res.json(await LeaveRequest.find({ user: req.user._id }).populate('leaveType', 'name').sort('-createdAt')));

// Requests the current user may act on: HR/admin -> all; others -> their reporting chain
exports.pending = asyncHandler(async (req, res) => {
  const ids = req.user.can(P.LEAVE_MANAGE) ? null : (await scopeUserIds(req.user)).filter((i) => i !== String(req.user._id));
  const f = { status: req.query.status || 'pending' };
  if (ids) f.user = { $in: ids };
  res.json(await LeaveRequest.find(f).populate('user', 'name employeeId').populate('leaveType', 'name').sort('-createdAt'));
});

exports.decide = asyncHandler(async (req, res) => {
  const lr = await LeaveRequest.findById(req.params.id).populate('leaveType');
  if (!lr || lr.status !== 'pending') throw new ApiError(404, 'No pending request');
  if (String(lr.user) === String(req.user._id)) throw new ApiError(403, 'You cannot approve your own leave');
  if (!req.user.can(P.LEAVE_MANAGE)) {
    const ids = await scopeUserIds(req.user);
    if (!ids.includes(String(lr.user))) throw new ApiError(403, 'This employee is not in your team');
  }
  const approve = req.body.approve === true;
  lr.status = approve ? 'approved' : 'rejected'; lr.approver = req.user._id; lr.remarks = req.body.remarks;
  if (approve && lr.leaveType.paid) {
    const year = +lr.from.slice(0, 4);
    const r = await LeaveBalance.updateOne({ user: lr.user, leaveType: lr.leaveType._id, year, $expr: { $lte: [{ $add: ['$used', lr.days] }, '$allocated'] } }, { $inc: { used: lr.days } });
    if (!r.matchedCount) throw new ApiError(400, 'Employee no longer has sufficient balance');
  }
  await lr.save();
  notify(lr.user, { title: `Leave ${lr.status}`, message: `Your ${lr.leaveType.name} (${lr.from} to ${lr.to}) was ${lr.status}.${lr.remarks ? ' ' + lr.remarks : ''}`, type: 'leave', link: '/leave' });
  audit(req, approve ? 'approve' : 'reject', 'LeaveRequest', lr._id);
  res.json(lr);
});

exports.cancel = asyncHandler(async (req, res) => {
  const lr = await LeaveRequest.findOne({ _id: req.params.id, user: req.user._id });
  if (!lr || !['pending', 'approved'].includes(lr.status)) throw new ApiError(404, 'Cannot cancel this request');
  if (lr.status === 'approved') {
    if (lr.from <= new Date().toISOString().slice(0, 10)) throw new ApiError(400, 'Started leaves cannot be cancelled');
    await LeaveBalance.updateOne({ user: lr.user, leaveType: lr.leaveType, year: +lr.from.slice(0, 4) }, { $inc: { used: -lr.days } });
  }
  lr.status = 'cancelled'; await lr.save(); res.json(lr);
});

// Leave calendar: approved leaves overlapping a month
exports.calendar = asyncHandler(async (req, res) => {
  const ym = req.query.month || new Date().toISOString().slice(0, 7);
  const ids = await scopeUserIds(req.user);
  const f = { status: 'approved', from: { $lte: ym + '-31' }, to: { $gte: ym + '-01' } };
  if (ids) f.user = { $in: ids };
  res.json(await LeaveRequest.find(f).populate('user', 'name').populate('leaveType', 'name'));
});
