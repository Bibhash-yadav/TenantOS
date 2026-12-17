const mongoose = require('mongoose');
const tenantPlugin = require('../plugins/tenantPlugin');
const { Schema } = mongoose;
const ref = (m) => ({ type: Schema.Types.ObjectId, ref: m });
const schema = new Schema({
  user: { ...ref('User'), required: true },
  date: { type: String, required: true },            // YYYY-MM-DD
  checkIn: Date,
  checkOut: Date,
  workMinutes: { type: Number, default: 0 },
  status: { type: String, enum: ['present', 'late', 'half_day', 'absent', 'on_leave'], default: 'present' },
  mode: { type: String, enum: ['office', 'wfh', 'qr', 'gps', 'biometric'], default: 'office' },
  inLoc: { lat: Number, lng: Number, accuracy: Number, distanceM: Number },
  outLoc: { lat: Number, lng: Number, accuracy: Number, distanceM: Number },
  lateMinutes: { type: Number, default: 0 },
  breaks: [{ start: Date, end: Date }],
  breakMinutes: { type: Number, default: 0 },
  overtimeMinutes: { type: Number, default: 0 },
  correction: {
    requested: { type: Boolean, default: false },
    reason: String, proposedIn: Date, proposedOut: Date,
    status: { type: String, enum: ['pending', 'approved', 'rejected'] },
    resolvedBy: ref('User'),
  },
}, { timestamps: true });
schema.plugin(tenantPlugin);
schema.index({ tenantId: 1, user: 1, date: 1 }, { unique: true });
module.exports = mongoose.model('Attendance', schema);
