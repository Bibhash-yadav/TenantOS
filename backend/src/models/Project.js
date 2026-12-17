const mongoose = require('mongoose');
const tenantPlugin = require('../plugins/tenantPlugin');
const { Schema } = mongoose;
const ref = (m) => ({ type: Schema.Types.ObjectId, ref: m });
const schema = new Schema({
  name: { type: String, required: true },
  description: String,
  department: ref('Department'),
  team: ref('Team'),
  manager: ref('User'),
  members: [ref('User')],
  startDate: Date, endDate: Date,
  status: { type: String, enum: ['planning', 'active', 'on_hold', 'completed'], default: 'planning' },
  createdBy: ref('User'),
  branch: ref('Branch'),
  budget: { type: Number, default: 0 },
  costs: [{ title: String, amount: { type: Number, min: 0 }, date: { type: Date, default: Date.now }, by: ref('User') }],
  milestones: [{ title: String, dueDate: Date, done: { type: Boolean, default: false } }],
  hourlyRate: { type: Number, default: 0 },
  clientName: String,
  clientToken: { type: String, index: true, select: false },   // sha256 of the client-portal token
}, { timestamps: true });
schema.plugin(tenantPlugin);

module.exports = mongoose.model('Project', schema);
