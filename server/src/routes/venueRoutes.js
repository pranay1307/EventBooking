import express from 'express';
import {
  getVenues,
  getVenueById,
  createVenue,
  updateVenue,
  checkVenueAvailability,
  getVenueBookings
} from '../controllers/venueController.js';
import { verifyToken, authorizeRoles, requireOrganizerCapability } from '../middlewares/authMiddleware.js';
import { ROLES } from '../config/constants.js';

const router = express.Router();

router.get('/', getVenues);
router.get('/:id', getVenueById);
router.get('/:id/availability', checkVenueAvailability);
router.get('/:id/bookings', verifyToken, requireOrganizerCapability, getVenueBookings);

// Admin-only management routes
router.post('/', verifyToken, authorizeRoles(ROLES.ADMIN), createVenue);
router.put('/:id', verifyToken, authorizeRoles(ROLES.ADMIN), updateVenue);

export default router;
