const mongoose = require('mongoose');

let isConnected = false;

const connectDB = async () => {
  if (isConnected) return;

  const options = {
    dbName: process.env.MONGODB_DB_NAME || 'build-erp',
    maxPoolSize: 10,
    serverSelectionTimeoutMS: 5000,
    socketTimeoutMS: 45000,
  };

  try {
    const conn = await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/build-erp', options);
    isConnected = true;
    console.log(`MongoDB connected: ${conn.connection.host}`);

    // Compound sparse unique {tenantId, naryadCellId} indexes missing naryadCellId as null
    // and blocks every later expense insert. Unique sparse on naryadCellId alone is enough.
    try {
      await mongoose.connection.collection('stageexpenses').dropIndex('tenantId_1_naryadCellId_1');
    } catch (e) {
      if (e.code !== 27) console.warn('stageexpenses index drop:', e.message);
    }

    mongoose.connection.on('error', (err) => console.error('MongoDB error:', err));
    mongoose.connection.on('disconnected', () => {
      isConnected = false;
      console.warn('MongoDB disconnected');
    });
  } catch (error) {
    console.error('MongoDB connection failed:', error.message);
    process.exit(1);
  }
};

module.exports = { connectDB };
