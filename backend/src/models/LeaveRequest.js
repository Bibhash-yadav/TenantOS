const mongoose = require('mongoose');
const tenantPlugin = require('../plugins/tenantPlugin');
const { Schema } = mongoose;
const ref = (m) => ({ type: Schema.Types.ObjectId, ref: m });
const schema = new Schema({
  user: { ...ref('User'), required: true },
  leaveType: { ...ref('LeaveType'), required: true },
  from: { type: String, required: true },
  to: { type: String, required: true },
  days: { type: Number, required: true },
  reason: String,
  status: { type: String, enum: ['pending', 'approved', 'rejected', 'cancelled'], default: 'pending' },
  approver: ref('User'),
  remarks: String,
}, { timestamps: true });
schema.plugin(tenantPlugin);

module.exports = mongoose.model('LeaveRequest', schema);
