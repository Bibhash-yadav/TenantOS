const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { Asset, User } = require('../models');
const { notify } = require('../utils/notify');
const audit = require('../utils/audit');
const { P } = require('../constants/permissions');

const WRITE = ['tag', 'name', 'category', 'serial', 'vendor', 'purchaseDate', 'cost', 'branch'];
const pick = (o, keys) => keys.reduce((a, k) => { if (o[k] !== undefined && o[k] !== '') a[k] = o[k]; return a; }, {});
const POP = [{ path: 'assignedTo', select: 'name employeeId' }, { path: 'branch', select: 'name' }];

exports.list = asyncHandler(async (req, res) => {
  const f = {};
  ['status', 'category', 'branch'].forEach((k) => { if (req.query[k]) f[k] = String(req.query[k]); });
  if (req.query.assignedTo) f.assignedTo = String(req.query.assignedTo);
  if (req.query.search) f.$or = ['tag', 'name', 'serial'].map((k) => ({ [k]: new RegExp(String(req.query.search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') }));
  res.json(await Asset.find(f).populate(POP).sort('tag').limit(1000));
});
exports.mine = asyncHandler(async (req, res) => res.json(await Asset.find({ assignedTo: req.user._id }).select('-history').populate('branch', 'name')));
exports.get = asyncHandler(async (req, res) => {
  const a = await Asset.findById(req.params.id).populate(POP).populate('history.user history.by', 'name');
  if (!a) throw new ApiError(404, 'Asset not found');
  res.json(a);
});
exports.create = asyncHandler(async (req, res) => {
  const body = pick(req.body, WRITE);
  if (!body.tag || !body.name) throw new ApiError(400, 'Tag and name are required');
  if (await Asset.findOne({ tag: body.tag })) throw new ApiError(409, 'An asset with this tag already exists');
  const a = await Asset.create({ ...body, history: [{ action: 'created', by: req.user._id }] });
  audit(req, 'create', 'Asset', a._id); res.status(201).json(a);
});
exports.update = asyncHandler(async (req, res) => {
  const a = await Asset.findById(req.params.id); if (!a) throw new ApiError(404, 'Asset not found');
  const body = pick(req.body, WRITE.filter((k) => k !== 'tag'));
  if (req.body.tag && req.body.tag !== a.tag) { if (await Asset.findOne({ tag: req.body.tag })) throw new ApiError(409, 'Tag already in use'); a.tag = req.body.tag; }
  a.set(body); await a.save(); audit(req, 'update', 'Asset', a._id, Object.keys(body)); res.json(a);
});
exports.assign = asyncHandler(async (req, res) => {
  const u = await User.findOne({ _id: req.body.user, status: 'active' });
  if (!u) throw new ApiError(404, 'Employee not found');
  // atomic claim prevents double assignment
  const a = await Asset.findOneAndUpdate({ _id: req.params.id, status: 'available' }, { $set: { status: 'assigned', assignedTo: u._id }, $push: { history: { action: 'assigned', user: u._id, by: req.user._id, note: req.body.note } } }, { new: true });
  if (!a) throw new ApiError(409, 'Asset is not available for assignment');
  notify(u._id, { title: 'Asset assigned', message: `${a.name} (${a.tag}) has been assigned to you`, type: 'asset', link: '/assets' });
  audit(req, 'assign', 'Asset', a._id, { to: u._id }); res.json(a);
});
exports.giveBack = asyncHandler(async (req, res) => {
  const cur = await Asset.findById(req.params.id); if (!cur) throw new ApiError(404, 'Asset not found');
  if (cur.status !== 'assigned') throw new ApiError(409, 'Asset is not assigned');
  const a = await Asset.findOneAndUpdate({ _id: cur._id, status: 'assigned' }, { $set: { status: req.body.damaged ? 'maintenance' : 'available' }, $unset: { assignedTo: 1 }, $push: { history: { action: 'returned', user: cur.assignedTo, by: req.user._id, note: req.body.note } } }, { new: true });
  audit(req, 'return', 'Asset', cur._id); res.json(a);
});
exports.addMaintenance = asyncHandler(async (req, res) => {
  const a = await Asset.findById(req.params.id); if (!a) throw new ApiError(404, 'Asset not found');
  if (!req.body.description) throw new ApiError(400, 'Description required');
  a.maintenance.push({ date: req.body.date || new Date(), description: req.body.description, cost: Math.max(0, +req.body.cost || 0), by: req.user._id });
  a.history.push({ action: 'maintenance', by: req.user._id, note: req.body.description });
  if (a.status === 'available') a.status = 'maintenance';
  await a.save(); res.json(a);
});
exports.setStatus = asyncHandler(async (req, res) => {
  const a = await Asset.findById(req.params.id); if (!a) throw new ApiError(404, 'Asset not found');
  const s = req.body.status;
  if (!['available', 'maintenance', 'retired'].includes(s)) throw new ApiError(400, 'Invalid status');
  if (a.status === 'assigned') throw new ApiError(409, 'Return the asset before changing its status');
  a.status = s; if (s === 'retired') a.history.push({ action: 'retired', by: req.user._id, note: req.body.note }); await a.save(); res.json(a);
});
exports.report = asyncHandler(async (req, res) => {
  const all = await Asset.find().populate('assignedTo', 'name');
  const count = (k) => all.reduce((o, a) => { o[a[k]] = (o[a[k]] || 0) + 1; return o; }, {});
  res.json({ total: all.length, totalCost: all.reduce((s, a) => s + (a.cost || 0), 0), maintenanceCost: all.reduce((s, a) => s + a.maintenance.reduce((x, m) => x + (m.cost || 0), 0), 0), byStatus: count('status'), byCategory: count('category'),
    holders: all.filter((a) => a.assignedTo).map((a) => ({ tag: a.tag, name: a.name, holder: a.assignedTo.name })) });
});
// helper for exit clearance
exports.outstandingFor = (userId) => Asset.find({ assignedTo: userId, status: 'assigned' }).select('tag name');
