import express from 'express';
import {
  getEvents,
  getEventById,
  createProposal,
  updateProposal,
  submitDraft,
  resubmitProposal,
  cancelEvent,
  getMyEvents,
  broadcastAnnouncement,
  getEventAnnouncements,
  getEventAnalytics,
  updateEventMedia,
  getEventTeamAssignments,
  assignEventTeamMember,
  revokeEventTeamMember,
  submitAmendment
} from '../controllers/eventController.js';
import { verifyToken, requireOrganizerCapability } from '../middlewares/authMiddleware.js';
import { checkEventAction } from '../middlewares/ownershipMiddleware.js';

const router = express.Router();

// Public discovery routes
router.get('/', getEvents);

// Organizer personal & club-scoped events
router.get('/my-events', verifyToken, requireOrganizerCapability, getMyEvents);

// Single event details (Visibility Guard handled in controller via evaluateEventPermission)
router.get(
  '/:id',
  (req, res, next) => {
    if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
      return verifyToken(req, res, next);
    }
    next();
  },
  getEventById
);

// Proposal creation (validates club membership & authority in controller)
router.post('/', verifyToken, requireOrganizerCapability, createProposal);

// Proposal modifications with scope-aware ownership checks
router.put('/:id', verifyToken, requireOrganizerCapability, checkEventAction('EDIT_EVENT'), updateProposal);
router.post('/:id/amendment', verifyToken, requireOrganizerCapability, checkEventAction('EDIT_EVENT'), submitAmendment);
router.patch('/:id/media', verifyToken, checkEventAction('MANAGE_MEDIA'), updateEventMedia);
router.patch('/:id/submit', verifyToken, requireOrganizerCapability, checkEventAction('SUBMIT_EVENT'), submitDraft);
router.put('/:id/resubmit', verifyToken, requireOrganizerCapability, checkEventAction('EDIT_EVENT'), resubmitProposal);
router.delete('/:id', verifyToken, requireOrganizerCapability, checkEventAction('CANCEL_EVENT'), cancelEvent);

// Announcements & Turnout Analytics
router.post('/:id/announcements', verifyToken, checkEventAction('SEND_ANNOUNCEMENTS'), broadcastAnnouncement);
router.get('/:id/announcements', verifyToken, checkEventAction('VIEW_UNPUBLISHED'), getEventAnnouncements);
router.get('/:id/analytics', verifyToken, checkEventAction('VIEW_ANALYTICS'), getEventAnalytics);

// Event-specific temporary organizer & attendance volunteer assignments (GC-003, GC-012)
router.get('/:id/team', verifyToken, checkEventAction('MANAGE_TEAM'), getEventTeamAssignments);
router.post('/:id/team', verifyToken, checkEventAction('MANAGE_TEAM'), assignEventTeamMember);
router.delete('/:id/team/:userId', verifyToken, checkEventAction('MANAGE_TEAM'), revokeEventTeamMember);

export default router;
