import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  startTestServerAndDb,
  cleanTestDatabase,
  stopTestServerAndDb,
  TestApiClient
} from './testHarness.js';
import { User } from '../../src/models/User.js';
import { Club } from '../../src/models/Club.js';
import { ClubMembership } from '../../src/models/ClubMembership.js';
import { OrganizerInvitation } from '../../src/models/OrganizerInvitation.js';
import { Venue } from '../../src/models/Venue.js';
import { Event } from '../../src/models/Event.js';
import { Registration } from '../../src/models/Registration.js';
import { generateQRHash } from '../../src/controllers/registrationController.js';
import { ROLES, EVENT_STATUS } from '../../src/config/constants.js';

describe('API Integration: Clubs, Atomic Invitations, Scoped RBAC & Temporary Volunteer Scope', () => {
  let baseUrl;

  before(async () => {
    ({ baseUrl } = await startTestServerAndDb());
    await Promise.all([
      User.syncIndexes(),
      Club.syncIndexes(),
      ClubMembership.syncIndexes(),
      OrganizerInvitation.syncIndexes()
    ]);
  });

  beforeEach(async () => {
    await cleanTestDatabase();
  });

  after(async () => {
    await stopTestServerAndDb();
  });

  it('Enforces club privacy, atomic invitations, multi-role capability preservation, and temporary volunteer/team scope', async () => {
    const [admin, headUser, orgUser, volUser, outsider] = await User.create([
      {
        fullName: 'Admin One',
        email: 'admin@kiet.edu',
        password: 'Password@123',
        role: ROLES.ADMIN,
        department: 'Administration',
        phoneNumber: '9999999999',
        isEmailVerified: true
      },
      {
        fullName: 'Head Student',
        email: 'head@kiet.edu',
        password: 'Password@123',
        role: ROLES.STUDENT,
        universityRollNo: '2100290100201',
        department: 'CSE',
        year: 3,
        section: 'A',
        phoneNumber: '9876543201',
        isEmailVerified: true
      },
      {
        fullName: 'Organizer Student',
        email: 'org@kiet.edu',
        password: 'Password@123',
        role: ROLES.STUDENT,
        universityRollNo: '2100290100202',
        department: 'CSE',
        year: 3,
        section: 'B',
        phoneNumber: '9876543202',
        isEmailVerified: true
      },
      {
        fullName: 'Volunteer Student',
        email: 'vol@kiet.edu',
        password: 'Password@123',
        role: ROLES.STUDENT,
        universityRollNo: '2100290100203',
        department: 'IT',
        year: 2,
        section: 'A',
        phoneNumber: '9876543203',
        isEmailVerified: true
      },
      {
        fullName: 'Outsider Student',
        email: 'outsider@kiet.edu',
        password: 'Password@123',
        role: ROLES.STUDENT,
        universityRollNo: '2100290100204',
        department: 'ECE',
        year: 2,
        section: 'C',
        phoneNumber: '9876543204',
        isEmailVerified: true
      }
    ]);

    const adminClient = new TestApiClient(baseUrl);
    const headClient = new TestApiClient(baseUrl);
    const orgClient = new TestApiClient(baseUrl);
    const volClient = new TestApiClient(baseUrl);
    const outsiderClient = new TestApiClient(baseUrl);
    const anonClient = new TestApiClient(baseUrl);

    adminClient.accessToken = (await adminClient.post('/auth/login', { email: 'admin@kiet.edu', password: 'Password@123' })).data.data.accessToken;
    headClient.accessToken = (await headClient.post('/auth/login', { email: 'head@kiet.edu', password: 'Password@123' })).data.data.accessToken;
    orgClient.accessToken = (await orgClient.post('/auth/login', { email: 'org@kiet.edu', password: 'Password@123' })).data.data.accessToken;
    volClient.accessToken = (await volClient.post('/auth/login', { email: 'vol@kiet.edu', password: 'Password@123' })).data.data.accessToken;
    outsiderClient.accessToken = (await outsiderClient.post('/auth/login', { email: 'outsider@kiet.edu', password: 'Password@123' })).data.data.accessToken;

    // 1. Admin creates Club A, Club B, Expired Temp Team, and Venue
    const clubARes = await adminClient.post('/clubs', {
      name: 'Coding Society',
      description: 'Campus programming and algorithmic problem solving club.',
      organizationType: 'CLUB',
      scope: 'CAMPUS'
    });
    assert.equal(clubARes.status, 201);
    const clubAId = clubARes.data.data._id;

    const clubBRes = await adminClient.post('/clubs', {
      name: 'Robotics Guild',
      description: 'Autonomous systems and hardware prototyping club.',
      organizationType: 'CLUB',
      scope: 'CAMPUS'
    });
    assert.equal(clubBRes.status, 201);
    const clubBId = clubBRes.data.data._id;

    const expiredTeam = await Club.create({
      name: 'Past Fest Committee',
      slug: 'past-fest-committee',
      description: 'Temporary team whose validity has already elapsed.',
      organizationType: 'TEMPORARY_TEAM',
      scope: 'CAMPUS',
      validUntil: new Date(Date.now() - 24 * 3600 * 1000),
      createdBy: admin._id,
      status: 'ACTIVE'
    });
    const expiredTeamId = String(expiredTeam._id);

    const venueRes = await adminClient.post('/venues', {
      name: 'Seminar Hall 1',
      block: 'Block C',
      capacity: 100
    });
    const venueId = venueRes.data.data._id;

    // 2. Appoint Head Student to Club A — Student role MUST be preserved (GC-006)
    const appointRes = await adminClient.post(`/clubs/${clubAId}/heads`, { email: headUser.email });
    assert.equal(appointRes.status, 200);
    const refreshedHead = await User.findById(headUser._id);
    assert.equal(refreshedHead.role, ROLES.STUDENT);

    const headMe = await headClient.get('/auth/me');
    assert.equal(headMe.status, 200);
    assert.equal(headMe.data.data.user.capabilities.canAccessClubHeadPortal, true);
    assert.equal(headMe.data.data.user.capabilities.canAccessStudentPortal, true);

    // 3. Private Club Members Endpoint Protection (GC-004)
    assert.equal((await anonClient.get(`/clubs/${clubAId}/members`)).status, 401);
    assert.equal((await outsiderClient.get(`/clubs/${clubAId}/members`)).status, 403);
    const headMembersRes = await headClient.get(`/clubs/${clubAId}/members`);
    assert.equal(headMembersRes.status, 200);
    assert.equal(headMembersRes.data.data[0].userId.password, undefined);

    // 4. Invitation Lifecycle & Concurrent Acceptance Atomicity (GC-009)
    const inviteOrgRes = await headClient.post('/invitations', {
      clubId: clubAId,
      email: orgUser.email,
      role: 'ORGANIZER',
      designation: 'Technical Lead'
    });
    assert.equal(inviteOrgRes.status, 201);
    const orgInviteId = inviteOrgRes.data.data.id;

    // Duplicate pending invitation rejected
    const dupInviteRes = await headClient.post('/invitations', {
      clubId: clubAId,
      email: orgUser.email,
      role: 'ORGANIZER'
    });
    assert.equal(dupInviteRes.status, 409);

    // Wrong account cannot accept
    assert.equal((await outsiderClient.post(`/invitations/${orgInviteId}/accept`)).status, 403);

    // Concurrent acceptance -> strictly one 200, zero duplicate memberships
    const concurrentAccept = await Promise.all([
      orgClient.post(`/invitations/${orgInviteId}/accept`),
      orgClient.post(`/invitations/${orgInviteId}/accept`)
    ]);
    const acceptStatuses = concurrentAccept.map((r) => r.status).sort();
    assert.deepEqual(acceptStatuses, [200, 409]);

    const orgMemberships = await ClubMembership.find({ clubId: clubAId, userId: orgUser._id });
    assert.equal(orgMemberships.length, 1);
    const refreshedOrg = await User.findById(orgUser._id);
    assert.equal(refreshedOrg.role, ROLES.STUDENT); // Student role preserved!

    // 5. Unauthorized Club Association Prevention (GC-002)
    const futureStart = new Date(Date.now() + 2 * 3600 * 1000).toISOString();
    const futureEnd = new Date(Date.now() + 5 * 3600 * 1000).toISOString();
    const deadline = new Date(Date.now() + 3600 * 1000).toISOString();

    // Org Student tries to create event for Club B (unauthorized) -> 403
    const unauthClubCreate = await orgClient.post('/events', {
      title: 'Hijacked Robotics Event',
      description: 'Attempting to create an event under an unrelated club.',
      category: 'Technical',
      clubId: clubBId,
      venueId,
      startDate: futureStart,
      endDate: futureEnd,
      registrationDeadline: deadline,
      maxCapacity: 50
    });
    assert.equal(unauthClubCreate.status, 403);

    // Admin/Head cannot create event under expired temporary team -> 403
    await adminClient.post(`/clubs/${expiredTeamId}/heads`, { email: headUser.email });
    const expiredTeamCreate = await headClient.post('/events', {
      title: 'Expired Team Event',
      description: 'Attempting to create an event under an expired temporary team.',
      category: 'Technical',
      clubId: expiredTeamId,
      venueId,
      startDate: futureStart,
      endDate: futureEnd,
      registrationDeadline: deadline,
      maxCapacity: 40
    });
    assert.equal(expiredTeamCreate.status, 403);

    // Authorized Club A event creation succeeds!
    const validClubEventRes = await orgClient.post('/events', {
      title: 'Club A Coding Contest',
      description: 'Official Coding Society competitive programming event.',
      category: 'Technical',
      clubId: clubAId,
      venueId,
      startDate: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
      endDate: new Date(Date.now() + 3 * 3600 * 1000).toISOString(),
      registrationDeadline: new Date(Date.now() + 20 * 60 * 1000).toISOString(),
      maxCapacity: 50,
      isDraft: true
    });
    assert.equal(validClubEventRes.status, 201);
    const eventAId = validClubEventRes.data.data._id;

    // Cannot reassign Event A to unauthorized Club B via PUT
    const reassignRes = await orgClient.put(`/events/${eventAId}`, { clubId: clubBId });
    assert.equal(reassignRes.status, 403);

    // Submit & Approve Event A, and create Event B in Club B
    await orgClient.patch(`/events/${eventAId}/submit`);
    assert.equal((await adminClient.patch(`/admin/proposals/${eventAId}/review`, { action: 'APPROVED' })).status, 200);

    const eventB = await Event.create({
      title: 'Club B Robotics Expo',
      slug: `robotics-expo-${Date.now()}`,
      description: 'Autonomous robotics exhibition event for Club B.',
      category: 'Technical',
      department: 'CSE',
      venueRef: venueId,
      organizerRef: admin._id,
      clubRef: clubBId,
      startDate: new Date(Date.now() + 30 * 60 * 1000),
      endDate: new Date(Date.now() + 3 * 3600 * 1000),
      registrationDeadline: new Date(Date.now() + 20 * 60 * 1000),
      maxCapacity: 50,
      status: EVENT_STATUS.APPROVED
    });

    // 6. Temporary Volunteer & Event-Specific Scope Enforcement (GC-003)
    const assignVolRes = await headClient.post(`/events/${eventAId}/team`, {
      email: volUser.email,
      role: 'VOLUNTEER',
      designation: 'Gate 1 Scanner'
    });
    assert.equal(assignVolRes.status, 200);

    // Register outsider for Event A & Event B
    const regARes = await outsiderClient.post(`/registrations/events/${eventAId}`);
    assert.equal(regARes.status, 201);
    const qrPayloadA = regARes.data.data.registration.qrPayload;

    const regB = await Registration.create({
      eventId: eventB._id,
      studentId: outsider._id,
      ticketNumber: 'EVN-TEST-B001',
      qrVerificationHash: 'placeholder',
      status: 'REGISTERED'
    });
    regB.qrVerificationHash = generateQRHash(regB._id.toString(), eventB._id.toString(), outsider.universityRollNo, 1);
    await regB.save();

    // Volunteer CAN scan Event A
    const scanARes = await volClient.post(`/registrations/events/${eventAId}/scan-qr`, { qrPayload: qrPayloadA });
    assert.equal(scanARes.status, 200);

    // Volunteer CANNOT scan Event B (unrelated event -> 403)
    const scanBRes = await volClient.post(`/registrations/events/${eventB._id}/scan-qr`, {
      qrPayload: {
        regId: regB._id,
        eventId: eventB._id,
        studentRoll: outsider.universityRollNo,
        ticketVersion: 1,
        hash: regB.qrVerificationHash
      }
    });
    assert.equal(scanBRes.status, 403);

    // Volunteer CANNOT export CSV or edit Event A (403)
    assert.equal((await volClient.get(`/registrations/events/${eventAId}/export-csv`)).status, 403);
    assert.equal((await volClient.put(`/events/${eventAId}`, { title: 'Hacked Title' })).status, 403);

    // Expire volunteer assignment -> immediately rejected!
    await Event.updateOne(
      { _id: eventAId, 'teamAssignments.userId': volUser._id },
      { $set: { 'teamAssignments.$.expiresAt': new Date(Date.now() - 60000) } }
    );
    const expiredScan = await volClient.post(`/registrations/events/${eventAId}/manual-checkin`, {
      universityRollNo: outsider.universityRollNo
    });
    assert.equal(expiredScan.status, 403);

    // Revoke Org Student membership -> immediately rejected from managing Event A!
    const revokeOrgRes = await headClient.delete(`/clubs/${clubAId}/members/${orgUser._id}`);
    assert.equal(revokeOrgRes.status, 200);
    const revokedAnalytics = await orgClient.get(`/events/${eventAId}/analytics`);
    assert.equal(revokedAnalytics.status, 403);

    // Verify Audit Logs captured governance trail (GC-018)
    const auditRes = await adminClient.get('/admin/audit-logs');
    assert.equal(auditRes.status, 200);
    const actions = auditRes.data.teamAuditLogs.map((l) => l.action);
    assert.ok(actions.includes('CLUB_HEAD_APPOINTED'));
    assert.ok(actions.includes('INVITATION_ACCEPTED'));
    assert.ok(actions.includes('MEMBERSHIP_REVOKED'));
  });
});
