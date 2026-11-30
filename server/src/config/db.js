import mongoose from 'mongoose';
import { config } from './environment.js';

export const connectDB = async () => {
  try {
    const conn = await mongoose.connect(config.mongoUri, {
      dbName: 'eventnext',
      autoIndex: config.nodeEnv !== 'production'
    });
    console.log(`[Database] MongoDB Connected to "${conn.connection.name}" at ${conn.connection.host}`);
    return conn;
  } catch (error) {
    console.error(`[Database Error] Connection Failed: ${error.message}`);
    process.exit(1);
  }
};
