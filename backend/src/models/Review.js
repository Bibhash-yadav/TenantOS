const mongoose = require('mongoose');
const tenantPlugin = require('../plugins/tenantPlugin');
const { Schema } = mongoose;
const ref = (m) => ({ type: Schema.Types.ObjectId, ref: m });
const schema = new Schema({
  user: { ...ref('User'), required: true },
  reviewer: ref('User'),
  period: { type: String, required: true },          // e.g. 2026-Q4
  rating: { type: Number, min: 1, max: 5, required: true },
  strengths: String, improvements: String, comments: String,
}, { timestamps: true });
schema.plugin(tenantPlugin);

module.exports = mongoose.model('Review', schema);
