const mongoose = require('mongoose');
const tenantPlugin = require('../plugins/tenantPlugin');
const { Schema } = mongoose;
const ref = (m) => ({ type: Schema.Types.ObjectId, ref: m });
const schema = new Schema({
  user: { ...ref('User'), required: true },
  basic: { type: Number, required: true, min: 0 },
  allowances: [{ name: String, amount: { type: Number, min: 0 } }],
  deductions: [{ name: String, amount: { type: Number, min: 0 } }],
  effectiveFrom: Date,
}, { timestamps: true });
schema.plugin(tenantPlugin);
schema.index({ tenantId: 1, user: 1 }, { unique: true });
module.exports = mongoose.model('SalaryStructure', schema);
