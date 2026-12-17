const mongoose = require('mongoose');
const tenantPlugin = require('../plugins/tenantPlugin');
const { Schema } = mongoose;
const ref = (m) => ({ type: Schema.Types.ObjectId, ref: m });
const schema = new Schema({
  from: { ...ref('User'), required: true },
  to: { ...ref('User'), required: true },
  kind: { type: String, enum: ['kudos', 'employee_of_month', 'badge'], default: 'kudos' },
  badge: String,
  points: { type: Number, default: 10, min: 0, max: 500 },
  message: { type: String, maxlength: 500 },
  month: String,
}, { timestamps: true });
schema.plugin(tenantPlugin);
schema.index({ tenantId: 1, to: 1, createdAt: -1 });
module.exports = mongoose.model('Recognition', schema);
