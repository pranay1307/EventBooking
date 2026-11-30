import { verifySmtpConnection } from '../services/emailService.js';

const run = async () => {
  try {
    const result = await verifySmtpConnection();
    console.log('[SMTP Check]', JSON.stringify(result, null, 2));
    process.exit(result.verified ? 0 : 1);
  } catch (err) {
    console.error('[SMTP Check Failed]', err.message);
    process.exit(1);
  }
};

run();
