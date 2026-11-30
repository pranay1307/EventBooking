import mongoose from 'mongoose';
import { config } from '../config/environment.js';
import { User } from '../models/User.js';
import { Venue } from '../models/Venue.js';
import { ROLES } from '../config/constants.js';

const seedAdminAndVenues = async () => {
  try {
    console.log('[Seeder] Connecting to MongoDB...');
    await mongoose.connect(config.mongoUri, { dbName: 'eventnext' });
    console.log('[Seeder] Connected successfully.');

    // 1. Seed or Verify Super Admin
    const adminEmail = config.adminSeed.email.toLowerCase();
    const existingAdmin = await User.findOne({ email: adminEmail });

    if (!existingAdmin) {
      await User.create({
        fullName: config.adminSeed.name,
        email: adminEmail,
        password: config.adminSeed.password,
        role: ROLES.ADMIN,
        department: config.adminSeed.department,
        phoneNumber: '9999999999',
        isEmailVerified: true,
        isActive: true
      });
      console.log(`[Seeder] Created Super Admin: ${adminEmail}`);
    } else {
      console.log(`[Seeder] Super Admin already exists: ${adminEmail}`);
    }

    // 2. Seed Initial Venues (Unverified demo data)
    const sampleVenues = [
      { name: 'Auditorium Block A', block: 'Block A', capacity: 650, amenities: ['Projector', 'Air Conditioning', 'Audio System', 'WiFi'] },
      { name: 'Seminar Hall Block C', block: 'Block C', capacity: 180, amenities: ['Projector', 'Air Conditioning', 'Podium'] },
      { name: 'KSAC Multi-Purpose Hall', block: 'KSAC', capacity: 400, amenities: ['Stage', 'Sound System', 'Sports Flooring'] },
      { name: 'Central Audi', block: 'Central Block', capacity: 1200, amenities: ['Full Stage Lighting', 'Dual Projectors', 'Surround Sound'] }
    ];

    for (const v of sampleVenues) {
      const exists = await Venue.findOne({ name: v.name });
      if (!exists) {
        await Venue.create(v);
        console.log(`[Seeder] Created Venue: ${v.name}`);
      }
    }

    console.log('[Seeder] Seeding completed successfully.');
    process.exit(0);
  } catch (error) {
    console.error(`[Seeder Error] Failed: ${error.message}`);
    process.exit(1);
  }
};

seedAdminAndVenues();
