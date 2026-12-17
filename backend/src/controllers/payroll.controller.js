const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { SalaryStructure, Payslip, User, Attendance, LeaveRequest, PayrollAdjustment } = require('../models');
const buildPdf = require('../utils/pdf');
const { monthRange, eachDay, isWeekend, weekdaysInMonth } = require('../utils/dates');
const { notify } = require('../utils/notify');
const audit = require('../utils/audit');

const sum = (a = []) => a.reduce((s, x) => s + (x.amount || 0), 0);
const round2 = (n) => Math.round(n * 100) / 100;

exports.structures = asyncHandler(async (req, res) => res.json(await SalaryStructure.find().populate('user', 'name employeeId')));
exports.myStructure = asyncHandler(async (req, res) => res.json(await SalaryStructure.findOne({ user: req.user._id })));
exports.saveStructure = asyncHandler(async (req, res) => {
  const { user, basic, allowances = [], deductions = [] } = req.body;
  if (!(await User.findById(user))) throw new ApiError(404, 'Employee not found');
  const s = await SalaryStructure.findOneAndUpdate({ user }, { $set: { basic, allowances, deductions, effectiveFrom: new Date() } }, { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true });
  audit(req, 'save_salary', 'SalaryStructure', s._id);
  res.json(s);
});

// Monthly salary calculation: LOP = working days without presence or paid leave.
exports.generate = asyncHandler(async (req, res) => {
  const month = req.body.month;
  if (!/^\d{4}-\d{2}$/.test(month || '')) throw new ApiError(400, 'month must be YYYY-MM');
  const { start, end } = monthRange(month);
  const workingDays = weekdaysInMonth(month);
  const structures = await SalaryStructure.find();
  let created = 0, skipped = 0;
  for (const s of structures) {
    const u = await User.findById(s.user).select('status');
    if (!u || u.status !== 'active') { skipped++; continue; }
    if (await Payslip.findOne({ user: s.user, month, status: 'paid' })) { skipped++; continue; }
    const att = await Attendance.find({ user: s.user, date: { $gte: start, $lte: end } });
    let present = 0; att.forEach((a) => { if (a.status === 'present' || a.status === 'late') present += 1; else if (a.status === 'half_day') present += 0.5; });
    const leaves = await LeaveRequest.find({ user: s.user, status: 'approved', from: { $lte: end }, to: { $gte: start } }).populate('leaveType', 'paid');
    let paidLeave = 0;
    leaves.forEach((l) => { if (l.leaveType?.paid) eachDay(l.from < start ? start : l.from, l.to > end ? end : l.to).forEach((d) => { if (!isWeekend(d)) paidLeave += 1; }); });
    const lopDays = Math.max(0, workingDays - present - paidLeave);
    const allow = sum(s.allowances), ded = sum(s.deductions);
    const lopAmount = round2(((s.basic + allow) / workingDays) * lopDays);
    // overtime: minutes beyond the company threshold, paid at hourly rate x multiplier (rate from basic / working days / standard hours)
    const stg = req.tenant.settings || {};
    const otMinutes = att.reduce((a, r) => a + (r.overtimeMinutes || 0), 0);
    const hourly = s.basic / workingDays / (stg.workHoursPerDay || 8);
    const adj = await PayrollAdjustment.find({ user: s.user, month });
    const adjSum = (t) => adj.filter((a) => a.type === t).reduce((x, a) => x + a.amount, 0);
    const overtimePay = round2((otMinutes / 60) * hourly * (stg.overtimeMultiplier || 1.5) + adjSum('overtime'));
    const bonus = adjSum('bonus'), incentive = adjSum('incentive'), extraDed = adjSum('deduction');
    const gross = round2(s.basic + allow + overtimePay + bonus + incentive);
    const net = Math.max(0, round2(gross - ded - extraDed - lopAmount));
    const items = [{ label: 'Basic', kind: 'earning', amount: s.basic }, ...(s.allowances || []).map((a) => ({ label: a.name || a.label || 'Allowance', kind: 'earning', amount: a.amount })),
      ...(overtimePay ? [{ label: 'Overtime', kind: 'earning', amount: overtimePay }] : []), ...(bonus ? [{ label: 'Bonus', kind: 'earning', amount: bonus }] : []), ...(incentive ? [{ label: 'Incentive', kind: 'earning', amount: incentive }] : []),
      ...(s.deductions || []).map((d) => ({ label: d.name || d.label || 'Deduction', kind: 'deduction', amount: d.amount })), ...(extraDed ? [{ label: 'Other deductions', kind: 'deduction', amount: extraDed }] : []), ...(lopAmount ? [{ label: 'Loss of pay', kind: 'deduction', amount: lopAmount }] : [])];
    await Payslip.findOneAndUpdate({ user: s.user, month }, { $set: { basic: s.basic, allowances: allow, deductions: ded, workingDays, presentDays: present, paidLeaveDays: paidLeave, lopDays, lopAmount, gross, net, bonus, incentive, overtimeMinutes: otMinutes, overtimePay, extraDeductions: extraDed, items, status: 'draft' } }, { upsert: true, setDefaultsOnInsert: true });
    created++;
  }
  audit(req, 'generate_payroll', 'Payslip', null, { month, created });
  res.json({ month, generated: created, skipped });
});
exports.list = asyncHandler(async (req, res) => {
  const f = {}; if (req.query.month) f.month = req.query.month;
  res.json(await Payslip.find(f).populate('user', 'name employeeId').sort('-month'));
});
exports.markPaid = asyncHandler(async (req, res) => {
  const filter = { month: req.body.month, status: 'draft' };
  if (req.body.ids?.length) filter._id = { $in: req.body.ids };
  const slips = await Payslip.find(filter);
  for (const p of slips) { p.status = 'paid'; p.paidOn = new Date(); p.paymentRef = `PAY-${Date.now()}-${String(p._id).slice(-4)}`; await p.save(); }
  notify(slips.map((s) => s.user), { title: 'Payslip available', message: `Your payslip for ${req.body.month} is ready.`, type: 'payroll', link: '/payslips' });
  audit(req, 'mark_paid', 'Payslip', null, { month: req.body.month, count: slips.length });
  res.json({ paid: slips.length });
});
// Employees see only their own paid payslips
exports.mine = asyncHandler(async (req, res) => res.json(await Payslip.find({ user: req.user._id, status: 'paid' }).sort('-month')));
exports.exportCsv = asyncHandler(async (req, res) => {
  const slips = await Payslip.find(req.query.month ? { month: req.query.month } : {}).populate('user', 'name employeeId');
  const esc = (v) => { const s = String(v ?? ''); return /^[=+\-@]/.test(s) ? `'${s}` : s; };   // CSV-injection guard
  const rows = [['Employee ID', 'Name', 'Month', 'Basic', 'Allowances', 'Deductions', 'LOP Days', 'LOP Amount', 'Gross', 'Net', 'Status']];
  slips.forEach((p) => rows.push([p.user?.employeeId, p.user?.name, p.month, p.basic, p.allowances, p.deductions, p.lopDays, p.lopAmount, p.gross, p.net, p.status]));
  res.setHeader('Content-Type', 'text/csv'); res.setHeader('Content-Disposition', 'attachment; filename="payroll.csv"');
  res.send(rows.map((r) => r.map((c) => `"${esc(c).replace(/"/g, '""')}"`).join(',')).join('\n'));
});

// ---- Adjustments (bonus / incentive / deduction / overtime) ----
exports.adjustments = asyncHandler(async (req, res) => { const f = {}; if (req.query.month) f.month = String(req.query.month); if (req.query.user) f.user = String(req.query.user); res.json(await PayrollAdjustment.find(f).populate('user', 'name employeeId').sort('-createdAt').limit(500)); });
exports.addAdjustment = asyncHandler(async (req, res) => {
  const { user, month, type, amount, note } = req.body;
  if (!/^\d{4}-\d{2}$/.test(month || '')) throw new ApiError(400, 'month must be YYYY-MM');
  if (!['bonus', 'incentive', 'deduction', 'overtime'].includes(type)) throw new ApiError(400, 'Invalid type');
  if (!(+amount > 0)) throw new ApiError(400, 'Amount must be positive');
  if (!(await User.findById(user))) throw new ApiError(404, 'Employee not found');
  if (await Payslip.findOne({ user, month, status: 'paid' })) throw new ApiError(409, 'Payslip for this month is already paid');
  const a = await PayrollAdjustment.create({ user, month, type, amount: +amount, note, createdBy: req.user._id });
  audit(req, 'payroll_adjustment', 'PayrollAdjustment', a._id, { type, amount: +amount, month }); res.status(201).json(a);
});
exports.deleteAdjustment = asyncHandler(async (req, res) => {
  const a = await PayrollAdjustment.findById(req.params.id); if (!a) throw new ApiError(404, 'Not found');
  if (await Payslip.findOne({ user: a.user, month: a.month, status: 'paid' })) throw new ApiError(409, 'Payslip already paid');
  await a.deleteOne(); audit(req, 'delete_adjustment', 'PayrollAdjustment', a._id); res.json({ message: 'Removed' });
});
// ---- Payment history & payslip PDF ----
exports.history = asyncHandler(async (req, res) => {
  const uid = req.user.can('payroll.manage') && req.query.user ? req.query.user : req.user._id;
  res.json(await Payslip.find({ user: uid, status: 'paid' }).sort('-month').select('month net gross paidOn paymentRef'));
});
exports.pdf = asyncHandler(async (req, res) => {
  const p = await Payslip.findById(req.params.id).populate('user', 'name employeeId email');
  if (!p) throw new ApiError(404, 'Payslip not found');
  const own = String(p.user._id) === String(req.user._id);
  if (!own && !req.user.can('payroll.manage')) throw new ApiError(404, 'Payslip not found');
  if (own && !req.user.can('payroll.manage') && p.status !== 'paid') throw new ApiError(404, 'Payslip not found');
  const cur = req.tenant.settings?.currency || 'INR'; const m = (n) => `${cur} ${Number(n || 0).toFixed(2)}`;
  const ops = [{ t: 'rect', x: 0, y: 780, w: 595, h: 62, fill: [0.15, 0.2, 0.5] }, { t: 'text', x: 40, y: 805, s: req.tenant.name, size: 18, bold: true, color: [1, 1, 1] }, { t: 'text', x: 40, y: 788, s: `Payslip for ${p.month}`, size: 11, color: [1, 1, 1] },
    { t: 'text', x: 40, y: 750, s: `Employee: ${p.user.name}`, size: 11, bold: true }, { t: 'text', x: 40, y: 734, s: `Employee ID: ${p.user.employeeId || '-'}`, size: 10 },
    { t: 'text', x: 320, y: 750, s: `Working days: ${p.workingDays}   Present: ${p.presentDays}`, size: 10 }, { t: 'text', x: 320, y: 734, s: `Paid leave: ${p.paidLeaveDays}   LOP days: ${p.lopDays}`, size: 10 },
    { t: 'rect', x: 40, y: 700, w: 515, h: 18, fill: [0.9, 0.92, 1] }, { t: 'text', x: 46, y: 705, s: 'EARNINGS', size: 10, bold: true }, { t: 'text', x: 316, y: 705, s: 'DEDUCTIONS', size: 10, bold: true }];
  const items = p.items?.length ? p.items : [{ label: 'Basic', kind: 'earning', amount: p.basic }, { label: 'Allowances', kind: 'earning', amount: p.allowances }, { label: 'Deductions', kind: 'deduction', amount: p.deductions }, { label: 'Loss of pay', kind: 'deduction', amount: p.lopAmount }];
  let ye = 680, yd = 680;
  items.filter((i) => i.kind === 'earning').forEach((i) => { ops.push({ t: 'text', x: 46, y: ye, s: i.label, size: 10 }, { t: 'text', x: 200, y: ye, s: m(i.amount), size: 10 }); ye -= 16; });
  items.filter((i) => i.kind === 'deduction').forEach((i) => { ops.push({ t: 'text', x: 316, y: yd, s: i.label, size: 10 }, { t: 'text', x: 470, y: yd, s: m(i.amount), size: 10 }); yd -= 16; });
  const y = Math.min(ye, yd) - 10;
  ops.push({ t: 'line', x1: 40, y1: y, x2: 555, y2: y }, { t: 'text', x: 46, y: y - 18, s: `Gross: ${m(p.gross)}`, size: 11, bold: true }, { t: 'text', x: 316, y: y - 18, s: `NET PAY: ${m(p.net)}`, size: 13, bold: true, color: [0.1, 0.4, 0.1] },
    { t: 'text', x: 40, y: y - 50, s: p.status === 'paid' ? `Paid on ${new Date(p.paidOn).toDateString()}  Ref: ${p.paymentRef}` : 'Status: DRAFT (not yet paid)', size: 9 }, { t: 'text', x: 40, y: 40, s: 'This is a system-generated payslip and does not require a signature.', size: 8, color: [0.4, 0.4, 0.4] });
  res.setHeader('Content-Type', 'application/pdf'); res.setHeader('Content-Disposition', `attachment; filename="payslip-${p.month}.pdf"`);
  res.send(buildPdf([ops]));
});
