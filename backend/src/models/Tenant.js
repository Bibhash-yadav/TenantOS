const mongoose = require('mongoose');
const schema = new mongoose.Schema({
  tenantCode: { type: String, unique: true },          // TEN001, TEN002 ...
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, lowercase: true, trim: true },
  phone: String,
  address: String,
  website: String,
  industry: String,
  logo: String,                                          // small image data URL uploaded by the Company Admin (PNG/JPEG/WebP)
  status: { type: String, enum: ['active', 'suspended'], default: 'active' },
  plan: { type: mongoose.Schema.Types.ObjectId, ref: 'Plan' },
  suspendedReason: { type: String, enum: ['subscription_expired', 'manual'] },   // why status is 'suspended'
  suspendedAt: Date,
  planExpiresAt: Date,
  planStartedAt: Date,
  subscriptionStatus: { type: String, enum: ['active', 'pending_approval', 'rejected'], default: 'active' },
  knowledge: [{ title: String, content: String }],                   // company policies used by the AI HR assistant
  qrSecret: { type: String, select: false },
  settings: {
    workStart: { type: String, default: '09:30' },
    lateAfterMinutes: { type: Number, default: 15 },
    halfDayMinutes: { type: Number, default: 240 },
    workingDays: { type: [Number], default: [1, 2, 3, 4, 5] },
    currency: { type: String, default: 'INR' },
    allowTeamLeaderPasswordReset: { type: Boolean, default: false },   // company admin opt-in
    geofence: { enforce: { type: Boolean, default: false }, lat: Number, lng: Number, radiusM: { type: Number, default: 200 } },
    allowWfh: { type: Boolean, default: true },
    overtimeAfterMinutes: { type: Number, default: 540 },               // 9h
    overtimeMultiplier: { type: Number, default: 1.5 },
    workHoursPerDay: { type: Number, default: 8 },
  },
}, { timestamps: true });
module.exports = mongoose.model('Tenant', schema);
