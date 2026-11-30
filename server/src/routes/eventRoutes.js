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
  getEventAnalytics
} from '../controllers/eventController.js';
import { verifyToken, authorizeRoles } from '../middlewares/authMiddleware.js';
import { checkEventOwnership } from '../middlewares/ownershipMiddleware.js';
import { ROLES } from '../config/constants.js';

const router = express.Router();

// Public discovery routes
router.get('/', getEvents);

// Organizer personal events
router.get('/my-events', verifyToken, authorizeRoles(ROLES.ORGANIZER, ROLES.ADMIN), getMyEvents);

// Single event details (Visibility Guard handled in controller)
// Optional auth so organizers/admins can view their drafts while students cannot
router.get('/:id', (req, res, next) => {
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    return verifyToken(req, res, next);
  }
  next();
}, getEventById);

// Proposal creation
router.post('/', verifyToken, authorizeRoles(ROLES.ORGANIZER, ROLES.ADMIN), createProposal);

// Proposal modifications with IDOR ownership check
router.put('/:id', verifyToken, authorizeRoles(ROLES.ORGANIZER, ROLES.ADMIN), checkEventOwnership, updateProposal);
router.patch('/:id/submit', verifyToken, authorizeRoles(ROLES.ORGANIZER, ROLES.ADMIN), checkEventOwnership, submitDraft);
router.put('/:id/resubmit', verifyToken, authorizeRoles(ROLES.ORGANIZER, ROLES.ADMIN), checkEventOwnership, resubmitProposal);
router.delete('/:id', verifyToken, authorizeRoles(ROLES.ORGANIZER, ROLES.ADMIN), checkEventOwnership, cancelEvent);

// Announcements & Turnout Analytics
router.post('/:id/announcements', verifyToken, authorizeRoles(ROLES.ORGANIZER, ROLES.ADMIN), checkEventOwnership, broadcastAnnouncement);
router.get('/:id/announcements', verifyToken, authorizeRoles(ROLES.ORGANIZER, ROLES.ADMIN), checkEventOwnership, getEventAnnouncements);
router.get('/:id/analytics', verifyToken, authorizeRoles(ROLES.ORGANIZER, ROLES.ADMIN), checkEventOwnership, getEventAnalytics);

export default router;
