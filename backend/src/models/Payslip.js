const mongoose = require('mongoose');
const tenantPlugin = require('../plugins/tenantPlugin');
const { Schema } = mongoose;
const ref = (m) => ({ type: Schema.Types.ObjectId, ref: m });
const schema = new Schema({
  user: { ...ref('User'), required: true },
  month: { type: String, required: true },           // YYYY-MM
  basic: Number, allowances: Number, deductions: Number,
  workingDays: Number, presentDays: Number, paidLeaveDays: Number, lopDays: Number, lopAmount: Number,
  bonus: { type: Number, default: 0 }, incentive: { type: Number, default: 0 }, overtimeMinutes: { type: Number, default: 0 }, overtimePay: { type: Number, default: 0 }, extraDeductions: { type: Number, default: 0 },
  items: [{ label: String, kind: { type: String, enum: ['earning', 'deduction'] }, amount: Number }],
  gross: Number, net: Number,
  status: { type: String, enum: ['draft', 'paid'], default: 'draft' },
  paidOn: Date, paymentRef: String,
}, { timestamps: true });
schema.plugin(tenantPlugin);
schema.index({ tenantId: 1, user: 1, month: 1 }, { unique: true });
module.exports = mongoose.model('Payslip', schema);
