const mongoose = require('mongoose');
const tenantPlugin = require('../plugins/tenantPlugin');
const { Schema } = mongoose;
const ref = (m) => ({ type: Schema.Types.ObjectId, ref: m });
const schema = new Schema({
  title: { type: String, required: true },
  description: String,
  category: String, skill: String,
  durationMin: { type: Number, default: 30 },
  lessons: [{ title: String, content: String, url: String }],
  quiz: [{ q: String, options: [String], answer: Number }],
  passMark: { type: Number, default: 60 },
  mandatory: { type: Boolean, default: false },
  active: { type: Boolean, default: true },
  createdBy: ref('User'),
}, { timestamps: true });
schema.plugin(tenantPlugin);

module.exports = mongoose.model('Course', schema);
