const mongoose = require('mongoose');
const tenantPlugin = require('../plugins/tenantPlugin');
const { Schema } = mongoose;
const ref = (m) => ({ type: Schema.Types.ObjectId, ref: m });
const schema = new Schema({
  name: { type: String, required: true, trim: true },
  level: { type: String, default: 'Employee Level' },
  rank: { type: Number, default: 100 },
  description: String,
}, { timestamps: true });
schema.plugin(tenantPlugin);
schema.index({ tenantId: 1, name: 1 }, { unique: true });
module.exports = mongoose.model('Designation', schema);
