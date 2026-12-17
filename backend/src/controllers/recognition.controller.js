const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { Recognition, User } = require('../models');
const { notify } = require('../utils/notify');
const { P } = require('../constants/permissions');
const audit = require('../utils/audit');
const { todayStr } = require('../utils/dates');

const BADGES = ['Team Player', 'Innovator', 'Customer Hero', 'Problem Solver', 'Mentor', 'Above & Beyond'];
exports.BADGES = BADGES;
const POP = [{ path: 'from', select: 'name' }, { path: 'to', select: 'name department', populate: { path: 'department', select: 'name' } }];

exports.feed = asyncHandler(async (req, res) => {
  const f = {}; if (req.query.user) f.to = String(req.query.user);
  res.json({ badges: BADGES, items: await Recognition.find(f).populate(POP).sort('-createdAt').limit(100) });
});
exports.give = asyncHandler(async (req, res) => {
  const { to, message, kind = 'kudos', badge } = req.body;
  if (!['kudos', 'badge', 'employee_of_month'].includes(kind)) throw new ApiError(400, 'Invalid kind');
  if (String(to) === String(req.user._id)) throw new ApiError(400, 'You cannot recognise yourself');
  const target = await User.findOne({ _id: to, status: 'active' });
  if (!target) throw new ApiError(404, 'Employee not found');
  const privileged = req.user.can(P.PERFORMANCE_MANAGE);
  if (kind !== 'kudos' && !privileged) throw new ApiError(403, 'Only HR / admin can award badges or Employee of the Month');
  if (kind === 'badge' && !BADGES.includes(badge)) throw new ApiError(400, 'Pick a valid badge');
  if (kind === 'kudos') {
    if (!message || String(message).trim().length < 3) throw new ApiError(400, 'Write a short appreciation message');
    const today = new Date(); today.setHours(0, 0, 0, 0);
    if (await Recognition.countDocuments({ from: req.user._id, kind: 'kudos', createdAt: { $gte: today } }) >= 5) throw new ApiError(429, 'Daily limit of 5 peer appreciations reached');
  }
  const month = todayStr().slice(0, 7);
  if (kind === 'employee_of_month' && await Recognition.findOne({ kind, month })) throw new ApiError(409, 'Employee of the Month for this month is already awarded');
  const points = kind === 'kudos' ? 10 : kind === 'badge' ? 25 : 100;   // fixed server-side: callers cannot mint arbitrary points
  const r = await Recognition.create({ from: req.user._id, to: target._id, kind, badge: kind === 'badge' ? badge : undefined, points, message: String(message || '').slice(0, 500), month });
  notify(target._id, { title: kind === 'kudos' ? 'You were appreciated!' : kind === 'badge' ? `You earned the "${badge}" badge` : 'Employee of the Month!', message: `${req.user.name}${message ? ': ' + String(message).slice(0, 80) : ''}`, type: 'reward', link: '/recognition' });
  audit(req, 'award', 'Recognition', r._id, { kind, to: target._id });
  res.status(201).json(r);
});
exports.leaderboard = asyncHandler(async (req, res) => {
  const match = req.query.period === 'all' ? {} : { month: req.query.month || todayStr().slice(0, 7) };
  const rows = await Recognition.aggregate([{ $match: match }, { $group: { _id: '$to', points: { $sum: '$points' }, count: { $sum: 1 }, badges: { $push: '$badge' } } }, { $sort: { points: -1 } }, { $limit: 50 }]);
  const users = await User.find({ _id: { $in: rows.map((r) => r._id) } }).select('name department').populate('department', 'name');
  const um = Object.fromEntries(users.map((u) => [String(u._id), u]));
  const people = rows.map((r) => ({ user: { _id: r._id, name: um[String(r._id)]?.name || '—' }, department: um[String(r._id)]?.department?.name || '—', points: r.points, count: r.count, badges: [...new Set(r.badges.filter(Boolean))] }));
  const deptMap = {}; people.forEach((p) => { deptMap[p.department] = (deptMap[p.department] || 0) + p.points; });
  const eom = await Recognition.findOne({ kind: 'employee_of_month', month: todayStr().slice(0, 7) }).populate('to', 'name');
  res.json({ people, departments: Object.entries(deptMap).map(([name, points]) => ({ name, points })).sort((a, b) => b.points - a.points), employeeOfMonth: eom?.to?.name || null });
});
exports.mine = asyncHandler(async (req, res) => {
  const items = await Recognition.find({ to: req.user._id }).populate('from', 'name').sort('-createdAt');
  res.json({ totalPoints: items.reduce((s, i) => s + i.points, 0), badges: [...new Set(items.map((i) => i.badge).filter(Boolean))], items });
});
