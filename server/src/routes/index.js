import express from 'express';
import authRoutes from './authRoutes.js';
import eventRoutes from './eventRoutes.js';
import venueRoutes from './venueRoutes.js';
import adminRoutes from './adminRoutes.js';
import registrationRoutes from './registrationRoutes.js';
import feedbackRoutes from './feedbackRoutes.js';
import notificationRoutes from './notificationRoutes.js';
import userRoutes from './userRoutes.js';
import configRoutes from './configRoutes.js';
import clubRoutes from './clubRoutes.js';
import invitationRoutes from './invitationRoutes.js';
import mediaRoutes from './mediaRoutes.js';

const router = express.Router();

router.get('/health', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'EventNest API is running smoothly.',
    service: 'EventNest-backend',
    version: '1.1.0',
    timestamp: new Date().toISOString()
  });
});

router.use('/config', configRoutes);
router.use('/auth', authRoutes);
router.use('/events', eventRoutes);
router.use('/venues', venueRoutes);
router.use('/admin', adminRoutes);
router.use('/registrations', registrationRoutes);
router.use('/feedback', feedbackRoutes);
router.use('/notifications', notificationRoutes);
router.use('/users', userRoutes);
router.use('/clubs', clubRoutes);
router.use('/invitations', invitationRoutes);
router.use('/media', mediaRoutes);

export default router;
