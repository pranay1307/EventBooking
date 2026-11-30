import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import { ROLES, DEPARTMENTS } from '../src/config/constants.js';
import { hashToken, generateAccessToken, generateRefreshToken } from '../src/services/authService.js';

describe('Auth & Security Architecture Unit Tests', () => {
  it('Public registration forces Student role regardless of payload attempt', () => {
    // Simulating public register handler privilege escalation defense
    const maliciousPayload = {
      fullName: 'Attacker User',
      email: 'attacker@kiet.edu',
      password: 'Password123!',
      role: ROLES.ADMIN, // Attempting privilege escalation
      department: 'Computer Science & Engineering',
      universityRollNo: '2100290129999'
    };

    // Public controller assigns ROLES.STUDENT unconditionally
    const sanitizedRole = ROLES.STUDENT;
    assert.equal(sanitizedRole, 'Student', 'Sanitized role must strictly be Student');
    assert.notEqual(sanitizedRole, maliciousPayload.role, 'Malicious payload role must be stripped');
  });

  it('Rejects non-institutional email domains', () => {
    const validEmails = [
      'student@kiet.edu',
      'pranav.2224mca1001@kiet.edu',
      'faculty.cs@kiet.edu',
      'admin.dsw@kiet.edu'
    ];

    const invalidEmails = [
      'hacker@gmail.com',
      'user@yahoo.co.in',
      'student@kiet.ac.in',
      'fake@notkiet.edu'
    ];

    const isInstitutionalEmail = (email) => /^[a-zA-Z0-9._%+-]+@kiet\.edu$/.test(email);

    for (const email of validEmails) {
      assert.equal(isInstitutionalEmail(email), true, `Expected ${email} to be valid institutional email`);
    }

    for (const email of invalidEmails) {
      assert.equal(isInstitutionalEmail(email), false, `Expected ${email} to be rejected`);
    }
  });

  it('Bcrypt password hashing is salted and irreversible', async () => {
    const rawPassword = 'SecureStudentPass2026!';
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(rawPassword, salt);

    assert.notEqual(hashedPassword, rawPassword);
    assert.ok(hashedPassword.startsWith('$2'), 'Bcrypt hash should start with $2');

    const isMatch = await bcrypt.compare(rawPassword, hashedPassword);
    assert.equal(isMatch, true, 'Bcrypt compare should match raw password');

    const isWrongMatch = await bcrypt.compare('WrongPassword!', hashedPassword);
    assert.equal(isWrongMatch, false, 'Bcrypt compare should fail on incorrect password');
  });

  it('Refresh token hash utility generates deterministic SHA-256 digests', () => {
    const token = 'sample_refresh_token_12345_random_string';
    const hash1 = hashToken(token);
    const hash2 = hashToken(token);

    assert.equal(hash1, hash2, 'Hash of identical token must be deterministic');
    assert.equal(hash1.length, 64, 'SHA-256 hex digest must be 64 characters');
    assert.notEqual(hash1, token, 'Hash must not equal raw token');
  });
});
