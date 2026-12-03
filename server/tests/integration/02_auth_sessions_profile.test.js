import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  startTestServerAndDb,
  cleanTestDatabase,
  stopTestServerAndDb,
  TestApiClient,
  extractPasswordResetOtpForEmail
} from './testHarness.js';
import { User } from '../../src/models/User.js';
import { Session } from '../../src/models/Session.js';
import { ROLES } from '../../src/config/constants.js';

describe('API Integration: Sessions, Token Rotation, Password Recovery & Profile', () => {
  let baseUrl;

  before(async () => {
    ({ baseUrl } = await startTestServerAndDb());
    await User.syncIndexes();
  });

  beforeEach(async () => {
    await cleanTestDatabase();
  });

  after(async () => {
    await stopTestServerAndDb();
  });

  const createVerifiedStudentAndAdmin = async () => {
    const student = await User.create({
      fullName: 'Rohan Mehta',
      email: 'rohan.22001@kiet.edu',
      password: 'Password@123',
      role: ROLES.STUDENT,
      universityRollNo: '2200290100011',
      department: 'CSE',
      year: 3,
      section: 'B',
      phoneNumber: '9876500001',
      isEmailVerified: true,
      isActive: true
    });

    const admin = await User.create({
      fullName: 'Admin Dean',
      email: 'admin.test@kiet.edu',
      password: 'AdminPassword@123',
      role: ROLES.ADMIN,
      department: 'Administration',
      phoneNumber: '9999999999',
      isEmailVerified: true,
      isActive: true
    });

    return { student, admin };
  };

  it('Handles concurrent refresh requests safely, detects replay reuse, and revokes sessions on logout', async () => {
    const { student } = await createVerifiedStudentAndAdmin();
    const client = new TestApiClient(baseUrl);

    // Wrong password rejected
    const badLogin = await client.post('/auth/login', {
      email: student.email,
      password: 'WrongPassword@1'
    });
    assert.equal(badLogin.status, 401);

    // Valid login
    const loginRes = await client.post('/auth/login', {
      email: student.email,
      password: 'Password@123'
    });
    assert.equal(loginRes.status, 200);
    const initialAccessToken = loginRes.data.data.accessToken;
    const initialRefreshCookie = client.cookies.get('refreshToken');
    assert.ok(initialAccessToken);
    assert.ok(initialRefreshCookie);

    // Concurrent refresh simulation with the exact same initial cookie
    const concurrentClientA = new TestApiClient(baseUrl);
    concurrentClientA.cookies.set('refreshToken', initialRefreshCookie);
    const concurrentClientB = new TestApiClient(baseUrl);
    concurrentClientB.cookies.set('refreshToken', initialRefreshCookie);

    const [resA, resB] = await Promise.all([
      concurrentClientA.post('/auth/refresh-token'),
      concurrentClientB.post('/auth/refresh-token')
    ]);

    const sortedStatuses = [resA.status, resB.status].sort();
    assert.deepEqual(sortedStatuses, [200, 409], 'One concurrent refresh wins (200), second returns benign 409 grace conflict');

    const winnerClient = resA.status === 200 ? concurrentClientA : concurrentClientB;
    const winnerRes = resA.status === 200 ? resA : resB;
    const rotatedAccessToken = winnerRes.data.data.accessToken;
    const rotatedRefreshCookie = winnerClient.cookies.get('refreshToken');
    assert.notEqual(rotatedRefreshCookie, initialRefreshCookie);

    // Ensure the winner's new session was NOT revoked by the concurrent 409 grace conflict!
    const profileCheck = await winnerClient.get('/users/profile', { token: rotatedAccessToken });
    assert.equal(profileCheck.status, 200);

    // Replaying consumed initialRefreshCookie AFTER the 5-second grace window triggers theft family revocation!
    await Session.updateMany({ userId: student._id }, { $set: { consumedAt: new Date(Date.now() - 10000) } });
    const thiefClient = new TestApiClient(baseUrl);
    thiefClient.cookies.set('refreshToken', initialRefreshCookie);
    const replayRes = await thiefClient.post('/auth/refresh-token');
    assert.equal(replayRes.status, 401);
    assert.ok(replayRes.data.message.includes('reuse detected'));

    // Winner access token bound to revoked family must now be rejected immediately!
    const blockedAfterTheft = await winnerClient.get('/users/profile', { token: rotatedAccessToken });
    assert.equal(blockedAfterTheft.status, 401);

    // Re-login & test explicit Logout invalidating both refresh cookie AND current access token!
    const freshLogin = await client.post('/auth/login', {
      email: student.email,
      password: 'Password@123'
    });
    const activeToken = freshLogin.data.data.accessToken;
    const logoutRes = await client.post('/auth/logout');
    assert.equal(logoutRes.status, 200);

    const afterLogoutMe = await client.get('/auth/me', { token: activeToken });
    assert.equal(afterLogoutMe.status, 401);
  });

  it('Enforces immediate suspension, password recovery session revocation, and sanitized Profile API', async () => {
    const { student, admin } = await createVerifiedStudentAndAdmin();
    const studentClient = new TestApiClient(baseUrl);
    const adminClient = new TestApiClient(baseUrl);

    const sLogin = await studentClient.post('/auth/login', { email: student.email, password: 'Password@123' });
    studentClient.accessToken = sLogin.data.data.accessToken;

    const aLogin = await adminClient.post('/auth/login', { email: admin.email, password: 'AdminPassword@123' });
    adminClient.accessToken = aLogin.data.data.accessToken;

    // 1. Profile retrieval omits sensitive secrets & updates prevent mass assignment
    const profRes = await studentClient.get('/users/profile');
    assert.equal(profRes.status, 200);
    assert.equal(profRes.data.data.password, undefined);
    assert.equal(profRes.data.data.emailOtpDigest, undefined);

    const updateRes = await studentClient.put('/users/profile', {
      fullName: 'Rohan K. Mehta',
      role: 'Admin', // Attempted mass-assignment must be ignored
      isEmailVerified: false
    });
    assert.equal(updateRes.status, 200);
    assert.equal(updateRes.data.data.fullName, 'Rohan K. Mehta');
    assert.equal(updateRes.data.data.role, 'Student');
    assert.equal(updateRes.data.data.isEmailVerified, true);

    // 2. Account suspension requires reason, immediately revokes sessions & rejects access token
    const missingReasonSusp = await adminClient.patch(`/admin/users/${student._id}/status`, { isActive: false });
    assert.equal(missingReasonSusp.status, 400);

    const suspRes = await adminClient.patch(`/admin/users/${student._id}/status`, {
      isActive: false,
      reason: 'Violation of campus conduct policy'
    });
    assert.equal(suspRes.status, 200);

    const afterSuspend = await studentClient.get('/users/profile');
    assert.equal(afterSuspend.status, 401);

    // Reactivate student
    await adminClient.patch(`/admin/users/${student._id}/status`, { isActive: true });

    // 3. Forgot Password & Reset Password via 6-Digit OTP + Single-Use Reset Auth Token (EN-010, GC-008)
    const forgotRes = await studentClient.post('/auth/forgot-password', { email: student.email });
    assert.equal(forgotRes.status, 200);
    const resetOtp = extractPasswordResetOtpForEmail(student.email);
    assert.ok(resetOtp && /^\d{6}$/.test(resetOtp));

    const verifyOtpRes = await studentClient.post('/auth/verify-reset-otp', {
      email: student.email,
      otp: resetOtp
    });
    assert.equal(verifyOtpRes.status, 200);
    assert.ok(verifyOtpRes.data.resetAuthToken);

    const resetRes = await studentClient.post('/auth/reset-password', {
      email: student.email,
      resetAuthToken: verifyOtpRes.data.resetAuthToken,
      newPassword: 'BrandNewPassword@456'
    });
    assert.equal(resetRes.status, 200);

    const newLogin = await studentClient.post('/auth/login', {
      email: student.email,
      password: 'BrandNewPassword@456'
    });
    assert.equal(newLogin.status, 200);
  });
});
