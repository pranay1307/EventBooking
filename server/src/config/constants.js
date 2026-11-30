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

export const DEPARTMENTS = Object.freeze([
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
  'MBA',
  'Administration'
]);
