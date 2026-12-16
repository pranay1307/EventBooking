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
import { Venue } from '../../src/models/Venue.js';
import { Event } from '../../src/models/Event.js';
import { Registration } from '../../src/models/Registration.js';
import { Notification } from '../../src/models/Notification.js';
import { EmailDeliveryLog } from '../../src/models/EmailDeliveryLog.js';
import { ROLES, EVENT_STATUS } from '../../src/config/constants.js';

describe('API Integration: Atomic Recovery, Notifications, Completed Feedback, Dynamic Config & Suspension Tracking', () => {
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

  it('Enforces atomic password reset OTP consumption, completed-only feedback, notification pagination, dynamic config, and tracked suspension emails', async () => {
    const [admin, student1, student2, cancelledStudent] = await User.create([
      {
        fullName: 'Main Admin',
        email: 'admin@kiet.edu',
        password: 'Password@123',
        role: ROLES.ADMIN,
        department: 'Administration',
        phoneNumber: '9999999999',
        isEmailVerified: true
      },
      {
        fullName: 'Student One',
        email: 's1@kiet.edu',
        password: 'Password@123',
        role: ROLES.STUDENT,
        universityRollNo: '2100290100401',
        department: 'CSE',
        year: 3,
        section: 'A',
        phoneNumber: '9876543401',
        isEmailVerified: true
      },
      {
        fullName: 'Student Two',
        email: 's2@kiet.edu',
        password: 'Password@123',
        role: ROLES.STUDENT,
        universityRollNo: '2100290100402',
        department: 'IT',
        year: 3,
        section: 'B',
        phoneNumber: '9876543402',
        isEmailVerified: true
      },
      {
        fullName: 'Cancelled Student',
        email: 's3@kiet.edu',
        password: 'Password@123',
        role: ROLES.STUDENT,
        universityRollNo: '2100290100403',
        department: 'ECE',
        year: 2,
        section: 'A',
        phoneNumber: '9876543403',
        isEmailVerified: true
      }
    ]);

    const adminClient = new TestApiClient(baseUrl);
    const s1Client = new TestApiClient(baseUrl);
    const s2Client = new TestApiClient(baseUrl);

    adminClient.accessToken = (await adminClient.post('/auth/login', { email: 'admin@kiet.edu', password: 'Password@123' })).data.data.accessToken;
    s1Client.accessToken = (await s1Client.post('/auth/login', { email: 's1@kiet.edu', password: 'Password@123' })).data.data.accessToken;
    s2Client.accessToken = (await s2Client.post('/auth/login', { email: 's2@kiet.edu', password: 'Password@123' })).data.data.accessToken;

    // 1. Atomic Password Recovery Concurrency (GC-008)
    await s1Client.post('/auth/forgot-password', { email: student1.email });
    const resetOtp = extractPasswordResetOtpForEmail(student1.email);
    assert.ok(resetOtp);

    const concurrentVerify = await Promise.all([
      s1Client.post('/auth/verify-reset-otp', { email: student1.email, otp: resetOtp }),
      s1Client.post('/auth/verify-reset-otp', { email: student1.email, otp: resetOtp })
    ]);
    const verifyStatuses = concurrentVerify.map((r) => r.status).sort();
    assert.equal(verifyStatuses[0], 200);
    assert.notEqual(verifyStatuses[1], 200);

    const winnerVerify = concurrentVerify.find((r) => r.status === 200);
    const resetAuthToken = winnerVerify.data.resetAuthToken;

    const concurrentReset = await Promise.all([
      s1Client.post('/auth/reset-password', { email: student1.email, resetAuthToken, newPassword: 'NewStrongPassword@9' }),
      s1Client.post('/auth/reset-password', { email: student1.email, resetAuthToken, newPassword: 'NewStrongPassword@9' })
    ]);
    assert.deepEqual(concurrentReset.map((r) => r.status).sort(), [200, 400]);

    // Existing s1 token revoked after password reset -> re-login
    assert.equal((await s1Client.get('/users/profile')).status, 401);
    s1Client.accessToken = (await s1Client.post('/auth/login', { email: student1.email, password: 'NewStrongPassword@9' })).data.data.accessToken;

    // 2. Announcements include REGISTERED + ATTENDED, exclude CANCELLED & Notification Pagination (GC-013)
    const venue = await Venue.create({ name: 'Main Auditorium', block: 'Block A', capacity: 200 });
    const ongoingEvent = await Event.create({
      title: 'Ongoing Tech Symposium',
      slug: 'ongoing-tech-symposium',
      description: 'Ongoing event testing announcements and feedback timing.',
      category: 'Technical',
      department: 'CSE',
      venueRef: venue._id,
      organizerRef: admin._id,
      startDate: new Date(Date.now() - 3600 * 1000),
      endDate: new Date(Date.now() + 3600 * 1000), // Still ongoing!
      registrationDeadline: new Date(Date.now() - 7200 * 1000),
      maxCapacity: 100,
      status: EVENT_STATUS.ONGOING
    });

    await Registration.create([
      { eventId: ongoingEvent._id, studentId: student1._id, ticketNumber: 'EVN-101', qrVerificationHash: 'h1', status: 'ATTENDED' },
      { eventId: ongoingEvent._id, studentId: student2._id, ticketNumber: 'EVN-102', qrVerificationHash: 'h2', status: 'REGISTERED' },
      { eventId: ongoingEvent._id, studentId: cancelledStudent._id, ticketNumber: 'EVN-103', qrVerificationHash: 'h3', status: 'CANCELLED' }
    ]);

    const announceRes = await adminClient.post(`/events/${ongoingEvent._id}/announcements`, {
      title: 'Room Update',
      message: 'Session resumes in Hall A at 2 PM.'
    });
    assert.equal(announceRes.status, 200);
    assert.equal(announceRes.data.recipientCount, 2); // ATTENDED + REGISTERED only, CANCELLED excluded!

    const s1Notifs = await s1Client.get('/notifications?filter=UNREAD&page=1&limit=10');
    assert.equal(s1Notifs.status, 200);
    assert.ok(s1Notifs.data.data.unreadCount >= 1);

    // Student 2 cannot mark Student 1's notification read
    const s1NotifId = s1Notifs.data.data.notifications[0]._id;
    assert.equal((await s2Client.patch(`/notifications/${s1NotifId}/read`)).status, 404);

    // Mark all read works
    assert.equal((await s1Client.patch('/notifications/read-all')).status, 200);
    const s1AfterReadAll = await s1Client.get('/notifications?filter=UNREAD');
    assert.equal(s1AfterReadAll.data.data.unreadCount, 0);

    // 3. Completed-Event Feedback Eligibility (GC-014)
    const ongoingFeedback = await s1Client.post(`/feedback/events/${ongoingEvent._id}`, {
      rating: 5,
      comment: 'Great!'
    });
    assert.equal(ongoingFeedback.status, 400); // Rejected while ongoing!

    ongoingEvent.status = EVENT_STATUS.COMPLETED;
    ongoingEvent.endDate = new Date(Date.now() - 1000);
    await ongoingEvent.save();

    const completedFeedback = await s1Client.post(`/feedback/events/${ongoingEvent._id}`, {
      rating: 5,
      comment: 'Well organized workshop!'
    });
    assert.equal(completedFeedback.status, 201);

    // Duplicate feedback rejected (409); non-attendee rejected (403)
    assert.equal((await s1Client.post(`/feedback/events/${ongoingEvent._id}`, { rating: 4 })).status, 409);
    assert.equal((await s2Client.post(`/feedback/events/${ongoingEvent._id}`, { rating: 4 })).status, 403);

    // 4. Dynamic Campus Configuration (GC-016)
    const cfgUpdate = await adminClient.put('/admin/config', {
      departments: ['CSE', 'AI & DS'],
      courses: ['B.Tech', 'M.Tech', 'B.Sc'],
      academicYears: [1, 2, 3, 4, 5],
      eventCategories: ['Technical', 'Robotics'],
      ticketPrefix: 'NEST'
    });
    assert.equal(cfgUpdate.status, 200);

    // Create event with newly added dynamic category & department (was impossible with old static enum!)
    const dynamicEventRes = await adminClient.post('/events', {
      title: 'Dynamic Robotics Challenge',
      description: 'Testing dynamically added event category and department.',
      category: 'Robotics',
      department: 'AI & DS',
      venueId: venue._id,
      startDate: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
      endDate: new Date(Date.now() + 28 * 3600 * 1000).toISOString(),
      registrationDeadline: new Date(Date.now() + 12 * 3600 * 1000).toISOString(),
      maxCapacity: 50,
      isDraft: false
    });
    assert.equal(dynamicEventRes.status, 201);

    // 5. Last-Admin Protection & Tracked Suspension/Reactivation Email Delivery (GC-017)
    const lastAdminSusp = await adminClient.patch(`/admin/users/${admin._id}/status`, {
      isActive: false,
      reason: 'Attempt to suspend last admin'
    });
    assert.equal(lastAdminSusp.status, 400);

    const suspS2 = await adminClient.patch(`/admin/users/${student2._id}/status`, {
      isActive: false,
      reason: 'Code of conduct suspension'
    });
    assert.equal(suspS2.status, 200);
    assert.equal(suspS2.data.data.emailDeliveryStatus, 'SENT');

    const reactivateS2 = await adminClient.patch(`/admin/users/${student2._id}/status`, { isActive: true });
    assert.equal(reactivateS2.status, 200);
    assert.equal(reactivateS2.data.data.emailDeliveryStatus, 'SENT');

    const logsCount = await EmailDeliveryLog.countDocuments({
      recipientUserId: student2._id,
      emailType: { $in: ['ACCOUNT_SUSPENDED', 'ACCOUNT_REACTIVATED'] },
      status: 'SENT'
    });
    assert.equal(logsCount, 2);

    const announcementLogsCount = await EmailDeliveryLog.countDocuments({
      recipientUserId: student2._id,
      emailType: 'ANNOUNCEMENT',
      status: 'SENT'
    });
    assert.equal(announcementLogsCount, 1);
  });
});
