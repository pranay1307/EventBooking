import {
  uploadSingleImage,
  uploadGalleryImages,
  uploadBufferToCloudinary,
  deleteFromCloudinary
} from '../services/cloudinaryService.js';
import { MediaAsset } from '../models/MediaAsset.js';
import { Event } from '../models/Event.js';
import { Club } from '../models/Club.js';
import { CampusConfig } from '../models/CampusConfig.js';
import {
  authorizeClubManagement,
  validateClubEventCreationAuthority,
  evaluateEventPermission,
  getUserCapabilities
} from '../services/authorizationService.js';
import { ROLES } from '../config/constants.js';
import { AppError } from '../utils/appError.js';
import { catchAsync } from '../utils/catchAsync.js';

const ALLOWED_MEDIA_TYPES = ['poster', 'event-logo', 'club-logo', 'campus-logo', 'gallery'];

const countPublicIdReferences = async (publicId) => {
  if (!publicId) return { total: 0, events: [], clubs: [], configs: [] };

  const [events, clubs, configs] = await Promise.all([
    Event.find({
      $or: [
        { posterPublicId: publicId },
        { logoPublicId: publicId },
        { 'gallery.publicId': publicId }
      ]
    }).select('_id title organizerRef clubRef status teamAssignments'),
    Club.find({ logoPublicId: publicId }).select('_id name heads status validUntil'),
    CampusConfig.find({ 'branding.collegeLogoPublicId': publicId }).select('_id key')
  ]);

  return {
    total: events.length + clubs.length + configs.length,
    events,
    clubs,
    configs
  };
};

const authorizeMediaUploadContext = async (user, { type, eventId, clubId, galleryFileCount = 0 }) => {
  if (!ALLOWED_MEDIA_TYPES.includes(type)) {
    throw new AppError(`Invalid media type "${type}".`, 400);
  }

  // Campus logo strictly Admin-only
  if (type === 'campus-logo') {
    if (user.role !== ROLES.ADMIN) {
      throw new AppError('Forbidden: Only administrators can upload institutional branding logos.', 403);
    }
    return { resourceType: 'CAMPUS_CONFIG', resourceId: undefined, clubRef: undefined };
  }

  // Club logo requires Club Head of that club or Admin
  if (type === 'club-logo') {
    if (clubId) {
      const club = await authorizeClubManagement(user, clubId);
      return { resourceType: 'CLUB', resourceId: club._id, clubRef: club._id };
    }
    if (user.role !== ROLES.ADMIN) {
      throw new AppError('Forbidden: Club ID is required or administrator privileges are needed to upload a club logo.', 403);
    }
    return { resourceType: 'UNATTACHED', resourceId: undefined, clubRef: undefined };
  }

  // Event media (poster, event-logo, gallery)
  if (eventId) {
    const event = await Event.findById(eventId);
    if (!event) {
      throw new AppError('Target event not found.', 404);
    }
    const perm = await evaluateEventPermission(user, event, 'MANAGE_MEDIA');
    if (!perm.allowed) {
      throw new AppError(perm.reason || 'Forbidden: You do not have permission to manage media for this event.', 403);
    }
    if (type === 'gallery') {
      const currentCount = Array.isArray(event.gallery) ? event.gallery.length : 0;
      if (currentCount + galleryFileCount > 5) {
        throw new AppError(
          `Gallery limit exceeded. Event already has ${currentCount} photo(s); maximum allowed is 5.`,
          400
        );
      }
    }
    return { resourceType: 'EVENT', resourceId: event._id, clubRef: event.clubRef || undefined };
  }

  if (clubId) {
    const club = await validateClubEventCreationAuthority(user, clubId);
    return { resourceType: 'UNATTACHED', resourceId: undefined, clubRef: club._id };
  }

  // Pre-creation event upload without clubId/eventId yet: must hold organizer/head capability (blocks pure volunteers & students)
  const caps = await getUserCapabilities(user);
  if (!caps.canAccessOrganizerPortal) {
    throw new AppError('Forbidden: Attendance volunteers and students cannot upload event media.', 403);
  }

  return { resourceType: 'UNATTACHED', resourceId: undefined, clubRef: undefined };
};

/**
 * Verifies that any client-submitted publicId belongs to an asset the user uploaded or is already
 * attached to the target resource — preventing arbitrary Cloudinary publicId claims (GC-001).
 */
export const verifyAndAttachMediaAssets = async ({
  user,
  entries = [], // [{ url, publicId, assetType }]
  resourceType,
  resourceId,
  clubRef
}) => {
  for (const entry of entries) {
    if (!entry || !entry.publicId) continue;

    const cleanPublicId = String(entry.publicId).trim();
    const asset = await MediaAsset.findOne({ publicId: cleanPublicId });

    if (!asset) {
      // Allow ONLY if the target resource already holds this legacy publicId
      let alreadyOnTarget = false;
      if (resourceType === 'EVENT' && resourceId) {
        alreadyOnTarget = Boolean(
          await Event.exists({
            _id: resourceId,
            $or: [
              { posterPublicId: cleanPublicId },
              { logoPublicId: cleanPublicId },
              { 'gallery.publicId': cleanPublicId }
            ]
          })
        );
      } else if (resourceType === 'CLUB' && resourceId) {
        alreadyOnTarget = Boolean(await Club.exists({ _id: resourceId, logoPublicId: cleanPublicId }));
      } else if (resourceType === 'CAMPUS_CONFIG') {
        alreadyOnTarget = Boolean(await CampusConfig.exists({ 'branding.collegeLogoPublicId': cleanPublicId }));
      }

      if (!alreadyOnTarget && user.role !== ROLES.ADMIN) {
        throw new AppError(
          `Forbidden: Media asset "${cleanPublicId}" is unregistered and cannot be claimed.`,
          403
        );
      }
      continue;
    }

    if (asset.status === 'DELETED') {
      throw new AppError('Referenced media asset has already been deleted.', 400);
    }

    // Verify ownership/scope of this MediaAsset
    if (user.role !== ROLES.ADMIN) {
      const sameUploader = asset.uploadedBy.toString() === user._id.toString();
      const sameResource =
        resourceId &&
        asset.resourceType === resourceType &&
        asset.resourceId?.toString() === resourceId.toString();
      const sameClub = clubRef && asset.clubRef?.toString() === clubRef.toString();

      if (!sameUploader && !sameResource && !sameClub) {
        throw new AppError('Forbidden: You are not authorized to attach another user’s media asset.', 403);
      }
    }

    // Bind resource metadata once validated
    if (resourceType && asset.resourceType === 'UNATTACHED') {
      asset.resourceType = resourceType;
      if (resourceId) asset.resourceId = resourceId;
      if (clubRef) asset.clubRef = clubRef;
      asset.status = 'ACTIVE';
      await asset.save();
    }
  }
};

/**
 * Safely cleans up old Cloudinary publicIds AFTER DB update succeeded and ONLY if no resource still references them.
 */
export const safeCleanupReplacedMedia = async (oldPublicIds = []) => {
  const uniqueIds = [...new Set(oldPublicIds.filter((id) => typeof id === 'string' && id.trim().length > 0))];
  for (const publicId of uniqueIds) {
    try {
      const refs = await countPublicIdReferences(publicId);
      if (refs.total > 0) {
        // Still referenced by another resource — do NOT destroy
        continue;
      }

      await deleteFromCloudinary(publicId);
      await MediaAsset.updateOne({ publicId }, { $set: { status: 'DELETED' } });
    } catch (err) {
      // Mark ORPHANED for retry without rolling back committed DB state
      await MediaAsset.updateOne({ publicId }, { $set: { status: 'ORPHANED' } }).catch(() => {});
      console.error(`[Media Cleanup Deferred] publicId=${publicId}: ${err.message}`);
    }
  }
};

/**
 * Handle single image upload (poster, event-logo, club-logo, campus-logo)
 */
export const handleSingleUpload = (req, res, next) => {
  uploadSingleImage(req, res, async (err) => {
    if (err) {
      return next(new AppError(err.message, 400));
    }

    if (!req.file) {
      return next(new AppError('No image file was provided for upload.', 400));
    }

    const type = String(req.query.type || req.body?.type || 'poster').trim();
    const eventId = req.query.eventId || req.body?.eventId;
    const clubId = req.query.clubId || req.body?.clubId;

    try {
      const context = await authorizeMediaUploadContext(req.user, { type, eventId, clubId });

      // Enforce 2MB size limit on logos, 5MB on posters
      if (['club-logo', 'event-logo', 'campus-logo'].includes(type) && req.file.size > 2 * 1024 * 1024) {
        return next(new AppError('Logo file size cannot exceed 2 MB.', 400));
      }
      if (type === 'poster' && req.file.size > 5 * 1024 * 1024) {
        return next(new AppError('Event poster file size cannot exceed 5 MB.', 400));
      }

      const folder = `eventnest/${type}`;
      const result = await uploadBufferToCloudinary(req.file.buffer, { folder });

      const asset = await MediaAsset.create({
        publicId: result.publicId,
        url: result.secureUrl || result.url,
        assetType: type,
        uploadedBy: req.user._id,
        resourceType: context.resourceType,
        resourceId: context.resourceId,
        clubRef: context.clubRef,
        format: result.format,
        width: result.width,
        height: result.height,
        bytes: result.bytes,
        status: 'ACTIVE'
      });

      res.status(200).json({
        success: true,
        message: 'Image uploaded successfully.',
        data: {
          ...result,
          url: asset.url,
          secureUrl: asset.url,
          assetId: asset._id
        }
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

    const eventId = req.query.eventId || req.body?.eventId;
    const clubId = req.query.clubId || req.body?.clubId;

    try {
      const context = await authorizeMediaUploadContext(req.user, {
        type: 'gallery',
        eventId,
        clubId,
        galleryFileCount: req.files.length
      });

      const uploadPromises = req.files.map((file) =>
        uploadBufferToCloudinary(file.buffer, { folder: 'eventnest/gallery' })
      );

      const results = await Promise.all(uploadPromises);

      const assetDocs = await MediaAsset.insertMany(
        results.map((r) => ({
          publicId: r.publicId,
          url: r.secureUrl || r.url,
          assetType: 'gallery',
          uploadedBy: req.user._id,
          resourceType: context.resourceType,
          resourceId: context.resourceId,
          clubRef: context.clubRef,
          format: r.format,
          width: r.width,
          height: r.height,
          bytes: r.bytes,
          status: 'ACTIVE'
        }))
      );

      res.status(200).json({
        success: true,
        count: results.length,
        message: `${results.length} gallery photograph(s) uploaded successfully.`,
        data: results.map((r, idx) => ({
          ...r,
          url: assetDocs[idx].url,
          secureUrl: assetDocs[idx].url,
          assetId: assetDocs[idx]._id
        }))
      });
    } catch (uploadErr) {
      next(uploadErr);
    }
  });
};

/**
 * Ownership-protected deletion of an unreferenced Cloudinary media asset (GC-001)
 */
export const handleDeleteMedia = catchAsync(async (req, res, next) => {
  const { publicId } = req.body || {};
  if (!publicId || typeof publicId !== 'string' || !publicId.trim()) {
    return next(new AppError('Public ID of the media asset is required.', 400));
  }

  const cleanPublicId = publicId.trim();
  const [asset, refs] = await Promise.all([
    MediaAsset.findOne({ publicId: cleanPublicId }),
    countPublicIdReferences(cleanPublicId)
  ]);

  if (!asset && refs.total === 0) {
    return next(new AppError('Media asset not found or not managed by EventNest.', 404));
  }

  // Verify caller authorization against owning resource(s) — NEVER authorize solely via global Organizer role
  if (req.user.role !== ROLES.ADMIN) {
    if (asset?.assetType === 'campus-logo' || refs.configs.length > 0) {
      return next(new AppError('Forbidden: Only administrators can delete institutional branding media.', 403));
    }

    for (const evt of refs.events) {
      const perm = await evaluateEventPermission(req.user, evt, 'MANAGE_MEDIA');
      if (!perm.allowed) {
        return next(new AppError('Forbidden: You do not have permission to delete media used by this event.', 403));
      }
    }

    for (const club of refs.clubs) {
      await authorizeClubManagement(req.user, club);
    }

    if (refs.total === 0 && asset) {
      const isUploader = asset.uploadedBy.toString() === req.user._id.toString();
      let allowedViaResource = false;

      if (asset.resourceType === 'EVENT' && asset.resourceId) {
        const evt = await Event.findById(asset.resourceId);
        if (evt) {
          const perm = await evaluateEventPermission(req.user, evt, 'MANAGE_MEDIA');
          allowedViaResource = perm.allowed;
        }
      } else if (asset.resourceType === 'CLUB' && asset.resourceId) {
        try {
          await authorizeClubManagement(req.user, asset.resourceId);
          allowedViaResource = true;
        } catch {
          allowedViaResource = false;
        }
      }

      if (!isUploader && !allowedViaResource) {
        return next(new AppError('Forbidden: You do not own this media asset.', 403));
      }

      // Also reject if caller is a volunteer or lost organizer permissions
      const caps = await getUserCapabilities(req.user);
      if (!caps.canAccessOrganizerPortal) {
        return next(new AppError('Forbidden: Insufficient privileges to delete media assets.', 403));
      }
    }
  }

  // Prevent deletion if still actively referenced by any Event, Club, or CampusConfig
  if (refs.total > 0) {
    return next(
      new AppError(
        'Cannot delete media asset while it is still referenced by an event, club, or campus configuration. Detach or replace it first.',
        409
      )
    );
  }

  await deleteFromCloudinary(cleanPublicId);

  if (asset) {
    asset.status = 'DELETED';
    await asset.save();
  }

  res.status(200).json({
    success: true,
    message: 'Media asset deleted successfully.'
  });
});
