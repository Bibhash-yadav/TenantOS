const mongoose = require('mongoose');
const tenantPlugin = require('../plugins/tenantPlugin');
const { Schema } = mongoose;
const ref = (m) => ({ type: Schema.Types.ObjectId, ref: m });
const schema = new Schema({
  user: { ...ref('User'), required: true },
  leaveType: { ...ref('LeaveType'), required: true },
  year: { type: Number, required: true },
  allocated: { type: Number, default: 0 },
  used: { type: Number, default: 0 },
}, { timestamps: true });
schema.plugin(tenantPlugin);
schema.index({ tenantId: 1, user: 1, leaveType: 1, year: 1 }, { unique: true });
module.exports = mongoose.model('LeaveBalance', schema);
