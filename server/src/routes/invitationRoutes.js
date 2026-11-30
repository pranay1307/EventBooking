import express from 'express';
import {
  sendInvitation,
  getClubInvitations,
  getMyInvitations,
  acceptInvitation,
  declineInvitation,
  revokeInvitation
} from '../controllers/invitationController.js';
import { verifyToken, authorizeRoles } from '../middlewares/authMiddleware.js';
import { ROLES } from '../config/constants.js';

const router = express.Router();

router.use(verifyToken);

// Student actions on their own invitations
router.get('/my', getMyInvitations);
router.post('/:id/accept', acceptInvitation);
router.post('/:id/decline', declineInvitation);

// Club Head / Admin management
router.post('/', authorizeRoles(ROLES.ORGANIZER, ROLES.ADMIN), sendInvitation);
router.get('/club/:clubId', authorizeRoles(ROLES.ORGANIZER, ROLES.ADMIN), getClubInvitations);
router.delete('/:id', authorizeRoles(ROLES.ORGANIZER, ROLES.ADMIN), revokeInvitation);

export default router;
