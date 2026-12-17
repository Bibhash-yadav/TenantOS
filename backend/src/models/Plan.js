const mongoose = require('mongoose');
const MODULES = ['employees', 'departments', 'attendance', 'leave', 'recruitment', 'payroll', 'performance', 'projects', 'tasks', 'documents', 'exit', 'reports'];
const schema = new mongoose.Schema({
  name: { type: String, required: true, unique: true },
  price: { type: Number, default: 0 },
  durationDays: { type: Number, default: 30 },
  maxEmployees: { type: Number, default: 10 },
  modules: [{ type: String, enum: MODULES }],
  active: { type: Boolean, default: true },
}, { timestamps: true });
module.exports = mongoose.model('Plan', schema);
module.exports.MODULES = MODULES;
