const mongoose = require('mongoose');
const tenantPlugin = require('../plugins/tenantPlugin');
const { ROLE_PERMISSIONS } = require('../constants/permissions');
const { Schema } = mongoose;

const schema = new Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, lowercase: true, trim: true },   // unique per company (see index below), so one person can work in several companies
  password: { type: String, required: true, select: false },
  role: { type: String, enum: ['super_admin', ...Object.keys(ROLE_PERMISSIONS)], default: 'employee' },
  extraPermissions: [String],
  status: { type: String, enum: ['active', 'inactive', 'resigned'], default: 'active' },
  employeeId: String,
  phone: String,
  gender: { type: String, enum: ['male', 'female', 'other', ''], default: '' },
  dob: Date,
  address: String,
  emergencyContact: { name: String, phone: String, relation: String },
  joiningDate: Date,
  department: { type: Schema.Types.ObjectId, ref: 'Department' },
  designation: { type: Schema.Types.ObjectId, ref: 'Designation' },
  team: { type: Schema.Types.ObjectId, ref: 'Team' },            // primary team (mirror of teams[0])
  teams: [{ type: Schema.Types.ObjectId, ref: 'Team' }],        // an employee may belong to several teams
  reportingManager: { type: Schema.Types.ObjectId, ref: 'User' },
  mustChangePassword: { type: Boolean, default: false },
  failedLogins: { type: Number, default: 0 },
  lockUntil: Date,
  tokenVersion: { type: Number, default: 0 },
  lastLoginAt: Date,
  passwordChangedAt: Date,
  branch: { type: Schema.Types.ObjectId, ref: 'Branch' },
  language: { type: String, enum: ['en', 'hi', 'kn'], default: 'en' },
  avatarColor: String,
  lastSeenAt: Date,
  notificationPrefs: { email: { type: Boolean, default: true }, push: { type: Boolean, default: true }, inApp: { type: Boolean, default: true }, reminders: { type: Boolean, default: true } },
  pushSubscriptions: { type: [Schema.Types.Mixed], select: false, default: [] },
}, { timestamps: true });

schema.plugin(tenantPlugin);
schema.index({ tenantId: 1, email: 1 }, { unique: true });   // same email may exist once in EACH company
schema.index({ email: 1 });
schema.index({ tenantId: 1, employeeId: 1 }, { unique: true, sparse: true });

schema.methods.permissions = function () {
  const base = ROLE_PERMISSIONS[this.role] || [];
  return [...new Set([...base, ...(this.extraPermissions || [])])];
};
schema.methods.can = function (perm) { return this.permissions().includes(perm); };
schema.methods.toSafe = function () {
  const o = this.toObject();
  delete o.password; delete o.failedLogins; delete o.lockUntil; delete o.tokenVersion;
  o.permissions = this.permissions();
  return o;
};
module.exports = mongoose.model('User', schema);
