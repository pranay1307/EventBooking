import { v2 as cloudinary } from 'cloudinary';
import multer from 'multer';
import { config } from '../config/environment.js';
import { AppError } from '../utils/appError.js';

let isConfigured = false;

export const initCloudinary = () => {
  if (!isConfigured) {
    if (config.cloudinary.cloudName && config.cloudinary.apiKey && config.cloudinary.apiSecret) {
      cloudinary.config({
        cloud_name: config.cloudinary.cloudName,
        api_key: config.cloudinary.apiKey,
        api_secret: config.cloudinary.apiSecret,
        secure: true
      });
      isConfigured = true;
    }
  }
  return isConfigured;
};

// Memory storage for secure stream upload to Cloudinary (no local disk residue)
const storage = multer.memoryStorage();

const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

const fileFilter = (req, file, cb) => {
  if (ALLOWED_MIME_TYPES.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new AppError('Invalid image format. Only JPEG, PNG, and WebP are supported.', 400), false);
  }
};

export const uploadSingleImage = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024 // 5 MB max
  }
}).single('image');

export const uploadGalleryImages = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 5 // Maximum 5 photos
  }
}).array('gallery', 5);

/**
 * Uploads a buffer directly to Cloudinary using an upload stream
 */
export const uploadBufferToCloudinary = (buffer, options = {}) => {
  return new Promise((resolve, reject) => {
    initCloudinary();

    if (!isConfigured) {
      return reject(
        new AppError(
          'Cloudinary is not configured. Please ensure CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET are set in server/.env.',
          500
        )
      );
    }

    const uploadOptions = {
      folder: options.folder || 'eventnest',
      resource_type: 'image',
      ...options
    };

    const uploadStream = cloudinary.uploader.upload_stream(uploadOptions, (error, result) => {
      if (error) {
        return reject(new AppError(`Media upload failed: ${error.message}`, 502));
      }
      resolve({
        url: result.secure_url,
        publicId: result.public_id,
        format: result.format,
        width: result.width,
        height: result.height,
        bytes: result.bytes
      });
    });

    uploadStream.end(buffer);
  });
};

/**
 * Delete asset from Cloudinary
 */
export const deleteFromCloudinary = async (publicId) => {
  if (!publicId) return;
  initCloudinary();
  try {
    return await cloudinary.uploader.destroy(publicId);
  } catch (err) {
    console.error('[Cloudinary Deletion Error]', err.message);
  }
};

/**
 * Verify Cloudinary connection without exposing secrets (EN-F004)
 */
export const verifyCloudinaryConnection = async () => {
  initCloudinary();
  if (!isConfigured) {
    return {
      verified: false,
      message: 'Cloudinary environment variables missing.'
    };
  }

  try {
    const pingRes = await cloudinary.api.ping();
    return {
      verified: pingRes.status === 'ok',
      cloudName: config.cloudinary.cloudName,
      message: 'Cloudinary connection and authentication verified successfully.'
    };
  } catch (err) {
    return {
      verified: false,
      message: `Cloudinary ping failed: ${err.message}`
    };
  }
};
