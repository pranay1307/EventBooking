import { getOrCreateCampusConfig } from '../models/CampusConfig.js';
import { recordAuditLog } from '../models/AuditLog.js';
import { verifyAndAttachMediaAssets, safeCleanupReplacedMedia } from './mediaController.js';
import { AppError } from '../utils/appError.js';
import { catchAsync } from '../utils/catchAsync.js';

export const getPublicConfig = catchAsync(async (req, res) => {
  const campusConfig = await getOrCreateCampusConfig();

  res.status(200).json({
    success: true,
    data: {
      campusName: campusConfig.campusName,
      campusTagline: campusConfig.campusTagline,
      locationLabel: campusConfig.locationLabel,
      allowedEmailDomains: campusConfig.allowedEmailDomains,
      departments: campusConfig.departments,
      courses: campusConfig.courses || ['B.Tech', 'M.Tech', 'MCA', 'MBA', 'B.Pharm'],
      academicStructure: campusConfig.academicStructure || [],
      academicYears: campusConfig.academicYears,
      sections: campusConfig.sections,
      eventCategories: campusConfig.eventCategories,
      eligibilityRules: campusConfig.eligibilityRules || 'Open to all verified enrolled students',
      ticketPrefix: campusConfig.ticketPrefix,
      checkInSettings: campusConfig.checkInSettings || { openMinutesBefore: 60, closeMinutesAfter: 120 },
      contactInfo: campusConfig.contactInfo,
      branding: campusConfig.branding
    }
  });
});

export const updateCampusConfig = catchAsync(async (req, res, next) => {
  const {
    campusName,
    campusTagline,
    locationLabel,
    allowedEmailDomains,
    departments,
    courses,
    academicStructure,
    academicYears,
    sections,
    eventCategories,
    eligibilityRules,
    ticketPrefix,
    checkInSettings,
    contactInfo,
    branding
  } = req.body;

  const campusConfig = await getOrCreateCampusConfig();

  if (campusName !== undefined) {
    if (!String(campusName).trim()) return next(new AppError('Campus name cannot be empty.', 400));
    campusConfig.campusName = String(campusName).trim();
  }
  if (campusTagline !== undefined) campusConfig.campusTagline = String(campusTagline).trim();
  if (locationLabel !== undefined) campusConfig.locationLabel = String(locationLabel).trim();

  if (Array.isArray(allowedEmailDomains) && allowedEmailDomains.length > 0) {
    campusConfig.allowedEmailDomains = allowedEmailDomains
      .map((d) => String(d).trim().toLowerCase())
      .filter(Boolean);
  }
  if (Array.isArray(departments) && departments.length > 0) {
    campusConfig.departments = [...new Set(departments.map((d) => String(d).trim()).filter(Boolean))];
  }
  if (Array.isArray(courses) && courses.length > 0) {
    campusConfig.courses = [...new Set(courses.map((c) => String(c).trim()).filter(Boolean))];
  }
  if (Array.isArray(academicStructure)) {
    const normalizedStructure = academicStructure
      .filter((item) => item && String(item.course || '').trim())
      .map((item) => ({
        course: String(item.course).trim(),
        departments: [...new Set((item.departments || []).map((d) => String(d).trim()).filter(Boolean))],
        academicYears: [...new Set((item.academicYears || []).map(Number).filter((y) => Number.isInteger(y) && y > 0 && y <= 10))].sort((a, b) => a - b),
        sections: [...new Set((item.sections || []).map((s) => String(s).trim().toUpperCase()).filter(Boolean))]
      }));
    campusConfig.academicStructure = normalizedStructure;
  }
  if (Array.isArray(academicYears) && academicYears.length > 0) {
    const validYears = [...new Set(academicYears.map((y) => Number(y)).filter((y) => Number.isInteger(y) && y > 0 && y <= 10))].sort((a, b) => a - b);
    if (validYears.length === 0) return next(new AppError('At least one valid academic year is required.', 400));
    campusConfig.academicYears = validYears;
  }
  if (Array.isArray(sections) && sections.length > 0) {
    campusConfig.sections = [...new Set(sections.map((s) => String(s).trim().toUpperCase()).filter(Boolean))];
  }
  if (Array.isArray(eventCategories) && eventCategories.length > 0) {
    campusConfig.eventCategories = [...new Set(eventCategories.map((c) => String(c).trim()).filter(Boolean))];
  }
  if (eligibilityRules !== undefined) {
    campusConfig.eligibilityRules = String(eligibilityRules).trim();
  }
  if (ticketPrefix !== undefined) {
    const cleanPrefix = String(ticketPrefix).trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
    if (!cleanPrefix) return next(new AppError('Ticket prefix must contain alphanumeric characters.', 400));
    campusConfig.ticketPrefix = cleanPrefix;
  }

  if (checkInSettings && typeof checkInSettings === 'object') {
    const openM = Number(checkInSettings.openMinutesBefore);
    const closeM = Number(checkInSettings.closeMinutesAfter);
    if ((!Number.isNaN(openM) && (openM < 0 || openM > 1440)) || (!Number.isNaN(closeM) && (closeM < 0 || closeM > 1440))) {
      return next(new AppError('Check-in windows must be between 0 and 1440 minutes.', 400));
    }
    campusConfig.checkInSettings = {
      openMinutesBefore: !Number.isNaN(openM) && openM >= 0 ? openM : (campusConfig.checkInSettings?.openMinutesBefore ?? 60),
      closeMinutesAfter: !Number.isNaN(closeM) && closeM >= 0 ? closeM : (campusConfig.checkInSettings?.closeMinutesAfter ?? 120)
    };
  }

  if (contactInfo && typeof contactInfo === 'object') {
    campusConfig.contactInfo = {
      ...campusConfig.contactInfo.toObject?.() || campusConfig.contactInfo,
      ...(contactInfo.officeName !== undefined && { officeName: String(contactInfo.officeName).trim() }),
      ...(contactInfo.officeLocation !== undefined && { officeLocation: String(contactInfo.officeLocation).trim() }),
      ...(contactInfo.supportEmail !== undefined && { supportEmail: String(contactInfo.supportEmail).trim() }),
      ...(contactInfo.helpline !== undefined && { helpline: String(contactInfo.helpline).trim() })
    };
  }

  const oldPublicIds = [];
  if (branding && typeof branding === 'object') {
    const currentBranding = campusConfig.branding?.toObject?.() || campusConfig.branding || {};
    const nextLogoUrl = branding.collegeLogoUrl !== undefined ? String(branding.collegeLogoUrl || '').trim() : (currentBranding.collegeLogoUrl || '');
    const nextLogoPublicId =
      branding.collegeLogoPublicId !== undefined
        ? String(branding.collegeLogoPublicId || '').trim()
        : (!nextLogoUrl ? '' : (currentBranding.collegeLogoPublicId || ''));

    if (currentBranding.collegeLogoPublicId && currentBranding.collegeLogoPublicId !== nextLogoPublicId) {
      oldPublicIds.push(currentBranding.collegeLogoPublicId);
    }

    if (nextLogoPublicId) {
      await verifyAndAttachMediaAssets({
        user: req.user,
        entries: [{ publicId: nextLogoPublicId, assetType: 'campus-logo' }],
        resourceType: 'CAMPUS_CONFIG',
        resourceId: campusConfig._id
      });
    }

    campusConfig.branding = {
      collegeLogoUrl: nextLogoUrl,
      collegeLogoPublicId: nextLogoPublicId,
      disclaimer:
        branding.disclaimer !== undefined
          ? String(branding.disclaimer).trim()
          : (currentBranding.disclaimer || '')
    };
  }

  await campusConfig.save();

  if (oldPublicIds.length > 0) {
    await safeCleanupReplacedMedia(oldPublicIds);
  }

  await recordAuditLog({
    actorId: req.user._id,
    category: 'CONFIG',
    action: 'CAMPUS_CONFIG_UPDATED',
    scope: 'CAMPUS',
    metadata: {
      campusName: campusConfig.campusName,
      ticketPrefix: campusConfig.ticketPrefix,
      categoriesCount: campusConfig.eventCategories?.length || 0,
      departmentsCount: campusConfig.departments?.length || 0
    }
  });

  res.status(200).json({
    success: true,
    message: 'Campus configuration updated successfully.',
    data: campusConfig
  });
});
