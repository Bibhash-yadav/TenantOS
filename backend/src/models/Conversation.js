const mongoose = require('mongoose');
const tenantPlugin = require('../plugins/tenantPlugin');
const { Schema } = mongoose;
const ref = (m) => ({ type: Schema.Types.ObjectId, ref: m });
const schema = new Schema({
  type: { type: String, enum: ['direct', 'group', 'channel'], required: true },
  name: String,
  members: [{ ...ref('User'), index: true }],
  department: ref('Department'),
  team: ref('Team'),
  key: String,                                   // stable key for direct / team / department chats
  createdBy: ref('User'),
  lastMessage: { text: String, at: Date, by: ref('User') },
}, { timestamps: true });
schema.plugin(tenantPlugin);
schema.index({ tenantId: 1, key: 1 }, { unique: true, sparse: true });
module.exports = mongoose.model('Conversation', schema);
