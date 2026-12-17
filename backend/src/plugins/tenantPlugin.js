/**
 * Tenant isolation plugin.
 * - Adds `tenantId` to the schema.
 * - When a tenant context is active, auto-injects tenantId into every query,
 *   update, delete, aggregate and save, and refuses cross-tenant writes.
 * - Super-admin (platform) requests run without context and see everything.
 */
const mongoose = require('mongoose');
const { getTenantId } = require('../context');

const QUERY_OPS = [
  'find', 'findOne', 'findOneAndUpdate', 'findOneAndDelete', 'findOneAndReplace',
  'countDocuments', 'updateOne', 'updateMany', 'deleteOne', 'deleteMany', 'replaceOne', 'distinct',
];

module.exports = function tenantPlugin(schema) {
  schema.add({ tenantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', index: true } });

  QUERY_OPS.forEach((op) => {
    schema.pre(op, function (next) {
      const tid = getTenantId();
      if (tid) {
        this.where({ tenantId: new mongoose.Types.ObjectId(String(tid)) });
        const upd = typeof this.getUpdate === 'function' ? this.getUpdate() : null;
        if (upd && !Array.isArray(upd)) {
          delete upd.tenantId;
          if (upd.$set) delete upd.$set.tenantId;
          if (upd.$setOnInsert) delete upd.$setOnInsert.tenantId;
        }
      }
      next();
    });
  });

  schema.pre('aggregate', function (next) {
    const tid = getTenantId();
    if (tid) this.pipeline().unshift({ $match: { tenantId: new mongoose.Types.ObjectId(String(tid)) } });
    next();
  });

  schema.pre('validate', function (next) {
    const tid = getTenantId();
    if (tid) {
      if (this.isNew) this.tenantId = tid;
      else if (String(this.tenantId) !== String(tid)) return next(new Error('Cross-tenant write blocked'));
    }
    next();
  });

  schema.pre('insertMany', function (next, docs) {
    const tid = getTenantId();
    if (tid && Array.isArray(docs)) docs.forEach((d) => { d.tenantId = tid; });
    next();
  });
};
