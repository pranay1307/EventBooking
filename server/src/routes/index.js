import express from 'express';
import authRoutes from './authRoutes.js';

const router = express.Router();

router.get('/health', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'EventNext API is running smoothly.',
    timestamp: new Date().toISOString()
  });
});

router.use('/auth', authRoutes);

export default router;
