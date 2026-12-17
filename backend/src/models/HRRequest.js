const mongoose = require('mongoose');
const tenantPlugin = require('../plugins/tenantPlugin');
const { Schema } = mongoose;
const ref = (m) => ({ type: Schema.Types.ObjectId, ref: m });
const schema = new Schema({
  user: { ...ref('User'), required: true },
  type: { type: String, default: 'general' },
  subject: { type: String, required: true },
  description: String,
  status: { type: String, enum: ['open', 'in_progress', 'resolved', 'closed'], default: 'open' },
  response: String,
  handledBy: ref('User'),
  ticketNo: String,
  category: { type: String, enum: ['payroll', 'attendance', 'leave', 'it', 'policy', 'profile_correction', 'general'], default: 'general' },
  priority: { type: String, enum: ['low', 'medium', 'high', 'urgent'], default: 'medium' },
  assignee: ref('User'),
  comments: [{ user: ref('User'), name: String, text: String, at: { type: Date, default: Date.now } }],
  attachments: [{ path: String, originalName: String, mime: String, size: Number }],
  appliedAt: Date,
  changes: Schema.Types.Mixed,                    // profile_correction: { field: newValue }
  resolvedAt: Date,
}, { timestamps: true });
schema.plugin(tenantPlugin);

module.exports = mongoose.model('HRRequest', schema);
