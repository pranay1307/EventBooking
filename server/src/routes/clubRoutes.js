import express from 'express';
import {
  getClubs,
  getClubByIdOrSlug,
  createClub,
  updateClub,
  toggleClubStatus,
  appointClubHead,
  revokeClubHead,
  getMyClubs,
  getClubMembers
} from '../controllers/clubController.js';
import { verifyToken, authorizeRoles } from '../middlewares/authMiddleware.js';
import { ROLES } from '../config/constants.js';

const router = express.Router();

// Public routes
router.get('/', (req, res, next) => {
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    return verifyToken(req, res, next);
  }
  next();
}, getClubs);

router.get('/my', verifyToken, getMyClubs);
router.get('/:idOrSlug', getClubByIdOrSlug);
router.get('/:id/members', getClubMembers);

// Admin-only management
router.post('/', verifyToken, authorizeRoles(ROLES.ADMIN), createClub);
router.put('/:id', verifyToken, updateClub);
router.patch('/:id/status', verifyToken, authorizeRoles(ROLES.ADMIN), toggleClubStatus);
router.post('/:id/heads', verifyToken, authorizeRoles(ROLES.ADMIN), appointClubHead);
router.delete('/:id/heads/:userId', verifyToken, authorizeRoles(ROLES.ADMIN), revokeClubHead);

export default router;
