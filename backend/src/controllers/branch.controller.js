const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { Branch, User } = require('../models');
const audit = require('../utils/audit');
const { validLoc } = require('../utils/geo');
const F = ['name', 'code', 'address', 'city', 'state', 'country', 'isHQ', 'manager', 'active'];
const pick = (o, k) => k.reduce((a, x) => { if (o[x] !== undefined) a[x] = o[x]; return a; }, {});
const geo = (b) => (b.geo && validLoc(b.geo) ? { lat: +b.geo.lat, lng: +b.geo.lng, radiusM: Math.min(5000, Math.max(20, +b.geo.radiusM || 200)) } : undefined);

exports.list = asyncHandler(async (_req, res) => {
  const [rows, counts] = await Promise.all([Branch.find().populate('manager', 'name').sort('name'), User.aggregate([{ $match: { branch: { $ne: null }, status: 'active' } }, { $group: { _id: '$branch', n: { $sum: 1 } } }])]);
  const cm = Object.fromEntries(counts.map((c) => [String(c._id), c.n]));
  res.json(rows.map((b) => ({ ...b.toObject(), employees: cm[String(b._id)] || 0 })));
});
exports.save = asyncHandler(async (req, res) => {
  const body = pick(req.body, F); const g = geo(req.body); if (g) body.geo = g;
  if (!req.params.id && !body.name) throw new ApiError(400, 'Name is required');
  let b;
  if (req.params.id) { b = await Branch.findById(req.params.id); if (!b) throw new ApiError(404, 'Branch not found'); b.set(body); }
  else b = new Branch(body);
  if (b.isHQ) await Branch.updateMany({ _id: { $ne: b._id } }, { isHQ: false });
  try { await b.save(); } catch (e) { if (e.code === 11000) throw new ApiError(409, 'A branch with this name exists'); throw e; }
  audit(req, req.params.id ? 'update' : 'create', 'Branch', b._id); res.status(req.params.id ? 200 : 201).json(b);
});
exports.remove = asyncHandler(async (req, res) => {
  if (await User.countDocuments({ branch: req.params.id })) throw new ApiError(400, 'Branch has employees; move them first');
  await Branch.deleteOne({ _id: req.params.id }); audit(req, 'delete', 'Branch', req.params.id); res.json({ message: 'Branch deleted' });
});
exports.assign = asyncHandler(async (req, res) => {
  const b = await Branch.findById(req.params.id); if (!b) throw new ApiError(404, 'Branch not found');
  const ids = (Array.isArray(req.body.userIds) ? req.body.userIds : []).map(String);
  const r = await User.updateMany({ _id: { $in: ids }, role: { $ne: 'super_admin' } }, { branch: b._id });   // tenant-scoped by plugin
  audit(req, 'assign_branch', 'Branch', b._id, { count: r.modifiedCount }); res.json({ assigned: r.modifiedCount });
});
