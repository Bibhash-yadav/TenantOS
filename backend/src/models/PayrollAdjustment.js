const mongoose = require('mongoose');
const tenantPlugin = require('../plugins/tenantPlugin');
const { Schema } = mongoose;
const ref = (m) => ({ type: Schema.Types.ObjectId, ref: m });
const schema = new Schema({
  user: { ...ref('User'), required: true },
  month: { type: String, required: true },       // YYYY-MM
  type: { type: String, enum: ['bonus', 'incentive', 'deduction', 'overtime'], required: true },
  amount: { type: Number, required: true, min: 0 },
  note: String,
  createdBy: ref('User'),
}, { timestamps: true });
schema.plugin(tenantPlugin);
schema.index({ tenantId: 1, user: 1, month: 1 });
module.exports = mongoose.model('PayrollAdjustment', schema);
