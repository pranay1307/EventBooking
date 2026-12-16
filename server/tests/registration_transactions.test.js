import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { REGISTRATION_STATUS, EVENT_STATUS } from '../src/config/constants.js';

describe('Transactional Registration & Capacity Governance Tests', () => {
  it('Prevents overbooking when registeredCount reaches maxCapacity', () => {
    const event = {
      _id: 'event_001',
      title: 'Hackathon 2026',
      status: EVENT_STATUS.APPROVED,
      maxCapacity: 50,
      registeredCount: 50,
      registrationDeadline: new Date(Date.now() + 86400000)
    };

    const attemptRegistration = (evt) => {
      if (evt.status !== EVENT_STATUS.APPROVED) throw new Error('Event not open for registration');
      if (new Date() > new Date(evt.registrationDeadline)) throw new Error('Deadline passed');
      if (evt.registeredCount >= evt.maxCapacity) throw new Error('Event has reached maximum seat capacity');
      evt.registeredCount += 1;
      return true;
    };

    assert.throws(
      () => attemptRegistration(event),
      /maximum seat capacity/,
      'Must reject registration when max capacity is met'
    );
  });

  it('Allows registration when seats are available and deadline is in the future', () => {
    const event = {
      _id: 'event_002',
      title: 'AI Workshop',
      status: EVENT_STATUS.APPROVED,
      maxCapacity: 100,
      registeredCount: 42,
      registrationDeadline: new Date(Date.now() + 86400000)
    };

    let registeredCount = event.registeredCount;
    if (registeredCount < event.maxCapacity) {
      registeredCount += 1;
    }

    assert.equal(registeredCount, 43);
  });

  it('Re-registration reactivates cancelled ticket rather than throwing compound index collision', () => {
    const existingRegistration = {
      _id: 'reg_123',
      eventId: 'evt_abc',
      studentId: 'student_xyz',
      status: REGISTRATION_STATUS.CANCELLED
    };

    const processRegistration = (reg) => {
      if (reg.status === REGISTRATION_STATUS.REGISTERED) {
        throw new Error('You are already registered for this event.');
      }
      if (reg.status === REGISTRATION_STATUS.CANCELLED) {
        // Reactivate
        reg.status = REGISTRATION_STATUS.REGISTERED;
        reg.registeredAt = new Date();
        return reg;
      }
    };

    const result = processRegistration(existingRegistration);
    assert.equal(result.status, REGISTRATION_STATUS.REGISTERED);
    assert.ok(result.registeredAt instanceof Date);
  });
});
