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
import { Venue } from '../../src/models/Venue.js';
import { Event } from '../../src/models/Event.js';
import { MediaAsset } from '../../src/models/MediaAsset.js';
import { setTestCloudinaryHandlers, clearTestCloudinaryHandlers } from '../../src/services/cloudinaryService.js';
import { ROLES, EVENT_STATUS } from '../../src/config/constants.js';

// Valid 16x16 PNG binary buffer (signature + IHDR chunk)
const createValidPngBuffer = (width = 64, height = 64) => {
  const buf = Buffer.alloc(33);
  // PNG signature
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(buf, 0);
  // IHDR length (13) + "IHDR"
  buf.writeUInt32BE(13, 8);
  buf.write('IHDR', 12, 'ascii');
  buf.writeUInt32BE(width, 16);
  buf.writeUInt32BE(height, 20);
  buf[24] = 8; // bit depth
  buf[25] = 2; // color type
  return buf;
};

describe('API Integration: Cloudinary Media Ownership, Validation & Reference Protection (GC-001, GC-010)', () => {
  let baseUrl;
  const destroyedIds = [];
  let uploadSeq = 0;

  before(async () => {
    ({ baseUrl } = await startTestServerAndDb());
    await MediaAsset.syncIndexes();
  });

  beforeEach(async () => {
    await cleanTestDatabase();
    destroyedIds.length = 0;
    uploadSeq = 0;
    setTestCloudinaryHandlers({
      upload: async (buffer, opts) => {
        uploadSeq += 1;
        const publicId = `${opts.folder}/asset_${uploadSeq}`;
        return {
          url: `https://res.cloudinary.com/demo/image/upload/${publicId}.png`,
          secureUrl: `https://res.cloudinary.com/demo/image/upload/${publicId}.png`,
          publicId,
          format: opts.decoded?.format || 'png',
          width: opts.decoded?.width || 64,
          height: opts.decoded?.height || 64,
          bytes: buffer.length
        };
      },
      destroy: async (publicId) => {
        destroyedIds.push(publicId);
        return { result: 'ok' };
      }
    });
  });

  after(async () => {
    clearTestCloudinaryHandlers();
    await stopTestServerAndDb();
  });

  const uploadFile = async ({ client, path, fieldName, filename, mimeType, buffer }) => {
    const form = new FormData();
    form.append(fieldName, new Blob([buffer], { type: mimeType }), filename);

    const res = await fetch(`${baseUrl}${path}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${client.accessToken}`,
        'X-Client-App': 'EventNest',
        'X-Requested-With': 'XMLHttpRequest'
      },
      body: form
    });
    const data = await res.json();
    return { status: res.status, data };
  };

  it('Enforces image content validation, ownership checks, reference protection, and safe media replacement', async () => {
    const [admin, orgA, orgB, volunteer] = await User.create([
      {
        fullName: 'Admin User',
        email: 'admin@kiet.edu',
        password: 'Password@123',
        role: ROLES.ADMIN,
        department: 'Administration',
        phoneNumber: '9999999999',
        isEmailVerified: true
      },
      {
        fullName: 'Organizer A',
        email: 'orga@kiet.edu',
        password: 'Password@123',
        role: ROLES.ORGANIZER,
        universityRollNo: '2100290100301',
        department: 'CSE',
        year: 3,
        section: 'A',
        phoneNumber: '9876543301',
        isEmailVerified: true
      },
      {
        fullName: 'Organizer B',
        email: 'orgb@kiet.edu',
        password: 'Password@123',
        role: ROLES.ORGANIZER,
        universityRollNo: '2100290100302',
        department: 'IT',
        year: 3,
        section: 'B',
        phoneNumber: '9876543302',
        isEmailVerified: true
      },
      {
        fullName: 'Volunteer User',
        email: 'vol@kiet.edu',
        password: 'Password@123',
        role: ROLES.STUDENT,
        universityRollNo: '2100290100303',
        department: 'CSE',
        year: 2,
        section: 'A',
        phoneNumber: '9876543303',
        isEmailVerified: true
      }
    ]);

    const adminClient = new TestApiClient(baseUrl);
    const orgAClient = new TestApiClient(baseUrl);
    const orgBClient = new TestApiClient(baseUrl);
    const volClient = new TestApiClient(baseUrl);

    adminClient.accessToken = (await adminClient.post('/auth/login', { email: 'admin@kiet.edu', password: 'Password@123' })).data.data.accessToken;
    orgAClient.accessToken = (await orgAClient.post('/auth/login', { email: 'orga@kiet.edu', password: 'Password@123' })).data.data.accessToken;
    orgBClient.accessToken = (await orgBClient.post('/auth/login', { email: 'orgb@kiet.edu', password: 'Password@123' })).data.data.accessToken;
    volClient.accessToken = (await volClient.post('/auth/login', { email: 'vol@kiet.edu', password: 'Password@123' })).data.data.accessToken;

    const venue = await Venue.create({ name: 'Media Hall', block: 'Block B', capacity: 100 });
    const clubB = await Club.create({
      name: 'Club B',
      slug: 'club-b',
      description: 'Club B owned by Admin/Org B.',
      heads: [orgB._id],
      createdBy: admin._id
    });

    // 1. Disguised non-image payload rejected by magic-byte check
    const fakePng = await uploadFile({
      client: orgAClient,
      path: '/media/upload?type=poster',
      fieldName: 'image',
      filename: 'malware.png',
      mimeType: 'image/png',
      buffer: Buffer.from('<script>alert(1)</script> not a real png file')
    });
    assert.equal(fakePng.status, 400);

    // 2. Volunteer cannot upload media (403)
    const volUpload = await uploadFile({
      client: volClient,
      path: '/media/upload?type=poster',
      fieldName: 'image',
      filename: 'valid.png',
      mimeType: 'image/png',
      buffer: createValidPngBuffer(100, 100)
    });
    assert.equal(volUpload.status, 403);

    // 3. Organizer A cannot upload campus-logo (403) or Club B logo (403)
    const campusLogoAttempt = await uploadFile({
      client: orgAClient,
      path: '/media/upload?type=campus-logo',
      fieldName: 'image',
      filename: 'logo.png',
      mimeType: 'image/png',
      buffer: createValidPngBuffer(64, 64)
    });
    assert.equal(campusLogoAttempt.status, 403);

    const clubBLogoAttempt = await uploadFile({
      client: orgAClient,
      path: `/media/upload?type=club-logo&clubId=${clubB._id}`,
      fieldName: 'image',
      filename: 'clubb.png',
      mimeType: 'image/png',
      buffer: createValidPngBuffer(64, 64)
    });
    assert.equal(clubBLogoAttempt.status, 403);

    // 4. Organizer A uploads valid poster & attaches to Event A
    const uploadPoster1 = await uploadFile({
      client: orgAClient,
      path: '/media/upload?type=poster',
      fieldName: 'image',
      filename: 'poster1.png',
      mimeType: 'image/png',
      buffer: createValidPngBuffer(800, 600)
    });
    assert.equal(uploadPoster1.status, 200);
    const poster1Url = uploadPoster1.data.data.url;
    const poster1Id = uploadPoster1.data.data.publicId;

    const eventARes = await orgAClient.post('/events', {
      title: 'Media Managed Event',
      description: 'Event created with validated Cloudinary poster asset.',
      category: 'Technical',
      venueId: venue._id,
      posterUrl: poster1Url,
      posterPublicId: poster1Id,
      startDate: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
      endDate: new Date(Date.now() + 26 * 3600 * 1000).toISOString(),
      registrationDeadline: new Date(Date.now() + 12 * 3600 * 1000).toISOString(),
      maxCapacity: 50,
      isDraft: true
    });
    assert.equal(eventARes.status, 201);
    const eventAId = eventARes.data.data._id;

    // 5. Organizer B cannot delete Organizer A's poster (403) & cannot claim Organizer A's publicId (403)
    const orgBDeleteAttempt = await orgBClient.request('DELETE', '/media', {
      body: { publicId: poster1Id }
    });
    assert.equal(orgBDeleteAttempt.status, 403);
    assert.equal(destroyedIds.length, 0);

    const orgBClaimAttempt = await orgBClient.post('/events', {
      title: 'Claiming Foreign Asset',
      description: 'Attempting to attach another organizer publicId.',
      category: 'Technical',
      venueId: venue._id,
      posterUrl: poster1Url,
      posterPublicId: poster1Id,
      isDraft: true
    });
    assert.equal(orgBClaimAttempt.status, 403);

    // 6. Referenced asset cannot be directly deleted even by owner (409)
    const refDeleteAttempt = await orgAClient.request('DELETE', '/media', {
      body: { publicId: poster1Id }
    });
    assert.equal(refDeleteAttempt.status, 409);
    assert.equal(destroyedIds.length, 0);

    // 7. Arbitrary unknown publicId deletion rejected (404)
    const unknownDelete = await adminClient.request('DELETE', '/media', {
      body: { publicId: 'arbitrary/external_asset_999' }
    });
    assert.equal(unknownDelete.status, 404);
    assert.equal(destroyedIds.length, 0);

    // 8. Organizer A replaces Event A poster -> DB updates & old poster1Id is safely cleaned up!
    const uploadPoster2 = await uploadFile({
      client: orgAClient,
      path: `/media/upload?type=poster&eventId=${eventAId}`,
      fieldName: 'image',
      filename: 'poster2.png',
      mimeType: 'image/png',
      buffer: createValidPngBuffer(800, 600)
    });
    assert.equal(uploadPoster2.status, 200);
    const poster2Url = uploadPoster2.data.data.url;
    const poster2Id = uploadPoster2.data.data.publicId;

    const replaceRes = await orgAClient.patch(`/events/${eventAId}/media`, {
      posterUrl: poster2Url,
      posterPublicId: poster2Id
    });
    assert.equal(replaceRes.status, 200);
    assert.equal(replaceRes.data.data.posterUrl, poster2Url);
    assert.ok(destroyedIds.includes(poster1Id));
  });
});
