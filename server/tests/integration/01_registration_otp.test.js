import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  startTestServerAndDb,
  cleanTestDatabase,
  stopTestServerAndDb,
  TestApiClient,
  extractOtpForEmail
} from './testHarness.js';
import { User } from '../../src/models/User.js';

describe('API Integration: Student Registration & 6-Digit Email OTP', () => {
  let baseUrl;

  before(async () => {
    ({ baseUrl } = await startTestServerAndDb());
    // Ensure indexes (including partial unique index on universityRollNo) are built cleanly
    await User.syncIndexes();
  });

  beforeEach(async () => {
    await cleanTestDatabase();
  });

  after(async () => {
    await stopTestServerAndDb();
  });

  const validStudentPayload = () => ({
    fullName: 'Ananya Verma',
    email: 'ananya.23001@kiet.edu',
    universityRollNo: '2300290100099',
    department: 'CSE',
    year: 2,
    section: 'A',
    phoneNumber: '9876543210',
    password: 'StrongPassword@123',
    confirmPassword: 'StrongPassword@123'
  });

  it('Rejects missing, whitespace-only, invalid domain, and mismatched password registration payloads', async () => {
    const client = new TestApiClient(baseUrl);

    const requiredFields = [
      'fullName',
      'email',
      'universityRollNo',
      'department',
      'year',
      'section',
      'phoneNumber',
      'password'
    ];

    for (const field of requiredFields) {
      const payload = validStudentPayload();
      delete payload[field];
      const res = await client.post('/auth/register', payload);
      assert.equal(res.status, 400, `Missing ${field} should return 400`);
    }

    // Whitespace-only values
    const wsPayload = validStudentPayload();
    wsPayload.fullName = '    ';
    const wsRes = await client.post('/auth/register', wsPayload);
    assert.equal(wsRes.status, 400);

    // Password confirmation mismatch
    const mismatchPayload = validStudentPayload();
    mismatchPayload.confirmPassword = 'DifferentPassword@123';
    const mismatchRes = await client.post('/auth/register', mismatchPayload);
    assert.equal(mismatchRes.status, 400);

    // Disallowed domain
    const badDomainPayload = validStudentPayload();
    badDomainPayload.email = 'outsider@yahoo.com';
    const domainRes = await client.post('/auth/register', badDomainPayload);
    assert.equal(domainRes.status, 400);
  });

  it('Enforces Student role, unique email & roll number, and verifies 6-digit OTP security controls', async () => {
    const client = new TestApiClient(baseUrl);
    const payload = { ...validStudentPayload(), role: 'Admin' }; // Privilege escalation attempt

    // 1. Register valid student
    const regRes = await client.post('/auth/register', payload);
    assert.equal(regRes.status, 201);
    assert.equal(regRes.data.data.user.role, 'Student');
    assert.equal(regRes.data.data.user.isEmailVerified, false);

    // Ensure confirmPassword was NOT persisted and plaintext OTP is NOT returned
    assert.equal(regRes.data.otp, undefined);
    const dbUser = await User.findOne({ email: payload.email }).select('+emailOtpDigest +emailOtpExpires');
    assert.equal(dbUser.confirmPassword, undefined);
    assert.ok(dbUser.emailOtpDigest);
    assert.equal(dbUser.emailOtpDigest.length, 64);

    // 2. Duplicate email rejected (409)
    const dupEmailRes = await client.post('/auth/register', {
      ...validStudentPayload(),
      universityRollNo: '2300290100888'
    });
    assert.equal(dupEmailRes.status, 409);

    // 3. Duplicate roll number rejected (409)
    const dupRollRes = await client.post('/auth/register', {
      ...validStudentPayload(),
      email: 'other.student@kiet.edu'
    });
    assert.equal(dupRollRes.status, 409);

    // 4. Unverified login MUST be blocked (403)
    const unverifiedLogin = await client.post('/auth/login', {
      email: payload.email,
      password: payload.password
    });
    assert.equal(unverifiedLogin.status, 403);
    assert.equal(unverifiedLogin.data.requiresVerification, true);

    // 5. Resend cooldown enforced (429 within 60s)
    const cooldownRes = await client.post('/auth/resend-verification', { email: payload.email });
    assert.equal(cooldownRes.status, 429);
    assert.ok(cooldownRes.data.message.includes('wait'));

    // 6. Attempt limits (5 incorrect guesses invalidate the OTP challenge)
    for (let i = 1; i <= 4; i += 1) {
      const wrongRes = await client.post('/auth/verify-email', {
        email: payload.email,
        otp: '000000'
      });
      assert.equal(wrongRes.status, 400);
      assert.ok(wrongRes.data.message.includes('remaining'));
    }
    const lockRes = await client.post('/auth/verify-email', {
      email: payload.email,
      otp: '000000'
    });
    assert.equal(lockRes.status, 400);
    assert.ok(lockRes.data.message.includes('Maximum verification attempts'));

    // Bypass cooldown timestamp to simulate 60s elapsed and test resend + concurrent verification
    await User.updateOne(
      { _id: dbUser._id },
      { $set: { emailOtpLastSentAt: new Date(Date.now() - 65000) } }
    );

    const oldOtp = extractOtpForEmail(payload.email);
    const resendRes = await client.post('/auth/resend-verification', { email: payload.email });
    assert.equal(resendRes.status, 200);
    const freshOtp = extractOtpForEmail(payload.email);
    assert.match(freshOtp, /^\d{6}$/);

    // Old OTP from invalidated challenge must not succeed
    if (oldOtp && oldOtp !== freshOtp) {
      const oldOtpRes = await client.post('/auth/verify-email', { email: payload.email, otp: oldOtp });
      assert.equal(oldOtpRes.status, 400);
    }

    // 7. Concurrent verification with the fresh OTP -> strictly ONE succeeds
    const [r1, r2] = await Promise.all([
      client.post('/auth/verify-email', { email: payload.email, otp: freshOtp }),
      client.post('/auth/verify-email', { email: payload.email, otp: freshOtp })
    ]);
    const statuses = [r1.status, r2.status].sort();
    assert.equal(statuses[0], 200);
    assert.ok([400, 409].includes(statuses[1]));

    // 8. OTP reuse rejected
    const replayRes = await client.post('/auth/verify-email', { email: payload.email, otp: freshOtp });
    assert.equal(replayRes.status, 400);

    // 9. Verified login succeeds and sets HttpOnly cookie + access token
    const loginRes = await client.post('/auth/login', {
      email: payload.email,
      password: payload.password
    });
    assert.equal(loginRes.status, 200);
    assert.ok(loginRes.data.data.accessToken);
    assert.equal(loginRes.data.data.user.isEmailVerified, true);
  });

  it('Rejects expired OTPs', async () => {
    const client = new TestApiClient(baseUrl);
    const payload = validStudentPayload();
    await client.post('/auth/register', payload);
    const otp = extractOtpForEmail(payload.email);

    await User.updateOne(
      { email: payload.email },
      { $set: { emailOtpExpires: new Date(Date.now() - 1000) } }
    );

    const res = await client.post('/auth/verify-email', { email: payload.email, otp });
    assert.equal(res.status, 400);
    assert.ok(res.data.message.includes('expired'));
  });
});
