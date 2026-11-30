import express from 'express';
import {
  registerForEvent,
  cancelRegistration,
  getMyPasses,
  getEventRoster,
  exportAttendeeCSV,
  scanQRCode,
  manualCheckIn
} from '../controllers/registrationController.js';
import { verifyToken, authorizeRoles, requireVerifiedEmail } from '../middlewares/authMiddleware.js';
import { checkEventOwnership } from '../middlewares/ownershipMiddleware.js';
import { ROLES } from '../config/constants.js';

const router = express.Router();

// Student-accessible routes
router.post('/events/:eventId', verifyToken, authorizeRoles(ROLES.STUDENT, ROLES.ORGANIZER, ROLES.ADMIN), requireVerifiedEmail, registerForEvent);
router.delete('/events/:eventId', verifyToken, authorizeRoles(ROLES.STUDENT, ROLES.ORGANIZER, ROLES.ADMIN), cancelRegistration);
router.get('/my-passes', verifyToken, getMyPasses);

// Organizer / Admin roster and live attendance routes
router.get('/events/:eventId/roster', verifyToken, authorizeRoles(ROLES.ORGANIZER, ROLES.ADMIN), checkEventOwnership, getEventRoster);
router.get('/events/:eventId/export-csv', verifyToken, authorizeRoles(ROLES.ORGANIZER, ROLES.ADMIN), checkEventOwnership, exportAttendeeCSV);
router.post('/events/:eventId/scan-qr', verifyToken, authorizeRoles(ROLES.ORGANIZER, ROLES.ADMIN), checkEventOwnership, scanQRCode);
router.post('/events/:eventId/manual-checkin', verifyToken, authorizeRoles(ROLES.ORGANIZER, ROLES.ADMIN), checkEventOwnership, manualCheckIn);

export default router;
