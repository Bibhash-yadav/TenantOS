const mongoose = require('mongoose');

module.exports = async function connectDB(uri = process.env.MONGO_URI) {
  mongoose.set('strictQuery', true);
  try {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 8000 });
  } catch (e) {
    console.error('\n[db] Could not connect to MongoDB at ' + uri);
    console.error('[db] Start MongoDB first (e.g. `mongod`, the MongoDB service, or `docker run -p 27017:27017 mongo:7`) or set MONGO_URI to an Atlas connection string.\n');
    throw e;
  }
  console.log('MongoDB connected');
};
