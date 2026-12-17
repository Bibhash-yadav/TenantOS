const mongoose = require('mongoose');
const tenantPlugin = require('../plugins/tenantPlugin');
const { Schema } = mongoose;
const ref = (m) => ({ type: Schema.Types.ObjectId, ref: m });
const schema = new Schema({
  user: { ...ref('User'), required: true, index: true },
  type: { type: String, default: 'info' },
  title: String, message: String, link: String,
  read: { type: Boolean, default: false },
}, { timestamps: true });
schema.plugin(tenantPlugin);

module.exports = mongoose.model('Notification', schema);
