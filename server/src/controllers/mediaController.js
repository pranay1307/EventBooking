import {
  uploadSingleImage,
  uploadGalleryImages,
  uploadBufferToCloudinary,
  deleteFromCloudinary
} from '../services/cloudinaryService.js';
import { AppError } from '../utils/appError.js';
import { catchAsync } from '../utils/catchAsync.js';

/**
 * Handle single image upload (poster, logo, etc.)
 */
export const handleSingleUpload = (req, res, next) => {
  uploadSingleImage(req, res, async (err) => {
    if (err) {
      return next(new AppError(err.message, 400));
    }

    if (!req.file) {
      return next(new AppError('No image file was provided for upload.', 400));
    }

    const type = req.query.type || req.body.type || 'poster';

    // Enforce 2MB size limit on logos
    if (['club-logo', 'event-logo', 'campus-logo'].includes(type) && req.file.size > 2 * 1024 * 1024) {
      return next(new AppError('Logo file size cannot exceed 2 MB.', 400));
    }

    // Enforce 5MB size limit on posters
    if (type === 'poster' && req.file.size > 5 * 1024 * 1024) {
      return next(new AppError('Event poster file size cannot exceed 5 MB.', 400));
    }

    try {
      const folder = `eventnest/${type}`;
      const result = await uploadBufferToCloudinary(req.file.buffer, { folder });

      res.status(200).json({
        success: true,
        message: 'Image uploaded successfully.',
        data: result
      });
    } catch (uploadErr) {
      next(uploadErr);
    }
  });
};

/**
 * Handle event photo gallery upload (up to 5 images, max 5MB each)
 */
export const handleGalleryUpload = (req, res, next) => {
  uploadGalleryImages(req, res, async (err) => {
    if (err) {
      return next(new AppError(err.message, 400));
    }

    if (!req.files || req.files.length === 0) {
      return next(new AppError('Please select at least one photograph for the event gallery.', 400));
    }

    try {
      const uploadPromises = req.files.map((file) =>
        uploadBufferToCloudinary(file.buffer, { folder: 'eventnest/gallery' })
      );

      const results = await Promise.all(uploadPromises);

      res.status(200).json({
        success: true,
        count: results.length,
        message: `${results.length} gallery photographs uploaded successfully.`,
        data: results
      });
    } catch (uploadErr) {
      next(uploadErr);
    }
  });
};

/**
 * Delete a media asset by publicId
 */
export const handleDeleteMedia = catchAsync(async (req, res, next) => {
  const { publicId } = req.body;
  if (!publicId) {
    return next(new AppError('Public ID of the media asset is required.', 400));
  }

  await deleteFromCloudinary(publicId);

  res.status(200).json({
    success: true,
    message: 'Media asset deleted successfully.'
  });
});
