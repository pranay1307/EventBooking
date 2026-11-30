import { verifyCloudinaryConnection } from '../services/cloudinaryService.js';

const run = async () => {
  try {
    const result = await verifyCloudinaryConnection();
    console.log('[Cloudinary Check]', JSON.stringify(result, null, 2));
    process.exit(result.verified ? 0 : 1);
  } catch (err) {
    console.error('[Cloudinary Check Failed]', err.message);
    process.exit(1);
  }
};

run();
