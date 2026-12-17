const mongoose = require('mongoose');
const tenantPlugin = require('../plugins/tenantPlugin');
const { Schema } = mongoose;
const ref = (m) => ({ type: Schema.Types.ObjectId, ref: m });
const schema = new Schema({
  course: { ...ref('Course'), required: true },
  user: { ...ref('User'), required: true },
  assignedBy: ref('User'),
  dueDate: Date,
  completedLessons: [Number],
  progress: { type: Number, default: 0 },
  attempts: { type: Number, default: 0 },
  score: Number, passed: { type: Boolean, default: false },
  status: { type: String, enum: ['assigned', 'in_progress', 'completed'], default: 'assigned' },
  completedAt: Date, certificateNo: String,
}, { timestamps: true });
schema.plugin(tenantPlugin);
schema.index({ tenantId: 1, course: 1, user: 1 }, { unique: true });
module.exports = mongoose.model('Enrollment', schema);
