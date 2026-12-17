const mongoose = require('mongoose');
const schema = new mongoose.Schema({ key: { type: String, unique: true }, seq: { type: Number, default: 0 } });
const Counter = mongoose.model('Counter', schema);
Counter.next = async (key) => (await Counter.findOneAndUpdate({ key }, { $inc: { seq: 1 } }, { new: true, upsert: true })).seq;
module.exports = Counter;
