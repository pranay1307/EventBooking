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
import { verifyToken, requireVerifiedEmail } from '../middlewares/authMiddleware.js';
import { checkEventAction, checkAttendancePermission } from '../middlewares/ownershipMiddleware.js';

const router = express.Router();

// Authenticated verified users (all roles retain student registration capability)
router.post('/events/:eventId', verifyToken, requireVerifiedEmail, registerForEvent);
router.delete('/events/:eventId', verifyToken, cancelRegistration);
router.get('/my-passes', verifyToken, getMyPasses);

// Scoped roster, export, and live attendance routes (GC-003)
router.get('/events/:eventId/roster', verifyToken, checkEventAction('VIEW_ROSTER'), getEventRoster);
router.get('/events/:eventId/export-csv', verifyToken, checkEventAction('EXPORT_CSV'), exportAttendeeCSV);
router.post('/events/:eventId/scan-qr', verifyToken, checkAttendancePermission, scanQRCode);
router.post('/events/:eventId/manual-checkin', verifyToken, checkAttendancePermission, manualCheckIn);

export default router;
