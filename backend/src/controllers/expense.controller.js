const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { Expense, User, WorkflowRule } = require('../models');
const { notify } = require('../utils/notify');
const { P } = require('../constants/permissions');
const audit = require('../utils/audit');
const hooks = require('../utils/webhooks');

const POP = [{ path: 'user', select: 'name employeeId reportingManager' }, { path: 'project', select: 'name' }, { path: 'steps.by', select: 'name' }];
const CATS = ['travel', 'food', 'accommodation', 'supplies', 'software', 'training', 'other'];

// Approval chain comes from an active workflow rule (amount/category), else reporting manager -> HR.
async function chainFor(user, amount, category) {
  const rules = await WorkflowRule.find({ entity: 'expense', active: true }).sort('minAmount');
  const rule = rules.find((r) => amount >= (r.minAmount || 0) && (r.maxAmount == null || amount <= r.maxAmount) && (!r.category || r.category === category));
  let steps = rule?.steps?.length ? [...rule.steps] : ['reporting_manager', 'hr'];
  if (!user.reportingManager) steps = steps.filter((s) => s !== 'reporting_manager');
  if (user.role === 'hr' || user.can(P.EXPENSES_APPROVE)) steps = steps.filter((s) => s !== 'hr');       // never approve own claim
  if (user.role === 'company_admin') steps = steps.filter((s) => s !== 'company_admin');
  if (!steps.length) steps = [user.role === 'company_admin' ? 'hr' : 'company_admin'];
  return steps;
}
// Can `me` act on the current step of `e`? (self-approval is always refused)
const canAct = (me, e) => {
  if (String(e.user._id || e.user) === String(me._id)) return false;
  const step = e.steps[e.currentStep]; if (!step || step.status !== 'waiting' || e.status !== 'pending') return false;
  if (me.role === 'company_admin') return true;
  if (step.role === 'reporting_manager') return String(e.user.reportingManager || '') === String(me._id);
  if (step.role === 'hr') return me.can(P.EXPENSES_APPROVE);
  return false;
};

exports.create = asyncHandler(async (req, res) => {
  const amount = +req.body.amount;
  if (!req.body.title || !(amount > 0)) throw new ApiError(400, 'Title and a positive amount are required');
  const category = CATS.includes(req.body.category) ? req.body.category : 'other';
  const steps = (await chainFor(req.user, amount, category)).map((role) => ({ role }));
  const e = await Expense.create({ user: req.user._id, title: String(req.body.title).slice(0, 200), category, amount, date: req.body.date || new Date(), project: req.body.project || undefined, notes: req.body.notes,
    receipts: (req.files || []).map((f) => ({ path: f.path, originalName: f.originalname, mime: f.mimetype, size: f.size })), steps });
  await announceStep(req, e);
  res.status(201).json(e);
});
async function announceStep(req, e) {
  const step = e.steps[e.currentStep]; if (!step) return;
  const msg = { title: 'Expense awaiting approval', message: `${req.user.name}: ${e.title} (${e.amount})`, type: 'expense', link: '/expenses' };
  if (step.role === 'reporting_manager') { const u = await User.findById(e.user); if (u?.reportingManager) notify(u.reportingManager, msg); }
  else if (step.role === 'hr') require('../utils/notify').notifyPerm(P.EXPENSES_APPROVE, msg);
  else require('../utils/notify').notifyAll(msg, { role: 'company_admin' });
}
exports.mine = asyncHandler(async (req, res) => res.json(await Expense.find({ user: req.user._id }).populate(POP).sort('-createdAt')));
// Claims waiting for ME + (HR/admin) all claims
exports.queue = asyncHandler(async (req, res) => {
  const all = await Expense.find({ status: { $in: ['pending', 'approved'] } }).populate(POP).sort('createdAt');
  res.json(all.map((e) => ({ ...e.toObject(), canAct: canAct(req.user, e), canReimburse: e.status === 'approved' && req.user.can(P.EXPENSES_APPROVE) && String(e.user._id) !== String(req.user._id) }))
    .filter((e) => e.canAct || e.canReimburse || req.user.can(P.EXPENSES_APPROVE) || req.user.role === 'company_admin'));
});
exports.history = asyncHandler(async (req, res) => res.json(await Expense.find({ status: { $in: ['reimbursed', 'rejected'] } }).populate(POP).sort('-updatedAt').limit(200)));
exports.decide = asyncHandler(async (req, res) => {
  const e = await Expense.findById(req.params.id).populate('user', 'name reportingManager');
  if (!e) throw new ApiError(404, 'Expense not found');
  if (!canAct(req.user, e)) throw new ApiError(403, 'You cannot act on this claim at its current step');
  const approve = req.body.decision === 'approve';
  if (!approve && !req.body.note) throw new ApiError(400, 'A reason is required to reject');
  const idx = e.currentStep;
  // atomic step transition: only succeeds if the claim is still on this step
  const set = { [`steps.${idx}.status`]: approve ? 'approved' : 'rejected', [`steps.${idx}.by`]: req.user._id, [`steps.${idx}.note`]: req.body.note, [`steps.${idx}.at`]: new Date() };
  if (!approve) set.status = 'rejected'; else if (idx + 1 >= e.steps.length) set.status = 'approved'; else set.currentStep = idx + 1;
  const upd = await Expense.findOneAndUpdate({ _id: e._id, status: 'pending', currentStep: idx, [`steps.${idx}.status`]: 'waiting' }, { $set: set }, { new: true }).populate(POP);
  if (!upd) throw new ApiError(409, 'This claim was already processed');
  audit(req, approve ? 'approve' : 'reject', 'Expense', e._id, { step: idx });
  notify(e.user._id, { title: `Expense ${approve ? (upd.status === 'approved' ? 'approved' : 'moved to next approver') : 'rejected'}`, message: e.title, type: 'expense', link: '/expenses' });
  if (approve && upd.status === 'pending') await announceStep({ user: e.user }, upd);
  res.json(upd);
});
exports.reimburse = asyncHandler(async (req, res) => {
  const e = await Expense.findById(req.params.id);
  if (!e) throw new ApiError(404, 'Expense not found');
  if (String(e.user) === String(req.user._id)) throw new ApiError(403, 'You cannot reimburse your own claim');
  const upd = await Expense.findOneAndUpdate({ _id: e._id, status: 'approved' }, { $set: { status: 'reimbursed', reimbursedOn: new Date(), reimbursedBy: req.user._id, paymentRef: req.body.paymentRef || `REIMB-${Date.now()}-${String(e._id).slice(-4)}` } }, { new: true });
  if (!upd) throw new ApiError(409, 'Claim is not approved or was already reimbursed');
  audit(req, 'reimburse', 'Expense', e._id, { amount: e.amount });
  notify(e.user, { title: 'Expense reimbursed', message: `${e.title}: ${e.amount} (${upd.paymentRef})`, type: 'expense', link: '/expenses' });
  hooks.emit(req.user.tenantId, 'expense.reimbursed', { title: e.title, amount: e.amount });
  res.json(upd);
});
exports.receipt = asyncHandler(async (req, res) => {
  const e = await Expense.findById(req.params.id).populate('user', 'reportingManager');
  if (!e) throw new ApiError(404, 'Expense not found');
  const mine = String(e.user._id) === String(req.user._id);
  if (!mine && !req.user.can(P.EXPENSES_APPROVE) && String(e.user.reportingManager || '') !== String(req.user._id) && req.user.role !== 'company_admin') throw new ApiError(403, 'Forbidden');
  const f = e.receipts.id(req.params.fileId); if (!f) throw new ApiError(404, 'File not found');
  res.download(f.path, f.originalName);
});
exports.cancel = asyncHandler(async (req, res) => {
  const e = await Expense.findOneAndDelete({ _id: req.params.id, user: req.user._id, status: 'pending', currentStep: 0 });
  if (!e) throw new ApiError(400, 'Only your own un-actioned pending claims can be withdrawn');
  res.json({ message: 'Withdrawn' });
});

// ---------- Workflow rules (custom approval builder) ----------
exports.rules = asyncHandler(async (_req, res) => res.json(await WorkflowRule.find().populate('assignUser', 'name').sort('entity minAmount')));
exports.saveRule = asyncHandler(async (req, res) => {
  const b = req.body;
  if (!b.name || !['expense', 'ticket'].includes(b.entity)) throw new ApiError(400, 'Name and entity (expense|ticket) are required');
  const data = { name: b.name, entity: b.entity, active: b.active !== false, category: b.category || undefined, priority: b.priority || undefined };
  if (b.entity === 'expense') {
    data.minAmount = Math.max(0, +b.minAmount || 0); data.maxAmount = b.maxAmount === '' || b.maxAmount == null ? undefined : +b.maxAmount;
    data.steps = (b.steps || []).filter((s) => ['reporting_manager', 'hr', 'company_admin'].includes(s));
    if (!data.steps.length) throw new ApiError(400, 'Add at least one approval step');
  } else { data.assignRole = ['hr', 'company_admin'].includes(b.assignRole) ? b.assignRole : ''; data.assignUser = b.assignUser || undefined; if (!data.assignRole && !data.assignUser) throw new ApiError(400, 'Choose who tickets are assigned to'); }
  const r = req.params.id ? await WorkflowRule.findByIdAndUpdate(req.params.id, { $set: data }, { new: true }) : await WorkflowRule.create(data);
  if (!r) throw new ApiError(404, 'Rule not found');
  audit(req, req.params.id ? 'update' : 'create', 'WorkflowRule', r._id); res.status(req.params.id ? 200 : 201).json(r);
});
exports.deleteRule = asyncHandler(async (req, res) => { await WorkflowRule.deleteOne({ _id: req.params.id }); audit(req, 'delete', 'WorkflowRule', req.params.id); res.json({ message: 'Deleted' }); });
exports._chainFor = chainFor;
