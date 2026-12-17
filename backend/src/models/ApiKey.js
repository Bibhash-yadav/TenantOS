const mongoose = require('mongoose');
const tenantPlugin = require('../plugins/tenantPlugin');
const { Schema } = mongoose;
const ref = (m) => ({ type: Schema.Types.ObjectId, ref: m });
const schema = new Schema({
  name: { type: String, required: true },
  prefix: String,
  hash: { type: String, required: true, select: false },
  scopes: [{ type: String, enum: ['attendance:write', 'employees:read'] }],
  lastUsedAt: Date, revoked: { type: Boolean, default: false }, createdBy: ref('User'),
}, { timestamps: true });
schema.plugin(tenantPlugin);
schema.index({ prefix: 1 });
module.exports = mongoose.model('ApiKey', schema);
