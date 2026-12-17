const mongoose = require('mongoose');
const tenantPlugin = require('../plugins/tenantPlugin');
const { Schema } = mongoose;
const ref = (m) => ({ type: Schema.Types.ObjectId, ref: m });
const schema = new Schema({
  name: { type: String, required: true },
  code: String,
  daysPerYear: { type: Number, default: 0 },
  paid: { type: Boolean, default: true },
}, { timestamps: true });
schema.plugin(tenantPlugin);
schema.index({ tenantId: 1, name: 1 }, { unique: true });
module.exports = mongoose.model('LeaveType', schema);
