import express from 'express';
import {
  handleSingleUpload,
  handleGalleryUpload,
  handleDeleteMedia
} from '../controllers/mediaController.js';
import { verifyToken, requireOrganizerCapability } from '../middlewares/authMiddleware.js';
import { mediaUploadLimiter } from '../middlewares/rateLimiter.js';

const router = express.Router();

router.use(verifyToken);

// Authenticated Organizers, Club Heads, and Admins only (Volunteers & Students blocked in controller/middleware)
router.post('/upload', mediaUploadLimiter, requireOrganizerCapability, handleSingleUpload);
router.post('/gallery', mediaUploadLimiter, requireOrganizerCapability, handleGalleryUpload);
router.delete('/', requireOrganizerCapability, handleDeleteMedia);

export default router;
