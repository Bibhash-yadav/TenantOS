const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const M = require('../models');
const { todayStr, monthRange } = require('../utils/dates');
const { scopeUserIds } = require('../utils/scope');
const { P } = require('../constants/permissions');

const monthsBack = (n) => { const out = []; const d = new Date(); d.setDate(1); for (let i = n - 1; i >= 0; i--) { const x = new Date(d.getFullYear(), d.getMonth() - i, 1); out.push(`${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`); } return out; };
const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : 0);

// ---------------- Employee self-service portal (own data only) ----------------
exports.portal = asyncHandler(async (req, res) => {
  const me = req.user, ym = todayStr().slice(0, 7), { start, end } = monthRange(ym), year = new Date().getFullYear();
  const [u, att, balances, leaves, payslips, docs, tasks, assets, enr, recog, tickets, goals, structure] = await Promise.all([
    M.User.findById(me._id).populate('department designation team branch reportingManager', 'name').select('-password'),
    M.Attendance.find({ user: me._id, date: { $gte: start, $lte: end } }).sort('date'),
    M.LeaveBalance.find({ user: me._id, year }).populate('leaveType', 'name code'),
    M.LeaveRequest.find({ user: me._id }).populate('leaveType', 'name').sort('-createdAt').limit(8),
    M.Payslip.find({ user: me._id, status: 'paid' }).sort('-month').limit(12),
    M.Document.find({ owner: me._id }).select('-file.path').sort('-createdAt').limit(50),
    M.Task.find({ assignee: me._id }).select('title status progress dueDate priority').sort('dueDate').limit(100),
    M.Asset.find({ assignedTo: me._id }).select('tag name category'),
    M.Enrollment.find({ user: me._id }).populate('course', 'title').limit(20),
    M.Recognition.find({ to: me._id }),
    M.HRRequest.find({ user: me._id, status: { $in: ['open', 'in_progress'] } }).select('ticketNo subject status').limit(10),
    M.Goal.find({ user: me._id, status: { $ne: 'completed' } }).limit(10),
    M.SalaryStructure.findOne({ user: me._id }),
  ]);
  const now = new Date();
  const c = { present: 0, late: 0, half_day: 0, absent: 0, on_leave: 0 }; att.forEach((a) => { c[a.status] = (c[a.status] || 0) + 1; });
  res.json({
    profile: u, attendance: { month: ym, ...c, workMinutes: att.reduce((s, a) => s + (a.workMinutes || 0), 0), overtimeMinutes: att.reduce((s, a) => s + (a.overtimeMinutes || 0), 0), days: att.map((a) => ({ date: a.date, status: a.status, mode: a.mode })) },
    leave: { balances: balances.map((b) => ({ type: b.leaveType?.name, allocated: b.allocated, used: b.used, remaining: b.allocated - b.used })), recent: leaves },
    payslips, taxDocuments: docs.filter((d) => ['tax', 'payslip'].includes(d.category)), documents: docs,
    tasks: { total: tasks.length, todo: tasks.filter((t) => t.status === 'todo').length, inProgress: tasks.filter((t) => t.status === 'in_progress').length, review: tasks.filter((t) => t.status === 'review').length, done: tasks.filter((t) => t.status === 'done').length, overdue: tasks.filter((t) => t.status !== 'done' && t.dueDate && t.dueDate < now).length, upcoming: tasks.filter((t) => t.status !== 'done').slice(0, 6) },
    assets, learning: enr.map((e) => ({ _id: e._id, course: e.course?.title, status: e.status, progress: e.progress })), rewardPoints: recog.reduce((s, r) => s + r.points, 0), openTickets: tickets, goals,
    ctc: structure ? { basic: structure.basic, allowances: (structure.allowances || []).reduce((s, a) => s + (a.amount || 0), 0), deductions: (structure.deductions || []).reduce((s, a) => s + (a.amount || 0), 0) } : null,
  });
});

// ---------------- Advanced HR analytics ----------------
exports.analytics = asyncHandler(async (req, res) => {
  const n = Math.min(12, Math.max(3, +req.query.months || 6)), months = monthsBack(n);
  const first = monthRange(months[0]).start, last = monthRange(months[n - 1]).end;
  const [users, dept, attAgg, payAgg, taskAgg, reviews, exits, otAgg] = await Promise.all([
    M.User.find({ role: { $ne: 'super_admin' } }).select('status department joiningDate updatedAt'),
    M.Department.find().select('name'),
    M.Attendance.aggregate([{ $match: { date: { $gte: first, $lte: last } } }, { $group: { _id: { m: { $substr: ['$date', 0, 7] }, s: '$status' }, n: { $sum: 1 }, late: { $sum: '$lateMinutes' } } }]),
    M.Payslip.aggregate([{ $match: { month: { $gte: months[0], $lte: months[n - 1] } } }, { $group: { _id: '$month', gross: { $sum: '$gross' }, net: { $sum: '$net' }, overtime: { $sum: '$overtimePay' }, bonus: { $sum: { $add: ['$bonus', '$incentive'] } }, paid: { $sum: { $cond: [{ $eq: ['$status', 'paid'] }, '$net', 0] } } } }]),
    M.Task.aggregate([{ $lookup: { from: 'users', localField: 'assignee', foreignField: '_id', as: 'u' } }, { $unwind: { path: '$u', preserveNullAndEmptyArrays: true } },
      { $group: { _id: '$u.department', total: { $sum: 1 }, done: { $sum: { $cond: [{ $eq: ['$status', 'done'] }, 1, 0] } }, onTime: { $sum: { $cond: [{ $and: [{ $eq: ['$status', 'done'] }, { $or: [{ $not: ['$dueDate'] }, { $lte: ['$completedAt', '$dueDate'] }] }] }, 1, 0] } } } }]),
    M.Review.aggregate([{ $lookup: { from: 'users', localField: 'user', foreignField: '_id', as: 'u' } }, { $unwind: '$u' }, { $group: { _id: '$u.department', avg: { $avg: '$rating' }, n: { $sum: 1 } } }]),
    M.ExitRequest.find({ status: 'completed', updatedAt: { $gte: new Date(Date.now() - 365 * 864e5) } }).select('updatedAt'),
    M.Task.aggregate([{ $match: { status: 'done', completedAt: { $gte: new Date(first) } } }, { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$completedAt' } }, n: { $sum: 1 } } }]),
  ]);
  const active = users.filter((u) => u.status === 'active').length, headcount = users.filter((u) => u.status !== 'resigned' || true).length;
  const avgHeadcount = Math.max(1, (active + active + exits.length) / 2);
  const dn = Object.fromEntries(dept.map((d) => [String(d._id), d.name]));
  const attendanceTrend = months.map((m) => { const g = (s) => attAgg.filter((a) => a._id.m === m && a._id.s === s).reduce((x, a) => x + a.n, 0); const tot = ['present', 'late', 'half_day', 'absent', 'on_leave'].reduce((x, s) => x + g(s), 0); const lateMin = attAgg.filter((a) => a._id.m === m).reduce((x, a) => x + a.late, 0);
    return { month: m, present: g('present'), late: g('late'), halfDay: g('half_day'), absent: g('absent'), onLeave: g('on_leave'), attendanceRate: pct(g('present') + g('late') + g('half_day'), tot), lateRate: pct(g('late'), tot), avgLateMinutes: g('late') ? Math.round(lateMin / g('late')) : 0 }; });
  const payrollTrend = months.map((m) => { const p = payAgg.find((x) => x._id === m) || {}; return { month: m, gross: Math.round(p.gross || 0), net: Math.round(p.net || 0), overtime: Math.round(p.overtime || 0), bonus: Math.round(p.bonus || 0), paid: Math.round(p.paid || 0) }; });
  const departments = dept.map((d) => { const id = String(d._id), t = taskAgg.find((x) => String(x._id) === id) || {}, r = reviews.find((x) => String(x._id) === id) || {};
    return { name: d.name, headcount: users.filter((u) => String(u.department) === id && u.status === 'active').length, tasks: t.total || 0, completionRate: pct(t.done || 0, t.total || 0), onTimeRate: pct(t.onTime || 0, t.done || 0), avgRating: r.avg ? Math.round(r.avg * 100) / 100 : null }; });
  const productivity = months.map((m) => ({ month: m, tasksCompleted: (otAgg.find((x) => x._id === m) || {}).n || 0 }));
  const turnover = { exits12m: exits.length, rate: pct(exits.length, avgHeadcount), avgHeadcount: Math.round(avgHeadcount) };
  const lastAtt = attendanceTrend[n - 1], prevAtt = attendanceTrend[n - 2], lastPay = payrollTrend[n - 1], prevPay = payrollTrend[n - 2];
  const insights = [];
  if (lastAtt?.present + lastAtt?.late > 0) insights.push(`Attendance rate this month is ${lastAtt.attendanceRate}%${prevAtt?.attendanceRate ? ` (${lastAtt.attendanceRate >= prevAtt.attendanceRate ? 'up' : 'down'} ${Math.abs(Math.round((lastAtt.attendanceRate - prevAtt.attendanceRate) * 10) / 10)} pts vs last month)` : ''}; ${lastAtt.lateRate}% of check-ins were late.`);
  if (lastPay?.gross) insights.push(`Payroll cost is ${lastPay.gross.toLocaleString()}${prevPay?.gross ? ` (${lastPay.gross >= prevPay.gross ? '+' : '-'}${pct(Math.abs(lastPay.gross - prevPay.gross), prevPay.gross)}% vs last month)` : ''}.`);
  const best = [...departments].filter((d) => d.tasks).sort((a, b) => b.completionRate - a.completionRate)[0], worst = [...departments].filter((d) => d.tasks >= 3).sort((a, b) => a.completionRate - b.completionRate)[0];
  if (best) insights.push(`${best.name} leads on task completion (${best.completionRate}%).`); if (worst && worst !== best) insights.push(`${worst.name} has the lowest task completion (${worst.completionRate}%) and may need support.`);
  insights.push(`Employee turnover over the last 12 months is ${turnover.rate}% (${turnover.exits12m} exits).`);
  res.json({ months, headcount: { active, total: headcount }, attendanceTrend, payrollTrend, departments, productivity, turnover, insights });
});

// ---------------- Team workload (also used by projects) ----------------
exports.workload = asyncHandler(async (req, res) => {
  const ids = await scopeUserIds(req.user);
  const f = { status: { $ne: 'done' } }; if (ids) f.assignee = { $in: ids };
  const tasks = await M.Task.find(f).select('assignee priority dueDate estimateMinutes status').populate('assignee', 'name');
  const by = {}; const now = new Date();
  tasks.forEach((t) => { const k = String(t.assignee?._id); const x = (by[k] ||= { user: t.assignee?.name || '—', open: 0, overdue: 0, urgent: 0, estimateHours: 0 }); x.open++; if (t.dueDate && t.dueDate < now) x.overdue++; if (t.priority === 'urgent' || t.priority === 'high') x.urgent++; x.estimateHours += (t.estimateMinutes || 0) / 60; });
  res.json(Object.values(by).map((x) => ({ ...x, estimateHours: Math.round(x.estimateHours * 10) / 10, load: x.open + x.overdue * 2 + x.urgent })).sort((a, b) => b.load - a.load));
});
