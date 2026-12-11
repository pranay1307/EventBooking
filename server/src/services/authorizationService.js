import mongoose from 'mongoose';
import { Club } from '../models/Club.js';
import { ClubMembership } from '../models/ClubMembership.js';
import { Event } from '../models/Event.js';
import { ROLES, EVENT_STATUS } from '../config/constants.js';
import { AppError } from '../utils/appError.js';

export const ROLE_DEFAULT_PERMISSIONS = Object.freeze({
  CLUB_HEAD: [
    'CREATE_EVENT',
    'EDIT_EVENT',
    'SUBMIT_EVENT',
    'CANCEL_EVENT',
    'MANAGE_MEDIA',
    'VIEW_ROSTER',
    'EXPORT_CSV',
    'SCAN_ATTENDANCE',
    'SEND_ANNOUNCEMENTS',
    'VIEW_ANALYTICS',
    'VIEW_UNPUBLISHED',
    'MANAGE_MEMBERS',
    'MANAGE_CLUB',
    'MANAGE_TEAM'
  ],
  ORGANIZER: [
    'CREATE_EVENT',
    'EDIT_EVENT',
    'SUBMIT_EVENT',
    'CANCEL_EVENT',
    'MANAGE_MEDIA',
    'VIEW_ROSTER',
    'EXPORT_CSV',
    'SCAN_ATTENDANCE',
    'SEND_ANNOUNCEMENTS',
    'VIEW_ANALYTICS',
    'VIEW_UNPUBLISHED',
    'MANAGE_TEAM'
  ],
  TEMP_ORGANIZER: [
    'EDIT_EVENT',
    'SUBMIT_EVENT',
    'MANAGE_MEDIA',
    'VIEW_ROSTER',
    'SCAN_ATTENDANCE',
    'SEND_ANNOUNCEMENTS',
    'VIEW_ANALYTICS',
    'VIEW_UNPUBLISHED'
  ],
  VOLUNTEER: ['SCAN_ATTENDANCE']
});

// Maximum grantable permissions per role (prevents a volunteer from being granted admin/club-head privileges)
const MAX_GRANTABLE_PERMISSIONS = Object.freeze({
  CLUB_HEAD: new Set(ROLE_DEFAULT_PERMISSIONS.CLUB_HEAD),
  ORGANIZER: new Set(ROLE_DEFAULT_PERMISSIONS.ORGANIZER),
  TEMP_ORGANIZER: new Set([
    ...ROLE_DEFAULT_PERMISSIONS.TEMP_ORGANIZER,
    'EXPORT_CSV'
  ]),
  VOLUNTEER: new Set(['SCAN_ATTENDANCE', 'VIEW_ROSTER', 'EXPORT_CSV'])
});

export const isClubActiveAndUnexpired = (club, now = new Date()) => {
  if (!club) return false;
  if (club.status !== 'ACTIVE') return false;
  if (club.validUntil && new Date(club.validUntil) <= now) return false;
  return true;
};

export const isMembershipActiveAndUnexpired = (membership, now = new Date()) => {
  if (!membership) return false;
  if (membership.status !== 'ACTIVE') return false;
  if (membership.expiresAt && new Date(membership.expiresAt) <= now) return false;
  return true;
};

export const isAssignmentActiveAndUnexpired = (assignment, now = new Date()) => {
  if (!assignment) return false;
  if (assignment.status !== 'ACTIVE') return false;
  if (assignment.expiresAt && new Date(assignment.expiresAt) <= now) return false;
  return true;
};

export const getEffectivePermissions = (role, explicitPermissions) => {
  const defaults = ROLE_DEFAULT_PERMISSIONS[role] || [];
  if (!Array.isArray(explicitPermissions) || explicitPermissions.length === 0) {
    return new Set(defaults);
  }
  const allowedMax = MAX_GRANTABLE_PERMISSIONS[role] || new Set(defaults);
  return new Set(explicitPermissions.filter((p) => allowedMax.has(p)));
};

/**
 * Compute all dynamic, real-time capabilities for an authenticated user (GC-006)
 */
export const getUserCapabilities = async (user) => {
  const now = new Date();
  if (!user || !user.isActive) {
    return {
      institutionalRole: user?.role || ROLES.STUDENT,
      isAdmin: false,
      canAccessStudentPortal: false,
      canAccessOrganizerPortal: false,
      canAccessClubHeadPortal: false,
      canAccessScanner: false,
      canAccessAdminPortal: false,
      authorizedDashboards: [],
      headedClubIds: [],
      organizedClubIds: [],
      volunteerClubIds: [],
      clubMemberships: [],
      eventAssignments: []
    };
  }

  const userId = user._id;
  const [memberships, headedClubs, assignedEventsDocs] = await Promise.all([
    ClubMembership.find({ userId, status: 'ACTIVE' }).populate('clubId', 'name slug organizationType status validUntil logoUrl'),
    Club.find({ heads: userId, status: 'ACTIVE' }).select('name slug organizationType status validUntil logoUrl'),
    Event.find({
      'teamAssignments': {
        $elemMatch: {
          userId,
          status: 'ACTIVE'
        }
      }
    }).select('title status clubRef teamAssignments startDate endDate')
  ]);

  const headedClubSet = new Set();
  const organizedClubSet = new Set();
  const volunteerClubSet = new Set();
  const activeClubMemberships = [];

  for (const c of headedClubs) {
    if (isClubActiveAndUnexpired(c, now)) {
      headedClubSet.add(c._id.toString());
    }
  }

  for (const m of memberships) {
    const club = m.clubId;
    if (!club || !isClubActiveAndUnexpired(club, now) || !isMembershipActiveAndUnexpired(m, now)) {
      continue;
    }

    const clubIdStr = club._id.toString();
    if (m.role === 'CLUB_HEAD') {
      headedClubSet.add(clubIdStr);
      organizedClubSet.add(clubIdStr);
    } else if (m.role === 'ORGANIZER' || m.role === 'TEMP_ORGANIZER') {
      organizedClubSet.add(clubIdStr);
    } else if (m.role === 'VOLUNTEER') {
      volunteerClubSet.add(clubIdStr);
    }

    activeClubMemberships.push({
      membershipId: m._id,
      clubId: clubIdStr,
      clubName: club.name,
      clubSlug: club.slug,
      organizationType: club.organizationType,
      logoUrl: club.logoUrl || '',
      role: m.role,
      designation: m.designation,
      permissions: Array.from(getEffectivePermissions(m.role, m.permissions)),
      assignedEvents: (m.assignedEvents || []).map((id) => id.toString()),
      expiresAt: m.expiresAt || null
    });
  }

  // Ensure headed clubs without an explicit membership doc are also represented
  for (const c of headedClubs) {
    const cid = c._id.toString();
    if (isClubActiveAndUnexpired(c, now) && !activeClubMemberships.some((m) => m.clubId === cid && m.role === 'CLUB_HEAD')) {
      activeClubMemberships.push({
        membershipId: null,
        clubId: cid,
        clubName: c.name,
        clubSlug: c.slug,
        organizationType: c.organizationType,
        logoUrl: c.logoUrl || '',
        role: 'CLUB_HEAD',
        designation: 'Club Head',
        permissions: ROLE_DEFAULT_PERMISSIONS.CLUB_HEAD,
        assignedEvents: [],
        expiresAt: c.validUntil || null
      });
    }
  }

  const activeEventAssignments = [];
  let hasTempEventOrganizer = false;
  let hasEventVolunteer = false;

  for (const evt of assignedEventsDocs) {
    const match = (evt.teamAssignments || []).find(
      (a) => a.userId?.toString() === userId.toString() && isAssignmentActiveAndUnexpired(a, now)
    );
    if (!match) continue;

    if (match.role === 'TEMP_ORGANIZER') hasTempEventOrganizer = true;
    if (match.role === 'VOLUNTEER') hasEventVolunteer = true;

    activeEventAssignments.push({
      eventId: evt._id.toString(),
      eventTitle: evt.title,
      role: match.role,
      designation: match.designation || '',
      permissions: Array.from(getEffectivePermissions(match.role, match.permissions)),
      expiresAt: match.expiresAt || null
    });
  }

  const isAdmin = user.role === ROLES.ADMIN;
  const isLegacyOrganizer = user.role === ROLES.ORGANIZER;

  const canAccessAdminPortal = isAdmin;
  const canAccessClubHeadPortal = isAdmin || headedClubSet.size > 0;
  const canAccessOrganizerPortal =
    isAdmin ||
    isLegacyOrganizer ||
    headedClubSet.size > 0 ||
    organizedClubSet.size > 0 ||
    hasTempEventOrganizer;
  const canAccessScanner =
    canAccessOrganizerPortal ||
    volunteerClubSet.size > 0 ||
    hasEventVolunteer;
  // Preserve Student capabilities for eligible users even when holding organizing roles
  const canAccessStudentPortal = true;

  const authorizedDashboards = ['/student/dashboard'];
  if (canAccessOrganizerPortal) authorizedDashboards.push('/organizer/dashboard');
  if (canAccessClubHeadPortal) {
    authorizedDashboards.push('/club-head/dashboard');
    authorizedDashboards.push('/organizer/clubs');
  }
  if (canAccessScanner && !canAccessOrganizerPortal) {
    authorizedDashboards.push('/organizer/scanner');
  }
  if (canAccessAdminPortal) authorizedDashboards.push('/admin/dashboard');

  return {
    institutionalRole: user.role,
    isAdmin,
    canAccessStudentPortal,
    canAccessOrganizerPortal,
    canAccessClubHeadPortal,
    canAccessScanner,
    canAccessAdminPortal,
    authorizedDashboards,
    headedClubIds: Array.from(headedClubSet),
    organizedClubIds: Array.from(organizedClubSet),
    volunteerClubIds: Array.from(volunteerClubSet),
    clubMemberships: activeClubMemberships,
    eventAssignments: activeEventAssignments
  };
};

/**
 * Validates whether a user can manage a specific Club (Admin or active unexpired Club Head)
 */
export const authorizeClubManagement = async (user, clubOrId) => {
  const club = typeof clubOrId === 'object' && clubOrId?._id ? clubOrId : await Club.findById(clubOrId);
  if (!club) {
    throw new AppError('Club or organizing team not found.', 404);
  }

  if (user.role === ROLES.ADMIN) {
    return club;
  }

  const now = new Date();
  if (!isClubActiveAndUnexpired(club, now)) {
    throw new AppError('Forbidden: This club or temporary team is inactive or has expired.', 403);
  }

  const isInHeads = (club.heads || []).some((h) => h.toString() === user._id.toString());
  const membership = await ClubMembership.findOne({
    clubId: club._id,
    userId: user._id
  });

  if (membership) {
    if (!isMembershipActiveAndUnexpired(membership, now)) {
      throw new AppError('Forbidden: Your club leadership membership has expired or been revoked.', 403);
    }
    if (membership.role === 'CLUB_HEAD' || getEffectivePermissions(membership.role, membership.permissions).has('MANAGE_CLUB')) {
      return club;
    }
    if (!isInHeads) {
      throw new AppError('Forbidden: Only appointed Club Heads or Admins can manage this organization.', 403);
    }
  }

  if (!isInHeads) {
    throw new AppError('Forbidden: Only appointed Club Heads or Admins can manage this organization.', 403);
  }

  return club;
};

/**
 * Validates whether a user can create or associate an event with a given clubId (GC-002)
 */
export const validateClubEventCreationAuthority = async (user, clubId) => {
  const now = new Date();

  if (clubId) {
    const club = await Club.findById(clubId);
    if (!club) {
      throw new AppError('Selected club or organizing team was not found.', 404);
    }

    if (!isClubActiveAndUnexpired(club, now)) {
      throw new AppError('Cannot create or associate events with an inactive or expired club/team.', 403);
    }

    if (user.role === ROLES.ADMIN) {
      return club;
    }

    const membership = await ClubMembership.findOne({ clubId: club._id, userId: user._id });
    const isInHeads = (club.heads || []).some((h) => h.toString() === user._id.toString());

    if (membership) {
      if (!isMembershipActiveAndUnexpired(membership, now)) {
        throw new AppError('Forbidden: Your club membership is inactive or expired.', 403);
      }
      const perms = getEffectivePermissions(membership.role, membership.permissions);
      const isEventScopedOnly = Array.isArray(membership.assignedEvents) && membership.assignedEvents.length > 0;
      if (['CLUB_HEAD', 'ORGANIZER'].includes(membership.role) && perms.has('CREATE_EVENT') && !isEventScopedOnly) {
        return club;
      }
      throw new AppError('Forbidden: Your role in this club does not permit creating events.', 403);
    }

    if (isInHeads) {
      return club;
    }

    throw new AppError('Forbidden: You are not an authorized organizer or head of the selected club.', 403);
  }

  // Independent campus event (no clubId): requires institutional Organizer or Admin capability
  if (user.role === ROLES.ADMIN || user.role === ROLES.ORGANIZER) {
    return null;
  }

  throw new AppError('Forbidden: Independent events require Organizer privileges, or please select an authorized club.', 403);
};

/**
 * Centralized scope-aware event permission check (GC-002, GC-003, GC-005)
 */
export const evaluateEventPermission = async (user, event, action) => {
  if (!user || !user.isActive) {
    return { allowed: false, reason: 'Account is inactive or unauthenticated.' };
  }

  if (!event) {
    return { allowed: false, reason: 'Event not found.' };
  }

  if (user.role === ROLES.ADMIN) {
    return { allowed: true };
  }

  const now = new Date();
  const userIdStr = user._id.toString();
  const eventIdStr = event._id.toString();
  const organizerIdStr = (event.organizerRef?._id || event.organizerRef)?.toString();
  const isHistoricalReadOnly = [EVENT_STATUS.COMPLETED, EVENT_STATUS.CANCELLED].includes(event.status) &&
    ['VIEW_ANALYTICS', 'VIEW_UNPUBLISHED'].includes(action);

  // 1. Check Event-specific team assignments (Temporary Organizers / Attendance Volunteers)
  const directAssignment = (event.teamAssignments || []).find(
    (a) => a.userId?.toString() === userIdStr
  );
  if (directAssignment) {
    if (isAssignmentActiveAndUnexpired(directAssignment, now)) {
      const perms = getEffectivePermissions(directAssignment.role, directAssignment.permissions);
      if (perms.has(action)) {
        return { allowed: true };
      }
    } else if (organizerIdStr !== userIdStr) {
      return { allowed: false, reason: 'Forbidden: Your event assignment has expired or been revoked.' };
    }
  }

  // 2. If event belongs to a Club or Temporary Organizing Team
  if (event.clubRef) {
    const clubId = event.clubRef._id || event.clubRef;
    const club = event.clubRef.status ? event.clubRef : await Club.findById(clubId);

    if (!club) {
      return { allowed: false, reason: 'Associated club no longer exists.' };
    }

    if (!isClubActiveAndUnexpired(club, now) && !isHistoricalReadOnly) {
      return {
        allowed: false,
        reason: 'Forbidden: The club or temporary organizing team for this event is inactive or has expired.'
      };
    }

    const isInHeads = (club.heads || []).some((h) => h.toString() === userIdStr);
    const membership = await ClubMembership.findOne({ clubId: club._id, userId: user._id });

    if (membership) {
      if (!isMembershipActiveAndUnexpired(membership, now)) {
        return {
          allowed: false,
          reason: 'Forbidden: Your membership in this club has expired or been revoked.'
        };
      }

      // Enforce event-specific scope if assignedEvents is specified on membership
      if (Array.isArray(membership.assignedEvents) && membership.assignedEvents.length > 0) {
        const isAssignedToThisEvent = membership.assignedEvents.some((eid) => eid.toString() === eventIdStr);
        if (!isAssignedToThisEvent && !isInHeads) {
          return {
            allowed: false,
            reason: 'Forbidden: You are not assigned to this specific event.'
          };
        }
      }

      const perms = getEffectivePermissions(membership.role, membership.permissions);
      if (perms.has(action)) {
        return { allowed: true };
      }

      return {
        allowed: false,
        reason: `Forbidden: Your "${membership.role}" role does not permit "${action}" for this event.`
      };
    }

    if (isInHeads) {
      return { allowed: true };
    }

    // Legacy fallback ONLY if creator created event before membership records existed and is global Organizer
    if (organizerIdStr === userIdStr && user.role === ROLES.ORGANIZER) {
      return { allowed: true };
    }

    return { allowed: false, reason: 'Forbidden: You do not have club authorization for this event.' };
  }

  // 3. Independent Event (no clubRef)
  if (organizerIdStr === userIdStr) {
    // Ensure a revoked organizer (demoted to Student without club roles) cannot retain active management
    if (user.role === ROLES.ORGANIZER || isHistoricalReadOnly) {
      return { allowed: true };
    }
    return { allowed: false, reason: 'Forbidden: Organizer privileges have been revoked.' };
  }

  return { allowed: false, reason: 'Forbidden: You do not have permission to perform this action on this event.' };
};

/**
 * Validates scoped role requirements (QA-001, QA-002):
 * - ORGANIZER: optional assignedEvents (if provided, must exist & belong to club), optional future expiry.
 * - TEMP_ORGANIZER & VOLUNTEER: MUST have >= 1 valid assignedEvent belonging to club AND valid future expiry.
 */
export const validateScopedRoleRequirements = async ({
  role,
  clubId,
  assignedEvents,
  membershipExpiresAt,
  now = new Date()
}) => {
  const isTempScopedRole = ['TEMP_ORGANIZER', 'VOLUNTEER'].includes(role);

  let parsedExpiry;
  if (membershipExpiresAt !== undefined && membershipExpiresAt !== null && membershipExpiresAt !== '') {
    parsedExpiry = new Date(membershipExpiresAt);
    if (Number.isNaN(parsedExpiry.getTime()) || parsedExpiry <= now) {
      throw new AppError('Membership expiration date must be a valid future date and time.', 400);
    }
  } else if (isTempScopedRole) {
    throw new AppError(
      `${role === 'VOLUNTEER' ? 'Attendance Volunteer' : 'Temporary Event Organizer'} assignments require a valid future membership expiration date.`,
      400
    );
  }

  const rawEventIds = Array.isArray(assignedEvents) ? assignedEvents.filter(Boolean) : [];
  const uniqueEventIds = Array.from(new Set(rawEventIds.map((id) => String(id))));

  if (isTempScopedRole && uniqueEventIds.length === 0) {
    const eligibleCount = await Event.countDocuments({
      clubRef: clubId,
      status: { $nin: [EVENT_STATUS.CANCELLED, EVENT_STATUS.REJECTED] }
    });
    if (eligibleCount === 0) {
      throw new AppError(
        'This organization has no eligible events. Temporary Event Organizer and Attendance Volunteer invitations require at least one event belonging to this organization.',
        400
      );
    }
    throw new AppError(
      `${role === 'VOLUNTEER' ? 'Attendance Volunteer' : 'Temporary Event Organizer'} assignments require at least one assigned event.`,
      400
    );
  }

  let validatedEventIds = [];
  if (uniqueEventIds.length > 0) {
    for (const id of uniqueEventIds) {
      if (!mongoose.Types.ObjectId.isValid(id)) {
        throw new AppError('Invalid event identifier in assignedEvents.', 400);
      }
    }
    const matchingEvents = await Event.find({
      _id: { $in: uniqueEventIds },
      clubRef: clubId
    }).select('_id status');

    if (matchingEvents.length !== uniqueEventIds.length) {
      throw new AppError(
        'One or more assigned events do not exist or do not belong to this organization.',
        403
      );
    }
    validatedEventIds = matchingEvents.map((e) => e._id);
  }

  return {
    validatedEventIds,
    parsedExpiry
  };
};
