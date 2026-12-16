import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  startTestServerAndDb,
  cleanTestDatabase,
  stopTestServerAndDb,
  TestApiClient
} from './testHarness.js';
import { User } from '../../src/models/User.js';
import { Venue } from '../../src/models/Venue.js';
import { Event } from '../../src/models/Event.js';
import { Registration } from '../../src/models/Registration.js';
import { ROLES, EVENT_STATUS } from '../../src/config/constants.js';

describe('API Integration: Transactional Registration Concurrency, QR Gate Scanner, Roster Search, CSV & Dynamic Analytics', () => {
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

  it('Enforces seat limits under concurrency, rotates cancelled credentials, verifies 5-point QR/manual attendance, filters DB roster, and protects CSV export', async () => {
    const venue = await Venue.create({ name: 'Seminar Room 101', block: 'Block C', capacity: 100 });

    const organizer = await User.create({
      fullName: 'Org Lead',
      email: 'lead@kiet.edu',
      password: 'Password@123',
      role: ROLES.ORGANIZER,
      universityRollNo: '2100290100200',
      department: 'CSE',
      year: 4,
      section: 'A',
      phoneNumber: '9876543100',
      isEmailVerified: true
    });

    const admin = await User.create({
      fullName: 'Dean Admin',
      email: 'dean@kiet.edu',
      password: 'Password@123',
      role: ROLES.ADMIN,
      department: 'Administration',
      phoneNumber: '9876543999',
      isEmailVerified: true
    });

    // Create 4 students (including one with formula-injection payload in fullName!)
    const studentsData = [
      { fullName: '=HYPERLINK("http://evil")', email: 's1@kiet.edu', universityRollNo: '2200290100001', department: 'CSE' },
      { fullName: 'Bob Student', email: 's2@kiet.edu', universityRollNo: '2200290100002', department: 'IT' },
      { fullName: 'Charlie Student', email: 's3@kiet.edu', universityRollNo: '2200290100003', department: 'MCA' },
      { fullName: 'Diana Student', email: 's4@kiet.edu', universityRollNo: '2200290100004', department: 'ECE' }
    ];

    for (const s of studentsData) {
      await User.create({
        ...s,
        password: 'Password@123',
        role: ROLES.STUDENT,
        year: 2,
        section: 'A',
        phoneNumber: '9876543210',
        isEmailVerified: true
      });
    }

    // Create an APPROVED event starting NOW (inside check-in window, deadline 2h from now, capacity 2)
    const now = Date.now();
    const event = await Event.create({
      title: 'Live Gate Check-in Workshop',
      slug: 'live-gate-workshop',
      description: 'Active event inside check-in window with strict seat cap of 2.',
      category: 'Workshop',
      organizerRef: organizer._id,
      department: 'CSE',
      venueRef: venue._id,
      startDate: new Date(now + 15 * 60 * 1000),
      endDate: new Date(now + 4 * 60 * 60 * 1000),
      registrationDeadline: new Date(now + 2 * 60 * 60 * 1000),
      maxCapacity: 2,
      registeredCount: 0,
      status: EVENT_STATUS.APPROVED,
      facultyCoordinatorName: 'Dr. Gupta',
      facultyCoordinatorPhone: '9811111111'
    });

    const orgClient = new TestApiClient(baseUrl);
    const adminClient = new TestApiClient(baseUrl);
    const sClients = [];

    orgClient.accessToken = (await orgClient.post('/auth/login', { email: 'lead@kiet.edu', password: 'Password@123' })).data.data.accessToken;
    adminClient.accessToken = (await adminClient.post('/auth/login', { email: 'dean@kiet.edu', password: 'Password@123' })).data.data.accessToken;

    for (const s of studentsData) {
      const c = new TestApiClient(baseUrl);
      c.accessToken = (await c.post('/auth/login', { email: s.email, password: 'Password@123' })).data.data.accessToken;
      sClients.push(c);
    }

    // 1. Student 1 registers, cancels, then re-registers -> gets NEW ticket credentials & version 2
    const reg1 = await sClients[0].post(`/registrations/events/${event._id}`);
    assert.equal(reg1.status, 201);
    const v1Payload = reg1.data.data.registration.qrPayload;
    const v1Ticket = reg1.data.data.registration.ticketNumber;

    // Duplicate registration blocked (409)
    assert.equal((await sClients[0].post(`/registrations/events/${event._id}`)).status, 409);

    // Cancel releases seat (registeredCount back to 0)
    assert.equal((await sClients[0].delete(`/registrations/events/${event._id}`)).status, 200);
    assert.equal((await Event.findById(event._id)).registeredCount, 0);

    // Re-register issues new ticket & increments ticketVersion
    const rereg1 = await sClients[0].post(`/registrations/events/${event._id}`);
    assert.equal(rereg1.status, 201);
    const v2Payload = rereg1.data.data.registration.qrPayload;
    const v2Ticket = rereg1.data.data.registration.ticketNumber;
    assert.notEqual(v1Ticket, v2Ticket);
    assert.equal(v2Payload.ticketVersion, 2);

    // Old cancelled v1 QR credential MUST be rejected at Gate Scanner!
    const staleScan = await orgClient.post(`/registrations/events/${event._id}/scan-qr`, { qrPayload: v1Payload });
    assert.equal(staleScan.status, 400);

    // 2. Concurrency Rush on LAST remaining seat (1 seat left, 3 students race simultaneously)
    const rushResults = await Promise.all([
      sClients[1].post(`/registrations/events/${event._id}`),
      sClients[2].post(`/registrations/events/${event._id}`),
      sClients[3].post(`/registrations/events/${event._id}`)
    ]);
    const rush201s = rushResults.filter((r) => r.status === 201);
    assert.equal(rush201s.length, 1, 'Strictly 1 student can claim the last remaining seat under concurrency');
    assert.equal((await Event.findById(event._id)).registeredCount, 2);

    // 3. Forged QR payload rejected
    const forgedScan = await orgClient.post(`/registrations/events/${event._id}/scan-qr`, {
      qrPayload: { ...v2Payload, hash: 'a'.repeat(64) }
    });
    assert.equal(forgedScan.status, 400);

    // 4. Valid v2 QR check-in succeeds & duplicate returns 409
    const validScan = await orgClient.post(`/registrations/events/${event._id}/scan-qr`, { qrPayload: v2Payload });
    assert.equal(validScan.status, 200);
    assert.equal(validScan.data.status, 'VALID');

    const dupScan = await orgClient.post(`/registrations/events/${event._id}/scan-qr`, { qrPayload: v2Payload });
    assert.equal(dupScan.status, 409);
    assert.equal(dupScan.data.status, 'DUPLICATE');

    // 5. Concurrent manual check-in for the second registered student -> strictly ONE succeeds (200), duplicate gets 409
    const secondReg = await Registration.findOne({ eventId: event._id, status: 'REGISTERED' }).populate('studentId');
    const secondRoll = secondReg.studentId.universityRollNo;
    const [m1, m2] = await Promise.all([
      orgClient.post(`/registrations/events/${event._id}/manual-checkin`, { universityRollNo: secondRoll }),
      orgClient.post(`/registrations/events/${event._id}/manual-checkin`, { universityRollNo: secondRoll })
    ]);
    assert.deepEqual([m1.status, m2.status].sort(), [200, 409]);

    // 6. Roster DB-level search & pagination check
    const rosterSearch = await orgClient.get(`/registrations/events/${event._id}/roster?search=2200290100001&limit=1`);
    assert.equal(rosterSearch.status, 200);
    assert.equal(rosterSearch.data.data.length, 1);
    assert.equal(rosterSearch.data.pagination.totalItems, 1);

    // 7. CSV export formula injection sanitization & auth check
    assert.equal((await sClients[0].get(`/registrations/events/${event._id}/export-csv`)).status, 403);
    const csvRes = await orgClient.get(`/registrations/events/${event._id}/export-csv`);
    assert.equal(csvRes.status, 200);
    assert.ok(csvRes.data.includes("'=HYPERLINK"), 'Leading = must be neutralized with leading single quote');

    // 8. Completed-event attendee feedback + ongoing rejection + non-attendee rejection + Live Admin & Organizer analytics
    const fbOngoing = await sClients[0].post(`/feedback/events/${event._id}`, { rating: 5, comment: 'Too early!' });
    assert.equal(fbOngoing.status, 400);

    await Event.findByIdAndUpdate(event._id, {
      status: EVENT_STATUS.COMPLETED,
      endDate: new Date(Date.now() - 1000)
    });

    const fbOk = await sClients[0].post(`/feedback/events/${event._id}`, { rating: 5, comment: 'Well run workshop!' });
    assert.equal(fbOk.status, 201);
    const nonAttendeeIdx = rushResults.findIndex((r) => r.status !== 201) + 1;
    const fbDenied = await sClients[nonAttendeeIdx].post(`/feedback/events/${event._id}`, { rating: 1, comment: 'Fake review' });
    assert.equal(fbDenied.status, 403);

    const orgAnalytics = await orgClient.get(`/events/${event._id}/analytics`);
    assert.equal(orgAnalytics.status, 200);
    assert.equal(orgAnalytics.data.data.attendedCount, 2);
    assert.equal(orgAnalytics.data.data.turnoutPercentage, 100);

    const adminAnalytics = await adminClient.get('/admin/analytics/overview');
    assert.equal(adminAnalytics.status, 200);
    assert.equal(adminAnalytics.data.data.totalAttended, 2);
    assert.equal(adminAnalytics.data.data.averageAttendanceRate, 100);
  });
});
