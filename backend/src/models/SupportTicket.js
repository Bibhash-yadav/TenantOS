const mongoose = require('mongoose');
const tenantPlugin = require('../plugins/tenantPlugin');
const { Schema } = mongoose;
const ref = (m) => ({ type: Schema.Types.ObjectId, ref: m });
const schema = new Schema({
  subject: { type: String, required: true },
  description: String,
  priority: { type: String, enum: ['low', 'medium', 'high'], default: 'medium' },
  status: { type: String, enum: ['open', 'in_progress', 'resolved', 'closed'], default: 'open' },
  createdBy: ref('User'),
  replies: [{ user: ref('User'), userName: String, text: String, at: { type: Date, default: Date.now } }],
}, { timestamps: true });
schema.plugin(tenantPlugin);

module.exports = mongoose.model('SupportTicket', schema);
