import express from 'express';
import {
  handleSingleUpload,
  handleGalleryUpload,
  handleDeleteMedia
} from '../controllers/mediaController.js';
import { verifyToken, authorizeRoles } from '../middlewares/authMiddleware.js';
import { ROLES } from '../config/constants.js';

const router = express.Router();

router.use(verifyToken);

// Organizers and Admins can upload event/club media
router.post('/upload', authorizeRoles(ROLES.ORGANIZER, ROLES.ADMIN), handleSingleUpload);
router.post('/gallery', authorizeRoles(ROLES.ORGANIZER, ROLES.ADMIN), handleGalleryUpload);
router.delete('/', authorizeRoles(ROLES.ORGANIZER, ROLES.ADMIN), handleDeleteMedia);

export default router;
