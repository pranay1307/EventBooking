import mongoose from 'mongoose';
import { config } from '../config/environment.js';
import { CampusConfig } from '../models/CampusConfig.js';

const DEMO_STRINGS = [
  'Campus Demonstration Environment',
  'Administrative Wing, Campus Demonstration Office',
  '+91 (0120) 000-0000',
  'Configurable campus demonstration platform. Institutional names and schedules are managed via administrative settings.',
  'support.EventNest@kiet.edu'
];

const run = async () => {
  const isApply = process.argv.includes('--apply');
  const dbName = process.env.MONGO_DB_NAME || 'eventnext';

  await mongoose.connect(config.mongoUri, { dbName });
  try {
    const doc = await CampusConfig.findOne({ key: 'DEFAULT' });
    if (!doc) {
      console.log('[Cleanup Preview] No CampusConfig document found.');
      return;
    }

    const changes = {};
    if (DEMO_STRINGS.includes(doc.locationLabel)) {
      changes.locationLabel = { from: doc.locationLabel, to: '' };
      doc.locationLabel = '';
    }
    if (doc.contactInfo && DEMO_STRINGS.includes(doc.contactInfo.officeLocation)) {
      changes['contactInfo.officeLocation'] = { from: doc.contactInfo.officeLocation, to: '' };
      doc.contactInfo.officeLocation = '';
    }
    if (doc.contactInfo && DEMO_STRINGS.includes(doc.contactInfo.helpline)) {
      changes['contactInfo.helpline'] = { from: doc.contactInfo.helpline, to: '' };
      doc.contactInfo.helpline = '';
    }
    if (doc.contactInfo && DEMO_STRINGS.includes(doc.contactInfo.supportEmail)) {
      changes['contactInfo.supportEmail'] = { from: doc.contactInfo.supportEmail, to: '' };
      doc.contactInfo.supportEmail = '';
    }
    if (doc.branding && DEMO_STRINGS.includes(doc.branding.disclaimer)) {
      changes['branding.disclaimer'] = {
        from: doc.branding.disclaimer,
        to: 'Institutional events and academic schedules are managed by campus administration.'
      };
      doc.branding.disclaimer =
        'Institutional events and academic schedules are managed by campus administration.';
    }

    console.log(`[Cleanup Mode: ${isApply ? 'APPLY' : 'DRY-RUN'}] Affected fields:`, JSON.stringify(changes, null, 2));

    if (isApply && Object.keys(changes).length > 0) {
      await doc.save();
      console.log('[Cleanup] CampusConfig demo defaults cleaned up safely.');
    } else if (!isApply) {
      console.log('[Cleanup] Dry-run complete. Re-run with --apply to persist changes.');
    } else {
      console.log('[Cleanup] No demonstration defaults found.');
    }
  } finally {
    await mongoose.disconnect();
  }
};

run().catch((err) => {
  console.error('[Cleanup Failed]', err.message);
  process.exit(1);
});
