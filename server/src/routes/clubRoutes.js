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
  getClubMembers,
  updateClubMember,
  revokeClubMember,
  getClubEvents
} from '../controllers/clubController.js';
import { verifyToken, authorizeRoles } from '../middlewares/authMiddleware.js';
import { checkClubOwnership } from '../middlewares/ownershipMiddleware.js';
import { ROLES } from '../config/constants.js';

const router = express.Router();

// Public routes (approved public metadata only; zero private member rosters)
router.get(
  '/',
  (req, res, next) => {
    if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
      return verifyToken(req, res, next);
    }
    next();
  },
  getClubs
);

router.get('/my', verifyToken, getMyClubs);
router.get('/:idOrSlug', getClubByIdOrSlug);

// Protected Club Member & Scoped Event Routes (GC-004, GC-011)
router.get('/:id/members', verifyToken, getClubMembers);
router.patch('/:id/members/:userId', verifyToken, checkClubOwnership, updateClubMember);
router.delete('/:id/members/:userId', verifyToken, checkClubOwnership, revokeClubMember);
router.get('/:id/events', verifyToken, getClubEvents);

// Club Management & Leadership
router.post('/', verifyToken, authorizeRoles(ROLES.ADMIN), createClub);
router.put('/:id', verifyToken, checkClubOwnership, updateClub);
router.patch('/:id/status', verifyToken, authorizeRoles(ROLES.ADMIN), toggleClubStatus);
router.post('/:id/heads', verifyToken, authorizeRoles(ROLES.ADMIN), appointClubHead);
router.delete('/:id/heads/:userId', verifyToken, authorizeRoles(ROLES.ADMIN), revokeClubHead);

export default router;
