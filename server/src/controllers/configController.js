import { getOrCreateCampusConfig } from '../models/CampusConfig.js';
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
      academicYears: campusConfig.academicYears,
      sections: campusConfig.sections,
      eventCategories: campusConfig.eventCategories,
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
    academicYears,
    sections,
    eventCategories,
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
    campusConfig.departments = departments.map((d) => String(d).trim()).filter(Boolean);
  }
  if (Array.isArray(academicYears) && academicYears.length > 0) {
    campusConfig.academicYears = academicYears.map((y) => Number(y)).filter((y) => !Number.isNaN(y) && y > 0);
  }
  if (Array.isArray(sections) && sections.length > 0) {
    campusConfig.sections = sections.map((s) => String(s).trim().toUpperCase()).filter(Boolean);
  }
  if (Array.isArray(eventCategories) && eventCategories.length > 0) {
    campusConfig.eventCategories = eventCategories.map((c) => String(c).trim()).filter(Boolean);
  }
  if (ticketPrefix !== undefined) {
    const cleanPrefix = String(ticketPrefix).trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
    if (!cleanPrefix) return next(new AppError('Ticket prefix must contain alphanumeric characters.', 400));
    campusConfig.ticketPrefix = cleanPrefix;
  }

  if (checkInSettings && typeof checkInSettings === 'object') {
    const openM = Number(checkInSettings.openMinutesBefore);
    const closeM = Number(checkInSettings.closeMinutesAfter);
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

  if (branding && typeof branding === 'object' && branding.disclaimer !== undefined) {
    campusConfig.branding = {
      disclaimer: String(branding.disclaimer).trim()
    };
  }

  await campusConfig.save();

  res.status(200).json({
    success: true,
    message: 'Campus configuration updated successfully.',
    data: campusConfig
  });
});
