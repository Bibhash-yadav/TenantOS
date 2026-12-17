const mongoose = require('mongoose');
const tenantPlugin = require('../plugins/tenantPlugin');
const { Schema } = mongoose;
const ref = (m) => ({ type: Schema.Types.ObjectId, ref: m });

const fileSchema = new Schema({ path: String, originalName: String, mime: String, size: Number, at: { type: Date, default: Date.now } });

const schema = new Schema({
  project: ref('Project'),                                   // optional: hierarchical tasks need no project
  title: { type: String, required: true, trim: true, maxlength: 200 },
  description: { type: String, maxlength: 5000 },
  assignee: { ...ref('User'), required: true },              // current holder
  assignedBy: ref('User'),                                   // who handed it to the current holder
  createdBy: ref('User'),                                    // original creator (never changes)
  participants: [{ ...ref('User'), index: true }],           // everyone who has ever held/handled it (tracking visibility)
  priority: { type: String, enum: ['low', 'medium', 'high', 'urgent'], default: 'medium' },
  status: { type: String, enum: ['todo', 'in_progress', 'review', 'done'], default: 'todo' },
  progress: { type: Number, default: 0, min: 0, max: 100 },
  dueDate: Date,
  startDate: Date,
  dependsOn: [ref('Task')],
  milestone: Schema.Types.ObjectId,                          // Project.milestones._id
  recurrence: { freq: { type: String, enum: ['', 'daily', 'weekly', 'monthly'], default: '' }, until: Date, nextRun: Date, parent: ref('Task') },
  estimateMinutes: Number,
  reminderSent: Date,
  attachments: [fileSchema],                                 // original attachments - preserved on every transfer
  submissions: [{ by: ref('User'), byName: String, note: String, files: [fileSchema], at: { type: Date, default: Date.now } }],
  submittedAt: Date, completedAt: Date, completedBy: ref('User'), reviewNote: String,
  history: [{
    action: { type: String, enum: ['created', 'assigned', 'transferred', 'status_changed', 'progress_updated', 'edited', 'submitted', 'completed', 'returned'] },
    by: ref('User'), byName: String, to: ref('User'), toName: String, note: String, meta: Schema.Types.Mixed,
    at: { type: Date, default: Date.now },
  }],
  comments: [{ user: ref('User'), text: String, at: { type: Date, default: Date.now } }],
}, { timestamps: true });

schema.plugin(tenantPlugin);
schema.index({ tenantId: 1, assignee: 1, status: 1 });
schema.index({ tenantId: 1, participants: 1 });
module.exports = mongoose.model('Task', schema);
