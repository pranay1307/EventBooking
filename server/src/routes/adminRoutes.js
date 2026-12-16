import express from 'express';
import {
  getProposals,
  reviewProposal,
  getUsers,
  updateUserRole,
  updateUserAcademicProfile,
  toggleUserStatus,
  getAnalyticsOverview,
  getAuditLogs,
  getPendingAmendments,
  reviewAmendment
} from '../controllers/adminController.js';
import { updateCampusConfig } from '../controllers/configController.js';
import { verifyToken, authorizeRoles } from '../middlewares/authMiddleware.js';
import { ROLES } from '../config/constants.js';

const router = express.Router();

// All admin routes require Admin role
router.use(verifyToken, authorizeRoles(ROLES.ADMIN));

router.get('/proposals', getProposals);
router.patch('/proposals/:id/review', reviewProposal);
router.get('/amendments', getPendingAmendments);
router.patch('/events/:id/amendment', reviewAmendment);

router.get('/users', getUsers);
router.patch('/users/:id/role', updateUserRole);
router.patch('/users/:id/academic', updateUserAcademicProfile);
router.patch('/users/:id/status', toggleUserStatus);

router.get('/analytics/overview', getAnalyticsOverview);
router.get('/audit-logs', getAuditLogs);
router.put('/config', updateCampusConfig);

export default router;
