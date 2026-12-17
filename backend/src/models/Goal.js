const mongoose = require('mongoose');
const tenantPlugin = require('../plugins/tenantPlugin');
const { Schema } = mongoose;
const ref = (m) => ({ type: Schema.Types.ObjectId, ref: m });
const schema = new Schema({
  user: { ...ref('User'), required: true },
  title: { type: String, required: true },
  description: String,
  progress: { type: Number, default: 0, min: 0, max: 100 },
  dueDate: Date,
  status: { type: String, enum: ['not_started', 'in_progress', 'completed'], default: 'not_started' },
  setBy: ref('User'),
}, { timestamps: true });
schema.plugin(tenantPlugin);

module.exports = mongoose.model('Goal', schema);
