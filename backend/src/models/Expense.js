const mongoose = require('mongoose');
const tenantPlugin = require('../plugins/tenantPlugin');
const { Schema } = mongoose;
const ref = (m) => ({ type: Schema.Types.ObjectId, ref: m });
const schema = new Schema({
  user: { ...ref('User'), required: true },
  title: { type: String, required: true },
  category: { type: String, enum: ['travel', 'food', 'accommodation', 'supplies', 'software', 'training', 'other'], default: 'other' },
  amount: { type: Number, required: true, min: 0.01 },
  date: { type: Date, default: Date.now },
  project: ref('Project'),
  notes: String,
  receipts: [{ path: String, originalName: String, mime: String, size: Number }],
  status: { type: String, enum: ['pending', 'approved', 'rejected', 'reimbursed'], default: 'pending' },
  steps: [{ role: String, status: { type: String, enum: ['waiting', 'approved', 'rejected'], default: 'waiting' }, by: ref('User'), note: String, at: Date }],
  currentStep: { type: Number, default: 0 },
  reimbursedOn: Date, paymentRef: String, reimbursedBy: ref('User'),
}, { timestamps: true });
schema.plugin(tenantPlugin);
schema.index({ tenantId: 1, user: 1, status: 1 });
module.exports = mongoose.model('Expense', schema);
