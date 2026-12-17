const mongoose = require('mongoose');
const tenantPlugin = require('../plugins/tenantPlugin');
const { Schema } = mongoose;
const ref = (m) => ({ type: Schema.Types.ObjectId, ref: m });
const schema = new Schema({
  user: { ...ref('User'), required: true },
  project: { ...ref('Project'), required: true },
  task: ref('Task'),
  date: { type: String, required: true },
  minutes: { type: Number, required: true, min: 1, max: 1440 },
  note: String,
  billable: { type: Boolean, default: true },
}, { timestamps: true });
schema.plugin(tenantPlugin);
schema.index({ tenantId: 1, project: 1, date: 1 });
module.exports = mongoose.model('TimeEntry', schema);
