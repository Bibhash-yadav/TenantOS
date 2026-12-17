const mongoose = require('mongoose');
const tenantPlugin = require('../plugins/tenantPlugin');
const { Schema } = mongoose;
const ref = (m) => ({ type: Schema.Types.ObjectId, ref: m });
const schema = new Schema({
  name: { type: String, required: true, trim: true },
  code: { type: String, trim: true },
  address: String, city: String, state: String, country: String,
  geo: { lat: Number, lng: Number, radiusM: { type: Number, default: 200 } },
  isHQ: { type: Boolean, default: false },
  manager: ref('User'),
  active: { type: Boolean, default: true },
}, { timestamps: true });
schema.plugin(tenantPlugin);
schema.index({ tenantId: 1, name: 1 }, { unique: true });
module.exports = mongoose.model('Branch', schema);
