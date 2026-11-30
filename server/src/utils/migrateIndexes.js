import mongoose from 'mongoose';
import { config } from '../config/environment.js';
import { User } from '../models/User.js';

/**
 * Safely normalizes empty universityRollNo strings ("") on legacy incomplete student accounts
 * to unset so the partial unique index can operate cleanly without deleting any user account.
 */
const runSafeIndexMigration = async () => {
  try {
    console.log('[Migration] Connecting to MongoDB...');
    await mongoose.connect(config.mongoUri, { dbName: 'eventnext' });

    const normalized = await User.collection.updateMany(
      { universityRollNo: '' },
      { $unset: { universityRollNo: '' } }
    );
    console.log(`[Migration] Normalized legacy empty roll numbers: ${normalized.modifiedCount} record(s) updated.`);

    await User.syncIndexes();
    console.log('[Migration] User partial unique indexes synchronized safely.');

    await mongoose.disconnect();
    process.exit(0);
  } catch (err) {
    console.error(`[Migration Error] ${err.message}`);
    process.exit(1);
  }
};

runSafeIndexMigration();
