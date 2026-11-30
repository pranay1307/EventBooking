import express from 'express';
import { submitFeedback, getEventFeedback } from '../controllers/feedbackController.js';
import { verifyToken } from '../middlewares/authMiddleware.js';

const router = express.Router();

router.get('/events/:eventId', getEventFeedback);
router.post('/events/:eventId', verifyToken, submitFeedback);

export default router;
