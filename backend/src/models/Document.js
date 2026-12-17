const mongoose = require('mongoose');
const tenantPlugin = require('../plugins/tenantPlugin');
const { Schema } = mongoose;
const ref = (m) => ({ type: Schema.Types.ObjectId, ref: m });
const schema = new Schema({
  owner: ref('User'),
  title: { type: String, required: true },
  category: { type: String, enum: ['resume', 'offer_letter', 'appointment_letter', 'joining', 'certificate', 'policy', 'tax', 'id_proof', 'payslip', 'other'], default: 'other' },
  visibility: { type: String, enum: ['private', 'company'], default: 'private' },
  file: { path: String, originalName: String, mime: String, size: Number },
  uploadedBy: ref('User'),
}, { timestamps: true });
schema.plugin(tenantPlugin);

module.exports = mongoose.model('Document', schema);
