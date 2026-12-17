const mongoose = require('mongoose');
const tenantPlugin = require('../plugins/tenantPlugin');
const { Schema } = mongoose;
const ref = (m) => ({ type: Schema.Types.ObjectId, ref: m });
const schema = new Schema({
  title: { type: String, required: true },
  department: ref('Department'),
  designation: ref('Designation'),
  description: String,
  location: String,
  employmentType: { type: String, enum: ['full_time', 'part_time', 'contract', 'internship'], default: 'full_time' },
  openings: { type: Number, default: 1 },
  status: { type: String, enum: ['open', 'closed', 'on_hold'], default: 'open' },
  postedBy: ref('User'),
}, { timestamps: true });
schema.plugin(tenantPlugin);

module.exports = mongoose.model('JobOpening', schema);
