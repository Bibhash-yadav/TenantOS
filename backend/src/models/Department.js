const mongoose = require('mongoose');
const tenantPlugin = require('../plugins/tenantPlugin');
const { Schema } = mongoose;
const ref = (m) => ({ type: Schema.Types.ObjectId, ref: m });
const schema = new Schema({
  name: { type: String, required: true, trim: true },
  description: String,
  head: ref('User'),
  manager: ref('User'),
}, { timestamps: true });
schema.plugin(tenantPlugin);
schema.index({ tenantId: 1, name: 1 }, { unique: true });
module.exports = mongoose.model('Department', schema);
