const mongoose = require('mongoose');
const tenantPlugin = require('../plugins/tenantPlugin');
const { Schema } = mongoose;
const ref = (m) => ({ type: Schema.Types.ObjectId, ref: m });
const schema = new Schema({
  user: ref('User'),
  userName: String,
  action: String, entity: String, entityId: String,
  meta: Schema.Types.Mixed,
  ip: String,
}, { timestamps: true });
schema.plugin(tenantPlugin);
schema.index({ createdAt: -1 });
module.exports = mongoose.model('AuditLog', schema);
