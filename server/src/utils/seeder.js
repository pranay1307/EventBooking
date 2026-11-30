import mongoose from 'mongoose';
import { config } from '../config/environment.js';
import { User } from '../models/User.js';
import { ROLES } from '../config/constants.js';

const seedAdmin = async () => {
  try {
    if (!config.adminSeed.email || !config.adminSeed.password) {
      throw new Error('ADMIN_EMAIL and ADMIN_PASSWORD must be configured in server/.env before running seed:admin.');
    }

    if (config.adminSeed.password.length < 8) {
      throw new Error('ADMIN_PASSWORD must be at least 8 characters.');
    }

    console.log('[Seeder] Connecting to MongoDB...');
    await mongoose.connect(config.mongoUri, { dbName: 'EventNest' });
    console.log('[Seeder] Connected successfully.');

    const adminEmail = config.adminSeed.email.toLowerCase();
    const existingAdmin = await User.findOne({ email: adminEmail });

    if (!existingAdmin) {
      await User.create({
        fullName: config.adminSeed.name || 'Super Admin',
        email: adminEmail,
        password: config.adminSeed.password,
        role: ROLES.ADMIN,
        department: config.adminSeed.department || 'Administration',
        phoneNumber: '9999999999',
        isEmailVerified: true,
        isActive: true
      });
      console.log(`[Seeder] Created Super Admin account: ${adminEmail}`);
    } else {
      console.log(`[Seeder] Super Admin already exists (${adminEmail}). Existing credentials preserved.`);
    }

    process.exit(0);
  } catch (error) {
    console.error(`[Seeder Error] Failed: ${error.message}`);
    process.exit(1);
  }
};

seedAdmin();
