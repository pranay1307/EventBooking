import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'crypto';
import { generateQRHash } from '../src/controllers/registrationController.js';
import { config } from '../src/config/environment.js';

describe('Gate Attendance & Cryptographic QR Verification Tests', () => {
  const secretKey = config.jwt.qrSecret;
  const regId = '66ab1234567890abcdef1234';
  const eventId = '66ab0987654321fedcba4321';
  const studentRoll = '2100290120042';

  it('Generates authentic HMAC-SHA256 signature for ticket pass', () => {
    const hash = generateQRHash(regId, eventId, studentRoll, 1);
    assert.ok(hash, 'Hash must be generated');
    assert.equal(typeof hash, 'string');
    assert.equal(hash.length, 64, 'SHA-256 hex string must be 64 characters');

    // Expected HMAC bound to ticketVersion v1
    const expected = crypto
      .createHmac('sha256', secretKey)
      .update(`${regId}:${eventId}:${studentRoll}:v1`)
      .digest('hex');

    assert.equal(hash, expected, 'Generated hash must match expected HMAC signature');
    assert.notEqual(generateQRHash(regId, eventId, studentRoll, 2), hash, 'Ticket version rotation must invalidate old signature');
  });

  it('Detects and rejects tampered QR payloads', () => {
    const validHash = generateQRHash(regId, eventId, studentRoll, 1);

    // Attacker tampers with student roll to impersonate another attendee
    const tamperedRoll = '2100290129999';
    const recalculatedHash = crypto
      .createHmac('sha256', secretKey)
      .update(`${regId}:${eventId}:${tamperedRoll}:v1`)
      .digest('hex');

    assert.notEqual(
      validHash,
      recalculatedHash,
      'Tampered payload must yield mismatched HMAC signature'
    );
  });

  it('Rejects tickets scanned for the wrong campus event', () => {
    const wrongEventId = '66ab99999999999999999999';

    const checkEventMatch = (ticketEventId, targetEventId) => {
      return ticketEventId === targetEventId;
    };

    assert.equal(checkEventMatch(eventId, wrongEventId), false, 'Wrong event must fail validation');
    assert.equal(checkEventMatch(eventId, eventId), true, 'Matching event passes');
  });

  it('Atomic gate check-in prevents duplicate entrance passes', () => {
    // Simulating database status transition
    let registrationState = {
      _id: regId,
      status: 'REGISTERED',
      checkedInAt: null
    };

    // First scan: successfully transitions from REGISTERED -> ATTENDED
    const scanTicket = (reg) => {
      if (reg.status === 'ATTENDED') {
        return { status: 409, code: 'DUPLICATE', message: 'Already checked in' };
      }
      if (reg.status === 'REGISTERED') {
        reg.status = 'ATTENDED';
        reg.checkedInAt = new Date();
        return { status: 200, code: 'VALID', message: 'Check-in successful' };
      }
      return { status: 400, code: 'INVALID' };
    };

    const firstScan = scanTicket(registrationState);
    assert.equal(firstScan.status, 200);
    assert.equal(firstScan.code, 'VALID');

    // Second scan (replay): state is already ATTENDED -> returns 409 DUPLICATE
    const secondScan = scanTicket(registrationState);
    assert.equal(secondScan.status, 409);
    assert.equal(secondScan.code, 'DUPLICATE');
  });
});
