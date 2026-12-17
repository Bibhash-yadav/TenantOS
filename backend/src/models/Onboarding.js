const mongoose = require('mongoose');
const tenantPlugin = require('../plugins/tenantPlugin');
const { Schema } = mongoose;
const ref = (m) => ({ type: Schema.Types.ObjectId, ref: m });
const schema = new Schema({
  user: { ...ref('User'), required: true },
  joiningInstructions: String,
  form: { submitted: { type: Boolean, default: false }, submittedAt: Date, fullName: String, fatherName: String, bloodGroup: String, bank: { name: String, accountNo: String, ifsc: String }, pan: String, aadhaarLast4: String, address: String, emergencyContact: { name: String, phone: String } },
  docs: [{ title: String, document: { type: mongoose.Schema.Types.ObjectId, ref: 'Document' }, verified: { type: Boolean, default: false }, verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, note: String }],
  items: [{ title: String, done: { type: Boolean, default: false }, doneAt: Date }],
  status: { type: String, enum: ['in_progress', 'completed'], default: 'in_progress' },
}, { timestamps: true });
schema.plugin(tenantPlugin);
schema.index({ tenantId: 1, user: 1 }, { unique: true });
module.exports = mongoose.model('Onboarding', schema);
