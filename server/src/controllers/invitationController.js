import crypto from 'crypto';
import { OrganizerInvitation } from '../models/OrganizerInvitation.js';
import { Club } from '../models/Club.js';
import { ClubMembership } from '../models/ClubMembership.js';
import { User } from '../models/User.js';
import { Notification } from '../models/Notification.js';
import { hashToken } from '../services/authService.js';
import { dispatchInvitationEmail } from '../services/emailService.js';
import { ROLES } from '../config/constants.js';
import { AppError } from '../utils/appError.js';
import { catchAsync } from '../utils/catchAsync.js';

/**
 * Send an invitation to join an organizing team or become an attendance volunteer (EN-F006)
 */
export const sendInvitation = catchAsync(async (req, res, next) => {
  const { clubId, email, role, designation } = req.body;

  if (!clubId || !email) {
    return next(new AppError('Club ID and invitee email address are required.', 400));
  }

  const cleanEmail = email.trim().toLowerCase();
  const club = await Club.findById(clubId);
  if (!club) {
    return next(new AppError('Club or organizing team not found.', 404));
  }

  // Scoped authorization: Admin or appointed Club Head of this club
  const isHead = club.heads.some((h) => h.toString() === req.user._id.toString());
  if (req.user.role !== ROLES.ADMIN && !isHead) {
    return next(new AppError('Forbidden: Only appointed Club Heads or Admins can issue invitations.', 403));
  }

  // Check if target user exists
  const targetUser = await User.findOne({ email: cleanEmail });
  if (targetUser && !targetUser.isActive) {
    return next(new AppError('Suspended student accounts cannot be invited.', 400));
  }

  // Check for existing active membership
  if (targetUser) {
    const existingMembership = await ClubMembership.findOne({
      clubId: club._id,
      userId: targetUser._id,
      status: 'ACTIVE'
    });
    if (existingMembership) {
      return next(new AppError('Student is already an active member of this organizing team.', 409));
    }
  }

  // Check for existing pending invitation
  const existingPending = await OrganizerInvitation.findOne({
    clubId: club._id,
    invitedEmail: cleanEmail,
    status: 'PENDING',
    expiresAt: { $gt: new Date() }
  });
  if (existingPending) {
    return next(new AppError('An active pending invitation has already been issued to this email.', 409));
  }

  // Generate 48-hour single-use invitation token
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000);

  const invitation = await OrganizerInvitation.create({
    clubId: club._id,
    invitedEmail: cleanEmail,
    invitedUserId: targetUser ? targetUser._id : undefined,
    role: role === 'VOLUNTEER' ? 'VOLUNTEER' : 'ORGANIZER',
    designation: designation ? designation.trim() : (role === 'VOLUNTEER' ? 'Attendance Volunteer' : 'Organizing Lead'),
    tokenHash,
    expiresAt,
    status: 'PENDING',
    invitedBy: req.user._id
  });

  // Create in-app notification if user is registered
  if (targetUser) {
    await Notification.create({
      recipientId: targetUser._id,
      title: `Team Invitation: ${club.name}`,
      message: `You have been invited by ${req.user.fullName} to join ${club.name} as a ${invitation.designation}.`,
      type: 'ANNOUNCEMENT',
      redirectUrl: '/student/profile'
    });
  }

  // Send invitation email via Nodemailer
  try {
    await dispatchInvitationEmail({
      email: cleanEmail,
      fullName: targetUser?.fullName,
      clubName: club.name,
      designation: invitation.designation,
      inviterName: req.user.fullName,
      token: rawToken
    });
  } catch (mailErr) {
    // Non-fatal if email transport fails; in-app notification is active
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
 * Get pending invitations for a specific club (Club Head / Admin)
 */
export const getClubInvitations = catchAsync(async (req, res, next) => {
  const { clubId } = req.params;

  const club = await Club.findById(clubId);
  if (!club) {
    return next(new AppError('Club not found.', 404));
  }

  const isHead = club.heads.some((h) => h.toString() === req.user._id.toString());
  if (req.user.role !== ROLES.ADMIN && !isHead) {
    return next(new AppError('Forbidden: Access restricted to authorized Club Heads.', 403));
  }

  const invitations = await OrganizerInvitation.find({ clubId })
    .populate('invitedBy', 'fullName email')
    .sort({ createdAt: -1 });

  res.status(200).json({
    success: true,
    count: invitations.length,
    data: invitations
  });
});

/**
 * Get pending invitations for the logged-in student (EN-F006)
 */
export const getMyInvitations = catchAsync(async (req, res) => {
  const invitations = await OrganizerInvitation.find({
    invitedEmail: req.user.email.toLowerCase(),
    status: 'PENDING',
    expiresAt: { $gt: new Date() }
  })
    .populate('clubId', 'name slug logoUrl description organizationType')
    .populate('invitedBy', 'fullName email')
    .sort({ createdAt: -1 });

  res.status(200).json({
    success: true,
    data: invitations
  });
});

/**
 * Student: Accept an invitation to activate organizing / volunteer membership (EN-F006)
 */
export const acceptInvitation = catchAsync(async (req, res, next) => {
  const { id } = req.params;

  const invitation = await OrganizerInvitation.findById(id).populate('clubId');
  if (!invitation) {
    return next(new AppError('Invitation not found.', 404));
  }

  if (invitation.invitedEmail.toLowerCase() !== req.user.email.toLowerCase()) {
    return next(new AppError('Forbidden: You can only accept invitations issued to your verified account.', 403));
  }

  if (invitation.status !== 'PENDING' || new Date() > new Date(invitation.expiresAt)) {
    return next(new AppError('This invitation has expired or has already been resolved.', 400));
  }

  // Atomically update invitation status
  invitation.status = 'ACCEPTED';
  invitation.acceptedAt = new Date();
  invitation.invitedUserId = req.user._id;
  await invitation.save();

  // Create or update ClubMembership
  await ClubMembership.findOneAndUpdate(
    { clubId: invitation.clubId._id, userId: req.user._id },
    {
      role: invitation.role,
      designation: invitation.designation,
      status: 'ACTIVE',
      assignedBy: invitation.invitedBy
    },
    { upsert: true, new: true }
  );

  // If user has Student role, promote to Organizer so they can view the Organizer portal
  if (req.user.role === ROLES.STUDENT && invitation.role === 'ORGANIZER') {
    await User.findByIdAndUpdate(req.user._id, { role: ROLES.ORGANIZER });
  }

  // Notify the inviter
  await Notification.create({
    recipientId: invitation.invitedBy,
    title: `Invitation Accepted: ${invitation.clubId.name}`,
    message: `${req.user.fullName} accepted your invitation to join as ${invitation.designation}.`,
    type: 'ANNOUNCEMENT',
    redirectUrl: `/organizer/dashboard`
  });

  res.status(200).json({
    success: true,
    message: `Congratulations! You are now an active member of ${invitation.clubId.name}.`
  });
});

/**
 * Student: Decline an invitation
 */
export const declineInvitation = catchAsync(async (req, res, next) => {
  const { id } = req.params;

  const invitation = await OrganizerInvitation.findById(id);
  if (!invitation) {
    return next(new AppError('Invitation not found.', 404));
  }

  if (invitation.invitedEmail.toLowerCase() !== req.user.email.toLowerCase()) {
    return next(new AppError('Forbidden: You can only resolve your own invitations.', 403));
  }

  invitation.status = 'DECLINED';
  await invitation.save();

  res.status(200).json({
    success: true,
    message: 'Invitation declined.'
  });
});

/**
 * Club Head / Admin: Revoke a pending invitation
 */
export const revokeInvitation = catchAsync(async (req, res, next) => {
  const { id } = req.params;

  const invitation = await OrganizerInvitation.findById(id).populate('clubId');
  if (!invitation) {
    return next(new AppError('Invitation not found.', 404));
  }

  const isHead = invitation.clubId.heads.some((h) => h.toString() === req.user._id.toString());
  if (req.user.role !== ROLES.ADMIN && !isHead) {
    return next(new AppError('Forbidden: You do not have permission to revoke this invitation.', 403));
  }

  invitation.status = 'REVOKED';
  await invitation.save();

  res.status(200).json({
    success: true,
    message: 'Invitation revoked successfully.'
  });
});
