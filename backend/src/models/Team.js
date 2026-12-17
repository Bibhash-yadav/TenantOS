const mongoose = require('mongoose');
const tenantPlugin = require('../plugins/tenantPlugin');
const { Schema } = mongoose;
const ref = (m) => ({ type: Schema.Types.ObjectId, ref: m });

const schema = new Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  department: ref('Department'),
  leader: ref('User'),                                       // must be an active team_leader of the same company
  description: { type: String, maxlength: 1000 },
  createdBy: ref('User'),
  // Membership = users whose `team` field points here. Every change is recorded below.
  history: [{
    action: { type: String, enum: ['created', 'updated', 'member_added', 'member_removed', 'leader_assigned', 'leader_changed', 'leader_removed'] },
    by: ref('User'), byName: String, user: ref('User'), userName: String, note: String, at: { type: Date, default: Date.now },
  }],
}, { timestamps: true });

schema.plugin(tenantPlugin);
schema.index({ tenantId: 1, name: 1 }, { unique: true });
schema.index({ tenantId: 1, leader: 1 });
module.exports = mongoose.model('Team', schema);
