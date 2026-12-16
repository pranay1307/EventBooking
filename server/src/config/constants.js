export const ROLES = Object.freeze({
  STUDENT: 'Student',
  ORGANIZER: 'Organizer',
  ADMIN: 'Admin'
});

export const EVENT_STATUS = Object.freeze({
  DRAFT: 'DRAFT',
  PENDING_APPROVAL: 'PENDING_APPROVAL',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
  ONGOING: 'ONGOING',
  COMPLETED: 'COMPLETED',
  CANCELLED: 'CANCELLED'
});

export const REGISTRATION_STATUS = Object.freeze({
  REGISTERED: 'REGISTERED',
  ATTENDED: 'ATTENDED',
  CANCELLED: 'CANCELLED'
});

export const EVENT_CATEGORIES = Object.freeze([
  'Technical',
  'Cultural',
  'Sports',
  'Workshop',
  'Seminar',
  'Hackathon'
]);

export const STUDENT_DEPARTMENTS = Object.freeze([
  'CSE',
  'CS',
  'IT',
  'CSIT',
  'ECE',
  'EN',
  'ME',
  'CE',
  'Pharmacy',
  'MCA',
  'MBA'
]);

export const DEPARTMENTS = Object.freeze([
  ...STUDENT_DEPARTMENTS,
  'Administration'
]);

export const ACADEMIC_YEARS = Object.freeze([1, 2, 3, 4]);

export const SECTIONS = Object.freeze(['A', 'B', 'C', 'D', 'E', 'F']);

export const OTP_CONFIG = Object.freeze({
  LENGTH: 6,
  EXPIRES_IN_MS: 5 * 60 * 1000, // 5 minutes
  RESEND_COOLDOWN_MS: 60 * 1000, // 60 seconds
  MAX_ATTEMPTS: 5
});
