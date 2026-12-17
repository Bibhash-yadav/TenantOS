const mongoose = require('mongoose');
const tenantPlugin = require('../plugins/tenantPlugin');
const { Schema } = mongoose;
const ref = (m) => ({ type: Schema.Types.ObjectId, ref: m });
const schema = new Schema({
  user: { ...ref('User'), required: true },
  reason: String,
  noticePeriodDays: { type: Number, default: 30 },
  lastWorkingDay: Date,
  status: { type: String, enum: ['pending', 'approved', 'rejected', 'completed'], default: 'pending' },
  checklist: [{ item: String, done: { type: Boolean, default: false } }],
  clearance: { type: String, enum: ['pending', 'cleared'], default: 'pending' },
  decidedBy: ref('User'),
  interview: { answers: [{ q: String, a: String }], submittedAt: Date },
  clearances: [{ dept: String, cleared: { type: Boolean, default: false }, by: ref('User'), at: Date, note: String }],
}, { timestamps: true });
schema.plugin(tenantPlugin);

module.exports = mongoose.model('ExitRequest', schema);
