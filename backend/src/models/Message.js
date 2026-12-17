const mongoose = require('mongoose');
const tenantPlugin = require('../plugins/tenantPlugin');
const { Schema } = mongoose;
const ref = (m) => ({ type: Schema.Types.ObjectId, ref: m });
const schema = new Schema({
  conversation: { ...ref('Conversation'), required: true, index: true },
  sender: { ...ref('User'), required: true },
  text: { type: String, maxlength: 4000 },
  attachments: [{ path: String, originalName: String, mime: String, size: Number }],
  readBy: [ref('User')],
}, { timestamps: true });
schema.plugin(tenantPlugin);

module.exports = mongoose.model('Message', schema);
