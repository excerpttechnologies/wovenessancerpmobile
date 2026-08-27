const mongoose = require('mongoose');

/*
 * Connects to the SAME MongoDB database the GrooERP Retail ERP already uses.
 * MONGODB_URI must point at that exact database (same host + same db name).
 * This backend never creates a new database or seeds data. It reads the
 * existing ERP collections and writes mobile Goods Received transactions to
 * the dedicated goodsReceived collection in this same database.
 */
async function connectDB() {
  const uri = process.env.MONGODB_URI;

  if (!uri) {
    throw new Error(
      'MONGODB_URI is not set. Copy backend/.env.example to backend/.env and set it to the ' +
        'SAME connection string used by the Retail ERP (GrooERP[v10]/.env).'
    );
  }

  mongoose.set('strictQuery', true);

  await mongoose.connect(uri, {
    bufferCommands: false,
  });

  const dbName = mongoose.connection.name;
  console.log(`[db] connected to MongoDB database: "${dbName}"`);

  return mongoose.connection;
}

module.exports = connectDB;
