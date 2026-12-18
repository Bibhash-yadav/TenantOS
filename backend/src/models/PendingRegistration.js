const mongoose = require('mongoose');
// Holds a company registration until the admin proves they own the email address (2-step verification).
// Deliberately NOT tenant-scoped; the document is deleted on success and auto-expires via the TTL index.
const schema = new mongoose.Schema({
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  companyName: String,
  adminName: String,
  phone: String,
  passwordHash: String,
  otpHash: String,
  otpExpiresAt: Date,
  attempts: { type: Number, default: 0 },
  resends: { type: Number, default: 0 },
  lastSentAt: Date,
  expiresAt: { type: Date, index: { expires: 0 } },   // whole record is purged after this time
}, { timestamps: true });
module.exports = mongoose.model('PendingRegistration', schema);
