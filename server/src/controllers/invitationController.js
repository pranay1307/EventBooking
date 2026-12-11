import crypto from 'crypto';
import mongoose from 'mongoose';
import { OrganizerInvitation } from '../models/OrganizerInvitation.js';
import { Club } from '../models/Club.js';
import { ClubMembership } from '../models/ClubMembership.js';
import { User } from '../models/User.js';
import { Event } from '../models/Event.js';
import { Notification } from '../models/Notification.js';
import { recordAuditLog } from '../models/AuditLog.js';
import {
  authorizeClubManagement,
  isClubActiveAndUnexpired,
  isMembershipActiveAndUnexpired,
  validateScopedRoleRequirements
} from '../services/authorizationService.js';
import { hashToken } from '../services/authService.js';
import { dispatchInvitationEmail } from '../services/emailService.js';
import { ROLES } from '../config/constants.js';
import { AppError } from '../utils/appError.js';
import { catchAsync } from '../utils/catchAsync.js';

const INVITATION_TTL_MS = 48 * 60 * 60 * 1000;

/**
 * Send an invitation to join an organizing team or become an attendance volunteer (EN-F006, GC-009)
 */
export const sendInvitation = catchAsync(async (req, res, next) => {
  const { clubId, email, role, designation, assignedEvents, membershipExpiresAt } = req.body;

  if (!clubId || !email) {
    return next(new AppError('Club ID and invitee email address are required.', 400));
  }

  const cleanEmail = String(email).trim().toLowerCase();
  const club = await authorizeClubManagement(req.user, clubId);

  if (!isClubActiveAndUnexpired(club)) {
    return next(new AppError('Cannot issue invitations for an inactive or expired organization.', 400));
  }

  const targetUser = await User.findOne({ email: cleanEmail });
  if (targetUser && !targetUser.isActive) {
    return next(new AppError('Suspended accounts cannot be invited.', 400));
  }
  if (targetUser && !targetUser.isEmailVerified) {
    return next(new AppError('Only verified student/campus accounts can join organizing teams.', 400));
  }

  if (targetUser) {
    const existingMembership = await ClubMembership.findOne({
      clubId: club._id,
      userId: targetUser._id,
      status: 'ACTIVE'
    });
    if (isMembershipActiveAndUnexpired(existingMembership)) {
      return next(new AppError('User is already an active member of this organizing team.', 409));
    }
  }

  // Mark any stale timed-out PENDING invitations for this email+club as EXPIRED so a new one can be created
  await OrganizerInvitation.updateMany(
    {
      clubId: club._id,
      invitedEmail: cleanEmail,
      status: 'PENDING',
      expiresAt: { $lte: new Date() }
    },
    { $set: { status: 'EXPIRED' } }
  );

  const existingPending = await OrganizerInvitation.findOne({
    clubId: club._id,
    invitedEmail: cleanEmail,
    status: 'PENDING',
    expiresAt: { $gt: new Date() }
  });
  if (existingPending) {
    return next(new AppError('An active pending invitation has already been issued to this email.', 409));
  }

  const allowedInviteRoles = ['ORGANIZER', 'TEMP_ORGANIZER', 'VOLUNTEER'];
  if (role !== undefined && !allowedInviteRoles.includes(role)) {
    return next(new AppError('Invalid invitation role. Must be ORGANIZER, TEMP_ORGANIZER, or VOLUNTEER.', 400));
  }
  const resolvedRole = role || 'ORGANIZER';

  const { validatedEventIds, parsedExpiry: parsedMembershipExpiry } =
    await validateScopedRoleRequirements({
      role: resolvedRole,
      clubId: club._id,
      assignedEvents,
      membershipExpiresAt
    });

  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(rawToken);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + INVITATION_TTL_MS);

  const invitation = await OrganizerInvitation.create({
    clubId: club._id,
    invitedEmail: cleanEmail,
    invitedUserId: targetUser ? targetUser._id : undefined,
    role: resolvedRole,
    designation:
      designation?.trim() ||
      (resolvedRole === 'VOLUNTEER'
        ? 'Attendance Volunteer'
        : resolvedRole === 'TEMP_ORGANIZER'
        ? 'Temporary Event Organizer'
        : 'Organizing Lead'),
    assignedEvents: validatedEventIds,
    membershipExpiresAt: parsedMembershipExpiry,
    tokenHash,
    expiresAt,
    lastSentAt: now,
    status: 'PENDING',
    invitedBy: req.user._id
  });

  if (targetUser) {
    await Notification.create({
      recipientId: targetUser._id,
      title: `Team Invitation: ${club.name}`,
      message: `You have been invited by ${req.user.fullName} to join ${club.name} as a ${invitation.designation}.`,
      type: 'ANNOUNCEMENT',
      redirectUrl: '/student/profile'
    });
  }

  await recordAuditLog({
    actorId: req.user._id,
    targetUserId: targetUser?._id,
    targetClubId: club._id,
    category: 'INVITATION',
    action: 'INVITATION_CREATED',
    scope: `CLUB:${club._id}`,
    metadata: {
      invitedEmail: cleanEmail,
      role: resolvedRole,
      designation: invitation.designation,
      expiresAt
    }
  });

  try {
    await dispatchInvitationEmail({
      email: cleanEmail,
      fullName: targetUser?.fullName,
      clubName: club.name,
      designation: invitation.designation,
      inviterName: req.user.fullName
    });
  } catch {
    // Non-fatal if email transport encounters transient error
  }

  res.status(201).json({
    success: true,
    message: `Invitation issued successfully to ${cleanEmail}. Valid for 48 hours.`,
    data: {
      id: invitation._id,
      clubId: invitation.clubId,
      invitedEmail: invitation.invitedEmail,
      role: invitation.role,
      designation: invitation.designation,
      expiresAt: invitation.expiresAt,
      status: invitation.status
    }
  });
});

/**
 * Resend a pending or expired invitation safely with a fresh 48-hour token (GC-009)
 */
export const resendInvitation = catchAsync(async (req, res, next) => {
  const { id } = req.params;
  const invitation = await OrganizerInvitation.findById(id).populate('clubId');
  if (!invitation) {
    return next(new AppError('Invitation not found.', 404));
  }

  await authorizeClubManagement(req.user, invitation.clubId);

  if (!isClubActiveAndUnexpired(invitation.clubId)) {
    return next(new AppError('Cannot resend invitation for an inactive or expired organization.', 400));
  }

  if (!['PENDING', 'EXPIRED'].includes(invitation.status)) {
    return next(new AppError(`Cannot resend invitation with status "${invitation.status}".`, 400));
  }

  await validateScopedRoleRequirements({
    role: invitation.role,
    clubId: invitation.clubId._id,
    assignedEvents: invitation.assignedEvents,
    membershipExpiresAt: invitation.membershipExpiresAt
  });

  const now = Date.now();
  if (invitation.status === 'PENDING' && invitation.lastSentAt && now - new Date(invitation.lastSentAt).getTime() < 60000) {
    return next(new AppError('Please wait 60 seconds before resending this invitation.', 429));
  }

  const rawToken = crypto.randomBytes(32).toString('hex');
  invitation.tokenHash = hashToken(rawToken);
  invitation.status = 'PENDING';
  invitation.expiresAt = new Date(now + INVITATION_TTL_MS);
  invitation.lastSentAt = new Date(now);
  await invitation.save();

  const targetUser = await User.findOne({ email: invitation.invitedEmail });
  if (targetUser) {
    await Notification.create({
      recipientId: targetUser._id,
      title: `Invitation Reminder: ${invitation.clubId.name}`,
      message: `${req.user.fullName} resent your invitation to join ${invitation.clubId.name} as ${invitation.designation}.`,
      type: 'ANNOUNCEMENT',
      redirectUrl: '/student/profile'
    });
  }

  await recordAuditLog({
    actorId: req.user._id,
    targetUserId: targetUser?._id,
    targetClubId: invitation.clubId._id,
    category: 'INVITATION',
    action: 'INVITATION_RESENT',
    scope: `CLUB:${invitation.clubId._id}`,
    metadata: { invitedEmail: invitation.invitedEmail, expiresAt: invitation.expiresAt }
  });

  try {
    await dispatchInvitationEmail({
      email: invitation.invitedEmail,
      fullName: targetUser?.fullName,
      clubName: invitation.clubId.name,
      designation: invitation.designation,
      inviterName: req.user.fullName
    });
  } catch {
    // Non-fatal
  }

  res.status(200).json({
    success: true,
    message: `Invitation resent to ${invitation.invitedEmail}. Valid for 48 hours.`,
    data: invitation
  });
});

/**
 * Get invitations for a specific club (Club Head / Admin)
 */
export const getClubInvitations = catchAsync(async (req, res, next) => {
  const { clubId } = req.params;
  const club = await authorizeClubManagement(req.user, clubId);

  // Lazy-expire stale pending invitations on read for clean visibility
  await OrganizerInvitation.updateMany(
    { clubId: club._id, status: 'PENDING', expiresAt: { $lte: new Date() } },
    { $set: { status: 'EXPIRED' } }
  );

  const invitations = await OrganizerInvitation.find({ clubId: club._id })
    .populate('invitedBy', 'fullName email')
    .sort({ createdAt: -1 });

  res.status(200).json({
    success: true,
    count: invitations.length,
    data: invitations
  });
});

/**
 * Get pending invitations for the logged-in user (EN-F006)
 */
export const getMyInvitations = catchAsync(async (req, res) => {
  const invitations = await OrganizerInvitation.find({
    invitedEmail: req.user.email.toLowerCase(),
    status: 'PENDING',
    expiresAt: { $gt: new Date() }
  })
    .populate('clubId', 'name slug logoUrl description organizationType status validUntil')
    .populate('invitedBy', 'fullName email')
    .sort({ createdAt: -1 });

  res.status(200).json({
    success: true,
    data: invitations
  });
});

/**
 * Atomic, Transactional Invitation Acceptance (GC-009, EN-F006)
 * Preserves existing Student institutional role & capabilities (GC-006).
 */
export const acceptInvitation = catchAsync(async (req, res, next) => {
  const { id } = req.params;

  if (!req.user.isEmailVerified) {
    return next(new AppError('Please verify your college email before accepting invitations.', 403));
  }

  const now = new Date();
  const session = await mongoose.startSession();
  let clubDoc = null;
  let acceptedInvitation = null;

  try {
    await session.withTransaction(async () => {
      // 1. Atomically claim the PENDING unexpired invitation matching the caller's verified email
      const claimed = await OrganizerInvitation.findOneAndUpdate(
        {
          _id: id,
          invitedEmail: req.user.email.toLowerCase(),
          status: 'PENDING',
          expiresAt: { $gt: now }
        },
        {
          $set: {
            status: 'ACCEPTED',
            acceptedAt: now,
            invitedUserId: req.user._id
          }
        },
        { session, new: true }
      );

      if (!claimed) {
        const existing = await OrganizerInvitation.findById(id).session(session);
        if (!existing) {
          throw new AppError('Invitation not found.', 404);
        }
        if (existing.invitedEmail.toLowerCase() !== req.user.email.toLowerCase()) {
          throw new AppError('Forbidden: You can only accept invitations issued to your verified account.', 403);
        }
        if (existing.status === 'PENDING' && new Date(existing.expiresAt) <= now) {
          await OrganizerInvitation.updateOne(
            { _id: existing._id, status: 'PENDING' },
            { $set: { status: 'EXPIRED' } },
            { session }
          );
          throw new AppError('This invitation has expired.', 400);
        }
        throw new AppError(`This invitation cannot be accepted (current status: ${existing.status}).`, 409);
      }

      // 2. Verify club/team is active and unexpired
      const club = await Club.findById(claimed.clubId).session(session);
      if (!isClubActiveAndUnexpired(club, now)) {
        throw new AppError('The inviting club or temporary organizing team is no longer active.', 400);
      }

      // 3. Verify inviter still retains Club Head or Admin authority
      const inviter = await User.findById(claimed.invitedBy).session(session);
      const inviterStillAuthorized =
        inviter &&
        inviter.isActive &&
        (inviter.role === ROLES.ADMIN || club.heads.some((h) => h.toString() === inviter._id.toString()));

      if (!inviterStillAuthorized) {
        throw new AppError('Inviter no longer holds leadership authority for this club. Please request a fresh invitation.', 403);
      }

      // 4. Prevent duplicate active memberships & upsert atomically inside transaction
      const existingActive = await ClubMembership.findOne({
        clubId: club._id,
        userId: req.user._id,
        status: 'ACTIVE'
      }).session(session);

      if (isMembershipActiveAndUnexpired(existingActive, now)) {
        throw new AppError('You are already an active member of this club.', 409);
      }

      const effectiveExpiry =
        claimed.membershipExpiresAt ||
        (club.organizationType === 'TEMPORARY_TEAM' ? club.validUntil : undefined);

      // Re-validate scoped role requirements on acceptance (QA-001, QA-002)
      const { validatedEventIds } = await validateScopedRoleRequirements({
        role: claimed.role,
        clubId: club._id,
        assignedEvents: claimed.assignedEvents,
        membershipExpiresAt: effectiveExpiry,
        now
      });

      await ClubMembership.findOneAndUpdate(
        { clubId: club._id, userId: req.user._id },
        {
          $set: {
            role: claimed.role,
            designation: claimed.designation,
            assignedEvents: validatedEventIds,
            expiresAt: effectiveExpiry,
            status: 'ACTIVE',
            assignedBy: claimed.invitedBy
          },
          $unset: { revokedAt: '', revokedBy: '' }
        },
        { upsert: true, new: true, session }
      );

      // NOTE (GC-006): Do NOT overwrite req.user.role — keep Student capabilities intact!
      clubDoc = club;
      acceptedInvitation = claimed;
    });
  } finally {
    await session.endSession();
  }

  // Side-effect notification & audit logs outside transaction
  await Promise.all([
    Notification.create({
      recipientId: acceptedInvitation.invitedBy,
      title: `Invitation Accepted: ${clubDoc.name}`,
      message: `${req.user.fullName} accepted your invitation to join as ${acceptedInvitation.designation}.`,
      type: 'ANNOUNCEMENT',
      redirectUrl: '/club-head/dashboard'
    }),
    recordAuditLog({
      actorId: req.user._id,
      targetUserId: req.user._id,
      targetClubId: clubDoc._id,
      category: 'INVITATION',
      action: 'INVITATION_ACCEPTED',
      scope: `CLUB:${clubDoc._id}`,
      metadata: {
        role: acceptedInvitation.role,
        designation: acceptedInvitation.designation
      }
    }),
    recordAuditLog({
      actorId: acceptedInvitation.invitedBy,
      targetUserId: req.user._id,
      targetClubId: clubDoc._id,
      category: 'MEMBERSHIP',
      action: 'MEMBERSHIP_GRANTED',
      scope: `CLUB:${clubDoc._id}`,
      metadata: {
        role: acceptedInvitation.role,
        viaInvitationId: acceptedInvitation._id
      }
    })
  ]);

  res.status(200).json({
    success: true,
    message: `Congratulations! You are now an active ${acceptedInvitation.designation} in ${clubDoc.name}.`
  });
});

/**
 * Student: Decline an invitation atomically
 */
export const declineInvitation = catchAsync(async (req, res, next) => {
  const { id } = req.params;

  const updated = await OrganizerInvitation.findOneAndUpdate(
    {
      _id: id,
      invitedEmail: req.user.email.toLowerCase(),
      status: 'PENDING'
    },
    {
      $set: {
        status: 'DECLINED',
        declinedAt: new Date(),
        invitedUserId: req.user._id
      }
    },
    { new: true }
  );

  if (!updated) {
    const existing = await OrganizerInvitation.findById(id);
    if (!existing) return next(new AppError('Invitation not found.', 404));
    if (existing.invitedEmail.toLowerCase() !== req.user.email.toLowerCase()) {
      return next(new AppError('Forbidden: You can only resolve your own invitations.', 403));
    }
    return next(new AppError(`Cannot decline invitation with status "${existing.status}".`, 400));
  }

  await recordAuditLog({
    actorId: req.user._id,
    targetUserId: req.user._id,
    targetClubId: updated.clubId,
    category: 'INVITATION',
    action: 'INVITATION_DECLINED',
    scope: `CLUB:${updated.clubId}`,
    metadata: { invitedEmail: updated.invitedEmail }
  });

  res.status(200).json({
    success: true,
    message: 'Invitation declined.'
  });
});

/**
 * Club Head / Admin: Revoke a pending invitation atomically
 */
export const revokeInvitation = catchAsync(async (req, res, next) => {
  const { id } = req.params;

  const invitation = await OrganizerInvitation.findById(id).populate('clubId');
  if (!invitation) {
    return next(new AppError('Invitation not found.', 404));
  }

  await authorizeClubManagement(req.user, invitation.clubId);

  const revoked = await OrganizerInvitation.findOneAndUpdate(
    { _id: id, status: 'PENDING' },
    {
      $set: {
        status: 'REVOKED',
        revokedAt: new Date(),
        revokedBy: req.user._id
      }
    },
    { new: true }
  );

  if (!revoked) {
    return next(new AppError(`Only pending invitations can be revoked (current status: ${invitation.status}).`, 400));
  }

  await recordAuditLog({
    actorId: req.user._id,
    targetClubId: invitation.clubId._id,
    category: 'INVITATION',
    action: 'INVITATION_REVOKED',
    scope: `CLUB:${invitation.clubId._id}`,
    metadata: { invitedEmail: invitation.invitedEmail }
  });

  res.status(200).json({
    success: true,
    message: 'Invitation revoked successfully.'
  });
});
