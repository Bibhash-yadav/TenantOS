const mongoose = require('mongoose');
const tenantPlugin = require('../plugins/tenantPlugin');
const { Schema } = mongoose;
const ref = (m) => ({ type: Schema.Types.ObjectId, ref: m });
const schema = new Schema({
  name: { type: String, required: true },
  entity: { type: String, enum: ['expense', 'ticket'], required: true },
  active: { type: Boolean, default: true },
  minAmount: { type: Number, default: 0 },
  maxAmount: Number,
  category: String,
  priority: String,
  steps: [{ type: String, enum: ['reporting_manager', 'hr', 'company_admin'] }],   // expense approval chain
  assignRole: { type: String, enum: ['hr', 'company_admin', ''], default: '' },    // ticket auto-assign
  assignUser: ref('User'),
}, { timestamps: true });
schema.plugin(tenantPlugin);

module.exports = mongoose.model('WorkflowRule', schema);
