const mongoose = require('mongoose');
const tenantPlugin = require('../plugins/tenantPlugin');
const { Schema } = mongoose;
const ref = (m) => ({ type: Schema.Types.ObjectId, ref: m });

// One record per purchase: created as 'pending' by the company admin, settled ONLY by the Super Admin.
const schema = new Schema({
  plan: ref('Plan'),
  planName: String,
  amount: Number,                                            // always copied from the plan on the server, never from the client
  requestNo: String,
  invoiceNo: String,                                         // assigned on approval
  status: { type: String, enum: ['pending', 'paid', 'rejected', 'failed', 'cancelled'], default: 'pending' },
  method: { type: String, default: 'manual' },
  transactionId: String,
  notes: String,
  paymentProof: { path: String, originalName: String, mime: String, size: Number },
  paymentRef: String,
  requestedBy: ref('User'),
  reviewedBy: ref('User'), reviewedAt: Date, reviewNote: String, rejectionReason: String,
  periodStart: Date, periodEnd: Date,
}, { timestamps: true });

schema.plugin(tenantPlugin);
// Duplicate protection (equality-only partial filters, so it works on every MongoDB version):
// a transaction id can back only one pending and only one paid purchase; a company can have only one pending request.
schema.index({ transactionId: 1 }, { unique: true, name: 'txn_unique_pending', partialFilterExpression: { status: 'pending', transactionId: { $type: 'string' } } });
schema.index({ transactionId: 1 }, { unique: true, name: 'txn_unique_paid', partialFilterExpression: { status: 'paid', transactionId: { $type: 'string' } } });
schema.index({ tenantId: 1 }, { unique: true, name: 'one_pending_per_tenant', partialFilterExpression: { status: 'pending' } });
module.exports = mongoose.model('Invoice', schema);
