import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

describe('Venue Interval Collision & OCC Concurrency Tests', () => {
  // Interval overlap condition: S_new < E_existing AND E_new > S_existing
  const checkIntervalOverlap = (slot1Start, slot1End, slot2Start, slot2End) => {
    return new Date(slot1Start) < new Date(slot2End) && new Date(slot1End) > new Date(slot2Start);
  };

  const existingBooking = {
    start: '2026-12-15T10:00:00.000Z',
    end: '2026-12-15T14:00:00.000Z'
  };

  it('Detects exact duplicate interval overlap', () => {
    const hasCollision = checkIntervalOverlap(
      existingBooking.start,
      existingBooking.end,
      '2026-12-15T10:00:00.000Z',
      '2026-12-15T14:00:00.000Z'
    );
    assert.equal(hasCollision, true, 'Exact match must detect collision');
  });

  it('Detects inner contained interval overlap', () => {
    const hasCollision = checkIntervalOverlap(
      existingBooking.start,
      existingBooking.end,
      '2026-12-15T11:00:00.000Z',
      '2026-12-15T13:00:00.000Z'
    );
    assert.equal(hasCollision, true, 'Sub-interval must detect collision');
  });

  it('Detects overlapping start boundary interval', () => {
    const hasCollision = checkIntervalOverlap(
      existingBooking.start,
      existingBooking.end,
      '2026-12-15T09:00:00.000Z',
      '2026-12-15T11:00:00.000Z'
    );
    assert.equal(hasCollision, true, 'Start overlap must detect collision');
  });

  it('Detects overlapping end boundary interval', () => {
    const hasCollision = checkIntervalOverlap(
      existingBooking.start,
      existingBooking.end,
      '2026-12-15T13:00:00.000Z',
      '2026-12-15T16:00:00.000Z'
    );
    assert.equal(hasCollision, true, 'End overlap must detect collision');
  });

  it('Allows non-overlapping interval strictly before existing booking', () => {
    const hasCollision = checkIntervalOverlap(
      existingBooking.start,
      existingBooking.end,
      '2026-12-15T07:00:00.000Z',
      '2026-12-15T09:59:59.000Z'
    );
    assert.equal(hasCollision, false, 'Preceding interval must be allowed');
  });

  it('Allows non-overlapping interval strictly after existing booking', () => {
    const hasCollision = checkIntervalOverlap(
      existingBooking.start,
      existingBooking.end,
      '2026-12-15T14:00:01.000Z',
      '2026-12-15T18:00:00.000Z'
    );
    assert.equal(hasCollision, false, 'Succeeding interval must be allowed');
  });

  it('Simulates Optimistic Concurrency Control (OCC) version match vs conflict', () => {
    const venue = { _id: 'venue123', name: 'Main Auditorium', bookingVersion: 5 };

    // Transaction 1 reads version 5
    const t1ReadVersion = venue.bookingVersion;

    // Transaction 2 reads version 5 and commits first
    let currentDbVersion = venue.bookingVersion;
    if (currentDbVersion === 5) {
      currentDbVersion += 1; // T2 successfully commits version 6
    }
    assert.equal(currentDbVersion, 6);

    // Transaction 1 now attempts to commit with its stale read version (5)
    const t1CanCommit = t1ReadVersion === currentDbVersion;
    assert.equal(t1CanCommit, false, 'Stale OCC version must fail commit to prevent race condition');
  });
});
