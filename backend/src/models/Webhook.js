const mongoose = require('mongoose');
const tenantPlugin = require('../plugins/tenantPlugin');
const { Schema } = mongoose;
const ref = (m) => ({ type: Schema.Types.ObjectId, ref: m });
const schema = new Schema({
  name: String,
  url: { type: String, required: true },
  kind: { type: String, enum: ['generic', 'slack', 'teams'], default: 'generic' },
  events: [String],
  secret: { type: String, select: false },
  active: { type: Boolean, default: true },
  lastStatus: String, lastAt: Date, createdBy: ref('User'),
}, { timestamps: true });
schema.plugin(tenantPlugin);

module.exports = mongoose.model('Webhook', schema);
