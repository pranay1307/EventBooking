import mongoose from 'mongoose';
import { config } from '../config/environment.js';

async function testConnection() {
  try {
    console.log('[Test] Connecting to MongoDB URI:', config.mongoUri.replace(/:([^@]+)@/, ':****@'));
    const conn = await mongoose.connect(config.mongoUri, {
      dbName: 'eventnext',
      serverSelectionTimeoutMS: 8000
    });
    console.log('[Test] SUCCESS! Connected to database:', conn.connection.name, 'at host:', conn.connection.host);
    await mongoose.disconnect();
    process.exit(0);
  } catch (err) {
    console.error('[Test] FAILED to connect:', err.message);
    process.exit(1);
  }
}

testConnection();
