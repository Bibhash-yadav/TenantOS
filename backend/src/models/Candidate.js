const mongoose = require('mongoose');
const tenantPlugin = require('../plugins/tenantPlugin');
const { Schema } = mongoose;
const ref = (m) => ({ type: Schema.Types.ObjectId, ref: m });
const schema = new Schema({
  job: { ...ref('JobOpening'), required: true },
  name: { type: String, required: true },
  email: String,
  phone: String,
  experienceYears: Number,
  resumeDocument: ref('Document'),
  offer: { salary: Number, joiningDate: Date, designation: String, issuedAt: Date, status: { type: String, enum: ['', 'issued', 'accepted', 'declined'], default: '' } },
  notes: String,
  status: { type: String, enum: ['applied', 'screening', 'interview', 'offered', 'hired', 'rejected'], default: 'applied' },
  interviews: [{ date: Date, mode: { type: String, default: 'online' }, interviewer: ref('User'), feedback: String, result: { type: String, enum: ['scheduled', 'passed', 'failed'], default: 'scheduled' } }],
}, { timestamps: true });
schema.plugin(tenantPlugin);

module.exports = mongoose.model('Candidate', schema);
