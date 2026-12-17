const asyncHandler = require('./asyncHandler');
const ApiError = require('./ApiError');
const audit = require('./audit');

const pick = (o, keys) => keys.reduce((a, k) => { if (o[k] !== undefined) a[k] = o[k]; return a; }, {});
const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Generic, whitelist-based CRUD controller for tenant-scoped models.
 * opts: fields (writable whitelist), searchFields, filterFields, populate, sort,
 *       baseFilter(req) -> extra filter, canAccess(req, doc) -> bool,
 *       beforeCreate/afterCreate/beforeUpdate/afterUpdate/beforeDelete hooks.
 */
module.exports = (Model, opts = {}) => {
  const { fields = [], searchFields = [], filterFields = [], populate = [], sort = '-createdAt', entity = Model.modelName } = opts;

  const list = asyncHandler(async (req, res) => {
    const page = Math.max(1, +req.query.page || 1);
    const limit = Math.min(500, Math.max(1, +req.query.limit || 20));
    const filter = opts.baseFilter ? await opts.baseFilter(req) : {};
    filterFields.forEach((f) => { if (req.query[f] !== undefined && req.query[f] !== '') filter[f] = String(req.query[f]); });
    if (req.query.search && searchFields.length) filter.$or = searchFields.map((f) => ({ [f]: new RegExp(esc(req.query.search), 'i') }));
    const [data, total] = await Promise.all([
      Model.find(filter).populate(populate).sort(req.query.sort || sort).skip((page - 1) * limit).limit(limit),
      Model.countDocuments(filter),
    ]);
    res.json({ data, total, page, pages: Math.ceil(total / limit) });
  });

  const get = asyncHandler(async (req, res) => {
    const doc = await Model.findById(req.params.id).populate(populate);
    if (!doc || (opts.canAccess && !(await opts.canAccess(req, doc)))) throw new ApiError(404, `${entity} not found`);
    res.json(doc);
  });

  const create = asyncHandler(async (req, res) => {
    const body = pick(req.body, fields);
    if (opts.beforeCreate) await opts.beforeCreate(req, body);
    const doc = await Model.create(body);
    if (opts.afterCreate) await opts.afterCreate(req, doc);
    audit(req, 'create', entity, doc._id);
    res.status(201).json(await Model.findById(doc._id).populate(populate));
  });

  const update = asyncHandler(async (req, res) => {
    const doc = await Model.findById(req.params.id);
    if (!doc || (opts.canAccess && !(await opts.canAccess(req, doc)))) throw new ApiError(404, `${entity} not found`);
    const body = pick(req.body, opts.updateFields || fields);
    if (opts.beforeUpdate) await opts.beforeUpdate(req, body, doc);
    doc.set(body);
    await doc.save();
    if (opts.afterUpdate) await opts.afterUpdate(req, doc);
    audit(req, 'update', entity, doc._id, Object.keys(body));
    res.json(await Model.findById(doc._id).populate(populate));
  });

  const remove = asyncHandler(async (req, res) => {
    const doc = await Model.findById(req.params.id);
    if (!doc || (opts.canAccess && !(await opts.canAccess(req, doc)))) throw new ApiError(404, `${entity} not found`);
    if (opts.beforeDelete) await opts.beforeDelete(req, doc);
    await doc.deleteOne();
    audit(req, 'delete', entity, doc._id);
    res.json({ message: `${entity} deleted` });
  });

  return { list, get, create, update, remove };
};

// Builds a router mounting a crud controller with read/write guards.
module.exports.router = (ctrl, { read, write, remove }) => {
  const router = require('express').Router();
  router.get('/', ...read, ctrl.list);
  router.get('/:id', ...read, ctrl.get);
  router.post('/', ...write, ctrl.create);
  router.put('/:id', ...write, ctrl.update);
  router.delete('/:id', ...(remove || write), ctrl.remove);
  return router;
};
