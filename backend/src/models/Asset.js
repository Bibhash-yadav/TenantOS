const mongoose = require('mongoose');
const tenantPlugin = require('../plugins/tenantPlugin');
const { Schema } = mongoose;
const ref = (m) => ({ type: Schema.Types.ObjectId, ref: m });
const schema = new Schema({
  tag: { type: String, required: true },
  name: { type: String, required: true },
  category: { type: String, enum: ['laptop', 'phone', 'monitor', 'accessory', 'furniture', 'vehicle', 'other'], default: 'laptop' },
  serial: String, vendor: String, purchaseDate: Date, cost: { type: Number, default: 0 },
  branch: ref('Branch'),
  status: { type: String, enum: ['available', 'assigned', 'maintenance', 'retired'], default: 'available' },
  assignedTo: ref('User'),
  history: [{ action: { type: String, enum: ['created', 'assigned', 'returned', 'maintenance', 'retired'] }, user: ref('User'), by: ref('User'), note: String, at: { type: Date, default: Date.now } }],
  maintenance: [{ date: Date, description: String, cost: { type: Number, default: 0 }, by: ref('User') }],
}, { timestamps: true });
schema.plugin(tenantPlugin);
schema.index({ tenantId: 1, tag: 1 }, { unique: true });
module.exports = mongoose.model('Asset', schema);
