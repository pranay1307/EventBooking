import { v2 as cloudinary } from 'cloudinary';
import multer from 'multer';
import { config } from '../config/environment.js';
import { AppError } from '../utils/appError.js';

let isConfigured = false;
let testCloudinaryHandlers = null;

/**
 * Allows automated tests to intercept Cloudinary network calls deterministically
 * while exercising full Multer, magic-byte, dimension, and ownership checks.
 */
export const setTestCloudinaryHandlers = (handlers) => {
  testCloudinaryHandlers = handlers;
};

export const clearTestCloudinaryHandlers = () => {
  testCloudinaryHandlers = null;
};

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

/**
 * Inspect binary magic bytes & extract image dimensions (JPEG, PNG, WebP)
 * Rejects disguised executables, HTML/SVG payloads, and corrupt buffers.
 */
export const inspectImageBuffer = (buffer) => {
  if (!Buffer.isBuffer(buffer) || buffer.length < 24) {
    throw new AppError('Invalid or corrupted image file.', 400);
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A, IHDR at bytes 16..23
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    const width = buffer.readUInt32BE(16);
    const height = buffer.readUInt32BE(20);
    return { format: 'png', width, height };
  }

  // WebP: RIFF....WEBP
  if (
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP'
  ) {
    let width = 0;
    let height = 0;
    const chunkHeader = buffer.toString('ascii', 12, 16);
    if (chunkHeader === 'VP8 ' && buffer.length >= 30) {
      width = buffer.readUInt16LE(26) & 0x3fff;
      height = buffer.readUInt16LE(28) & 0x3fff;
    } else if (chunkHeader === 'VP8L' && buffer.length >= 25) {
      const b0 = buffer[21];
      const b1 = buffer[22];
      const b2 = buffer[23];
      const b3 = buffer[24];
      width = 1 + (((b1 & 0x3f) << 8) | b0);
      height = 1 + (((b3 & 0x0f) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6));
    } else if (chunkHeader === 'VP8X' && buffer.length >= 30) {
      width = 1 + (buffer[24] | (buffer[25] << 8) | (buffer[26] << 16));
      height = 1 + (buffer[27] | (buffer[28] << 8) | (buffer[29] << 16));
    }
    if (!width || !height) {
      throw new AppError('Corrupted or unsupported WebP image dimensions.', 400);
    }
    return { format: 'webp', width, height };
  }

  // JPEG: FF D8 FF ... scan SOF markers (FFC0..FFC3, FFC5..FFC7, FFC9..FFCB, FFCD..FFCF)
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    let offset = 2;
    while (offset + 4 < buffer.length) {
      if (buffer[offset] !== 0xff) break;
      const marker = buffer[offset + 1];
      offset += 2;
      // Standalone markers without length
      if (marker === 0xd8 || marker === 0xd9 || marker === 0x00 || (marker >= 0xd0 && marker <= 0xd7)) {
        continue;
      }
      if (offset + 2 > buffer.length) break;
      const segmentLength = buffer.readUInt16BE(offset);
      if (segmentLength < 2) break;

      const isSof =
        (marker >= 0xc0 && marker <= 0xc3) ||
        (marker >= 0xc5 && marker <= 0xc7) ||
        (marker >= 0xc9 && marker <= 0xcb) ||
        (marker >= 0xcd && marker <= 0xcf);

      if (isSof && offset + 7 <= buffer.length) {
        const height = buffer.readUInt16BE(offset + 3);
        const width = buffer.readUInt16BE(offset + 5);
        return { format: 'jpg', width, height };
      }
      offset += segmentLength;
    }
    throw new AppError('Corrupted JPEG image header — unable to read image dimensions.', 400);
  }

  throw new AppError(
    'Invalid image file content. File bytes do not match a valid JPEG, PNG, or WebP image.',
    400
  );
};

export const validateDecodedImage = (buffer) => {
  const meta = inspectImageBuffer(buffer);
  if (meta.width < 16 || meta.height < 16) {
    throw new AppError('Image dimensions are too small (minimum 16x16 pixels).', 400);
  }
  if (meta.width > 10000 || meta.height > 10000) {
    throw new AppError('Image dimensions exceed maximum allowed size (10000x10000 pixels).', 400);
  }
  return meta;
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
    fileSize: 5 * 1024 * 1024 // 5 MB max (further restricted to 2 MB for logos in controller)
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
 * Validates and uploads a buffer directly to Cloudinary using an upload stream
 */
export const uploadBufferToCloudinary = async (buffer, options = {}) => {
  const decoded = validateDecodedImage(buffer);

  if (testCloudinaryHandlers?.upload) {
    return testCloudinaryHandlers.upload(buffer, { ...options, decoded });
  }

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
      allowed_formats: ['jpg', 'jpeg', 'png', 'webp'],
      ...options
    };

    const uploadStream = cloudinary.uploader.upload_stream(uploadOptions, (error, result) => {
      if (error) {
        return reject(new AppError(`Media upload failed: ${error.message}`, 502));
      }
      resolve({
        url: result.secure_url,
        secureUrl: result.secure_url,
        publicId: result.public_id,
        format: result.format || decoded.format,
        width: result.width || decoded.width,
        height: result.height || decoded.height,
        bytes: result.bytes || buffer.length
      });
    });

    uploadStream.end(buffer);
  });
};

/**
 * Delete asset from Cloudinary
 */
export const deleteFromCloudinary = async (publicId) => {
  if (!publicId) return null;

  if (testCloudinaryHandlers?.destroy) {
    return testCloudinaryHandlers.destroy(publicId);
  }

  initCloudinary();
  if (!isConfigured) {
    throw new AppError('Cloudinary is not configured for media deletion.', 500);
  }

  const res = await cloudinary.uploader.destroy(publicId, { resource_type: 'image' });
  return res;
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
