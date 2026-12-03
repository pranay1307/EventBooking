import express from 'express';
import {
  sendInvitation,
  getClubInvitations,
  getMyInvitations,
  acceptInvitation,
  declineInvitation,
  revokeInvitation,
  resendInvitation
} from '../controllers/invitationController.js';
import { verifyToken, requireClubHeadCapability } from '../middlewares/authMiddleware.js';

const router = express.Router();

router.use(verifyToken);

// Student actions on their own invitations
router.get('/my', getMyInvitations);
router.post('/:id/accept', acceptInvitation);
router.post('/:id/decline', declineInvitation);

// Club Head / Admin management (scoped club head check enforced in controller)
router.post('/', requireClubHeadCapability, sendInvitation);
router.get('/club/:clubId', requireClubHeadCapability, getClubInvitations);
router.post('/:id/resend', requireClubHeadCapability, resendInvitation);
router.delete('/:id', requireClubHeadCapability, revokeInvitation);

export default router;
