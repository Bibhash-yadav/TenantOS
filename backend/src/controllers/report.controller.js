const asyncHandler = require('../utils/asyncHandler');
const { User, Department, Attendance, LeaveRequest, Payslip, Project, Task, Review, Candidate, JobOpening, ExitRequest, Tenant, Invoice, AuditLog, Plan } = require('../models');
const { todayStr, monthRange } = require('../utils/dates');

const kv = (arr) => Object.fromEntries(arr.map((a) => [a._id ?? 'unknown', a.n]));

exports.company = asyncHandler(async (req, res) => {
  const today = todayStr(), month = req.query.month || today.slice(0, 7), { start, end } = monthRange(month);
  const [total, byStatus, byDept, att, todayAtt, leaves, onLeave, payroll, projects, taskAgg, perf, jobs, cands, exits, joiners] = await Promise.all([
    User.countDocuments({ status: { $ne: 'resigned' } }),
    User.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
    User.aggregate([{ $match: { status: 'active' } }, { $group: { _id: '$department', n: { $sum: 1 } } }, { $lookup: { from: 'departments', localField: '_id', foreignField: '_id', as: 'd' } }, { $project: { n: 1, name: { $ifNull: [{ $arrayElemAt: ['$d.name', 0] }, 'Unassigned'] } } }]),
    Attendance.aggregate([{ $match: { date: { $gte: start, $lte: end } } }, { $group: { _id: '$status', n: { $sum: 1 } } }]),
    Attendance.aggregate([{ $match: { date: today } }, { $group: { _id: '$status', n: { $sum: 1 } } }]),
    LeaveRequest.aggregate([{ $match: { from: { $lte: end }, to: { $gte: start } } }, { $group: { _id: '$status', n: { $sum: 1 } } }]),
    LeaveRequest.countDocuments({ status: 'approved', from: { $lte: today }, to: { $gte: today } }),
    Payslip.aggregate([{ $match: { month } }, { $group: { _id: '$status', n: { $sum: 1 }, gross: { $sum: '$gross' }, net: { $sum: '$net' } } }]),
    Project.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
    Task.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
    Review.aggregate([{ $group: { _id: null, avg: { $avg: '$rating' }, n: { $sum: 1 } } }]),
    JobOpening.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
    Candidate.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
    ExitRequest.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
    User.countDocuments({ joiningDate: { $gte: new Date(start), $lte: new Date(end + 'T23:59:59') } }),
  ]);
  const active = (byStatus.find((s) => s._id === 'active') || {}).n || 0;
  const presentToday = todayAtt.filter((a) => ['present', 'late', 'half_day'].includes(a._id)).reduce((s, a) => s + a.n, 0);
  res.json({
    month, totalEmployees: total, employeesByStatus: kv(byStatus), newJoiners: joiners,
    departmentWise: byDept.map((d) => ({ name: d.name, count: d.n })),
    attendanceMonth: kv(att), attendanceToday: { ...kv(todayAtt), present_total: presentToday, absent_estimate: Math.max(0, active - presentToday - onLeave) },
    leaves: kv(leaves), employeesOnLeaveToday: onLeave,
    payroll: payroll.map((p) => ({ status: p._id, count: p.n, gross: p.gross, net: p.net })),
    projects: kv(projects), tasks: kv(taskAgg), performance: { averageRating: perf[0] ? +perf[0].avg.toFixed(2) : null, reviews: perf[0]?.n || 0 },
    recruitment: { jobs: kv(jobs), candidates: kv(cands) }, resignations: kv(exits),
  });
});

exports.platform = asyncHandler(async (req, res) => {
  const [companies, byStatus, users, byPlan, revenue, recentTenants, activity, pendingApprovals] = await Promise.all([
    Tenant.countDocuments(), Tenant.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]), User.countDocuments({ role: { $ne: 'super_admin' } }),
    Tenant.aggregate([{ $group: { _id: '$plan', n: { $sum: 1 } } }, { $lookup: { from: 'plans', localField: '_id', foreignField: '_id', as: 'p' } }, { $project: { n: 1, name: { $ifNull: [{ $arrayElemAt: ['$p.name', 0] }, 'None'] } } }]),
    Invoice.aggregate([{ $match: { status: 'paid' } }, { $group: { _id: null, total: { $sum: '$amount' }, n: { $sum: 1 } } }]),
    Tenant.find().sort('-createdAt').limit(5).select('name tenantCode createdAt status'),
    AuditLog.countDocuments({ createdAt: { $gte: new Date(Date.now() - 864e5) } }),
    Invoice.countDocuments({ status: 'pending' }),
  ]);
  res.json({ totalCompanies: companies, companiesByStatus: kv(byStatus), totalUsers: users, subscriptions: byPlan.map((p) => ({ plan: p.name, count: p.n })), revenue: revenue[0] || { total: 0, n: 0 }, recentCompanies: recentTenants, actionsLast24h: activity, pendingApprovals });
});
