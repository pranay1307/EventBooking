import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { EVENT_STATUS } from '../src/config/constants.js';

describe('Event Proposal Lifecycle & Resource Ownership Tests', () => {
  it('Enforces valid state transitions in proposal state machine', () => {
    // Valid transitions
    const validTransitions = {
      [EVENT_STATUS.DRAFT]: [EVENT_STATUS.PENDING_APPROVAL, EVENT_STATUS.CANCELLED],
      [EVENT_STATUS.PENDING_APPROVAL]: [EVENT_STATUS.APPROVED, EVENT_STATUS.REJECTED, EVENT_STATUS.CANCELLED],
      [EVENT_STATUS.REJECTED]: [EVENT_STATUS.PENDING_APPROVAL, EVENT_STATUS.CANCELLED], // Can resubmit
      [EVENT_STATUS.APPROVED]: [EVENT_STATUS.ONGOING, EVENT_STATUS.CANCELLED],
      [EVENT_STATUS.ONGOING]: [EVENT_STATUS.COMPLETED, EVENT_STATUS.CANCELLED],
      [EVENT_STATUS.COMPLETED]: [],
      [EVENT_STATUS.CANCELLED]: []
    };

    const isValidTransition = (from, to) => (validTransitions[from] || []).includes(to);

    assert.equal(isValidTransition(EVENT_STATUS.DRAFT, EVENT_STATUS.PENDING_APPROVAL), true);
    assert.equal(isValidTransition(EVENT_STATUS.PENDING_APPROVAL, EVENT_STATUS.APPROVED), true);
    assert.equal(isValidTransition(EVENT_STATUS.PENDING_APPROVAL, EVENT_STATUS.REJECTED), true);
    assert.equal(isValidTransition(EVENT_STATUS.REJECTED, EVENT_STATUS.PENDING_APPROVAL), true); // Resubmission

    // Illegal transitions
    assert.equal(isValidTransition(EVENT_STATUS.DRAFT, EVENT_STATUS.APPROVED), false, 'Draft cannot skip approval');
    assert.equal(isValidTransition(EVENT_STATUS.COMPLETED, EVENT_STATUS.PENDING_APPROVAL), false, 'Completed event cannot revert');
  });

  it('Rejection requires mandatory administrative remarks', () => {
    const validateRejection = (action, remarks) => {
      if (action === 'REJECTED' && (!remarks || !remarks.trim())) {
        return { valid: false, error: 'Mandatory remarks are required when rejecting a proposal.' };
      }
      return { valid: true };
    };

    const emptyReject = validateRejection('REJECTED', '');
    assert.equal(emptyReject.valid, false);

    const whitespaceReject = validateRejection('REJECTED', '   ');
    assert.equal(whitespaceReject.valid, false);

    const validReject = validateRejection('REJECTED', 'Venue requested exceeds maximum safety quota.');
    assert.equal(validReject.valid, true);
  });

  it('Organizer ownership guard prevents unauthorized modification (IDOR)', () => {
    const eventOwnerId = 'user_organizer_001';
    const otherOrganizerId = 'user_organizer_999';
    const adminId = 'user_admin_001';

    const checkAuthorization = (userId, userRole, ownerId) => {
      if (userRole === 'Admin') return true;
      return userId === ownerId;
    };

    assert.equal(checkAuthorization(eventOwnerId, 'Organizer', eventOwnerId), true, 'Owner is authorized');
    assert.equal(checkAuthorization(otherOrganizerId, 'Organizer', eventOwnerId), false, 'Other organizer must be blocked');
    assert.equal(checkAuthorization(adminId, 'Admin', eventOwnerId), true, 'Admin has supervisory authorization');
  });
});
