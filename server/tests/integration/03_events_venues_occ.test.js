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
import { ROLES } from '../../src/config/constants.js';

describe('API Integration: Events Lifecycle, IDOR Guards, Venue Booking & Concurrent OCC Approvals', () => {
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

  it('Enforces full event lifecycle, IDOR prevention, public visibility guards, and concurrency-safe OCC approval', async () => {
    // Seed Admin + 2 Verified Students
    await User.create([
      {
        fullName: 'Super Admin',
        email: 'admin@kiet.edu',
        password: 'Password@123',
        role: ROLES.ADMIN,
        department: 'Administration',
        phoneNumber: '9999999999',
        isEmailVerified: true
      },
      {
        fullName: 'Organizer One',
        email: 'org1@kiet.edu',
        password: 'Password@123',
        role: ROLES.STUDENT,
        universityRollNo: '2100290100101',
        department: 'CSE',
        year: 4,
        section: 'A',
        phoneNumber: '9876543001',
        isEmailVerified: true
      },
      {
        fullName: 'Organizer Two',
        email: 'org2@kiet.edu',
        password: 'Password@123',
        role: ROLES.STUDENT,
        universityRollNo: '2100290100102',
        department: 'IT',
        year: 4,
        section: 'B',
        phoneNumber: '9876543002',
        isEmailVerified: true
      }
    ]);

    const adminClient = new TestApiClient(baseUrl);
    const org1Client = new TestApiClient(baseUrl);
    const org2Client = new TestApiClient(baseUrl);
    const anonClient = new TestApiClient(baseUrl);

    adminClient.accessToken = (await adminClient.post('/auth/login', { email: 'admin@kiet.edu', password: 'Password@123' })).data.data.accessToken;
    org1Client.accessToken = (await org1Client.post('/auth/login', { email: 'org1@kiet.edu', password: 'Password@123' })).data.data.accessToken;
    org2Client.accessToken = (await org2Client.post('/auth/login', { email: 'org2@kiet.edu', password: 'Password@123' })).data.data.accessToken;

    // 1. Admin creates venue
    const venueRes = await adminClient.post('/venues', {
      name: 'Main Block Auditorium',
      block: 'Block A',
      capacity: 150,
      amenities: ['Projector', 'AC']
    });
    assert.equal(venueRes.status, 201);
    const venueId = venueRes.data.data._id;

    // 2. Verify students cannot create proposals before promotion
    const futureStart = new Date(Date.now() + 72 * 3600 * 1000).toISOString();
    const futureEnd = new Date(Date.now() + 76 * 3600 * 1000).toISOString();
    const deadline = new Date(Date.now() + 48 * 3600 * 1000).toISOString();

    const forbiddenCreate = await org1Client.post('/events', {
      title: 'Unauthorized Event Proposal',
      description: 'Attempting to create event without Organizer role.',
      category: 'Technical',
      venueId,
      startDate: futureStart,
      endDate: futureEnd,
      registrationDeadline: deadline,
      maxCapacity: 50
    });
    assert.equal(forbiddenCreate.status, 403);

    // 3. Admin promotes both students to Organizer
    const org1User = await User.findOne({ email: 'org1@kiet.edu' });
    const org2User = await User.findOne({ email: 'org2@kiet.edu' });
    assert.equal((await adminClient.patch(`/admin/users/${org1User._id}/role`, { role: 'Organizer' })).status, 200);
    assert.equal((await adminClient.patch(`/admin/users/${org2User._id}/role`, { role: 'Organizer' })).status, 200);

    // 4. Capacity exceeding venue rejected
    const overCapRes = await org1Client.post('/events', {
      title: 'Oversized Workshop',
      description: 'Testing capacity exceeds venue seating validation rule.',
      category: 'Workshop',
      venueId,
      startDate: futureStart,
      endDate: futureEnd,
      registrationDeadline: deadline,
      maxCapacity: 200,
      isDraft: false
    });
    assert.equal(overCapRes.status, 400);

    // 5. Org1 creates a DRAFT proposal
    const draftRes = await org1Client.post('/events', {
      title: 'Cloud Architecture Bootcamp',
      description: 'Deep dive into distributed backend systems, microservices, and containers.',
      category: 'Workshop',
      department: 'CSE',
      venueId,
      startDate: futureStart,
      endDate: futureEnd,
      registrationDeadline: deadline,
      maxCapacity: 100,
      facultyCoordinatorName: 'Dr. Verma',
      facultyCoordinatorPhone: '9876543211',
      isDraft: true
    });
    assert.equal(draftRes.status, 201);
    const event1Id = draftRes.data.data._id;
    assert.equal(draftRes.data.data.status, 'DRAFT');

    // Public API hides DRAFT proposal (returns 404)
    assert.equal((await anonClient.get(`/events/${event1Id}`)).status, 404);
    // IDOR: Org2 cannot edit Org1's draft (403)
    assert.equal((await org2Client.put(`/events/${event1Id}`, { title: 'Hijacked Title' })).status, 403);

    // Org1 edits & submits DRAFT -> PENDING_APPROVAL
    assert.equal((await org1Client.put(`/events/${event1Id}`, { maxCapacity: 90 })).status, 200);
    assert.equal((await org1Client.patch(`/events/${event1Id}/submit`)).status, 200);

    // 6. Admin rejects without remarks -> 400; rejects with remarks -> 200
    assert.equal((await adminClient.patch(`/admin/proposals/${event1Id}/review`, { action: 'REJECTED', remarks: '  ' })).status, 400);
    assert.equal(
      (await adminClient.patch(`/admin/proposals/${event1Id}/review`, { action: 'REJECTED', remarks: 'Please clarify schedule.' })).status,
      200
    );

    // Org1 resubmits -> PENDING_APPROVAL
    const resubRes = await org1Client.put(`/events/${event1Id}/resubmit`, {
      description: 'Updated agenda including detailed lab exercises and cloud sandbox sessions.'
    });
    assert.equal(resubRes.status, 200);
    assert.equal(resubRes.data.data.status, 'PENDING_APPROVAL');

    // 7. Create a second overlapping pending proposal from Org2 for the EXACT SAME time slot!
    const prop2Res = await org2Client.post('/events', {
      title: 'Overlapping Robotics Expo',
      description: 'Autonomous robot showcase overlapping with Cloud Bootcamp time slot.',
      category: 'Technical',
      department: 'IT',
      venueId,
      startDate: futureStart,
      endDate: futureEnd,
      registrationDeadline: deadline,
      maxCapacity: 80,
      facultyCoordinatorName: 'Prof. Rao',
      facultyCoordinatorPhone: '9876543212',
      isDraft: false
    });
    assert.equal(prop2Res.status, 201);
    const event2Id = prop2Res.data.data._id;

    // 8. Concurrent Admin approval race! Strictly ONE succeeds (200), the other MUST fail (409)
    const [app1, app2] = await Promise.all([
      adminClient.patch(`/admin/proposals/${event1Id}/review`, { action: 'APPROVED', remarks: 'Approved' }),
      adminClient.patch(`/admin/proposals/${event2Id}/review`, { action: 'APPROVED', remarks: 'Approved' })
    ]);

    const appStatuses = [app1.status, app2.status].sort();
    assert.deepEqual(appStatuses, [200, 409], 'Concurrent overlapping venue approvals cannot both succeed');

    // Venue bookingVersion incremented by exactly 1
    const updatedVenue = await Venue.findById(venueId);
    assert.equal(updatedVenue.bookingVersion, 1);

    // Public directory now exposes the single approved event!
    const publicList = await anonClient.get('/events');
    assert.equal(publicList.status, 200);
    assert.equal(publicList.data.data.length, 1);
  });
});
