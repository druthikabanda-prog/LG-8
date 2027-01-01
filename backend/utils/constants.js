const ROLES = Object.freeze({
  ADMIN: 'admin',
  OFFICER: 'officer',
  COMPANY: 'company',
  STUDENT: 'student',
});

const BRANCHES = Object.freeze([
  'CSE',
  'IT',
  'ECE',
  'EEE',
  'MECH',
  'CIVIL',
  'AIML',
  'DS',
  'CHEM',
  'OTHER',
]);

const APPLICATION_STATUSES = Object.freeze([
  'applied',
  'shortlisted',
  'selected',
  'rejected',
]);

const COMPANY_APPROVAL_STATUSES = Object.freeze([
  'pending',
  'approved',
  'rejected',
]);

const JOB_STATUSES = Object.freeze([
  'pending',
  'approved',
  'rejected',
  'closed',
]);

const DRIVE_STATUSES = Object.freeze([
  'scheduled',
  'ongoing',
  'completed',
  'cancelled',
]);

const DRIVE_MODES = Object.freeze([
  'on-campus',
  'virtual',
  'hybrid',
]);

const WORK_MODES = Object.freeze([
  'on-site',
  'remote',
  'hybrid',
]);

const JOB_TYPES = Object.freeze([
  'full-time',
  'internship',
  'internship-ppo',
]);

const OFFER_STATUSES = Object.freeze([
  'sent',
  'accepted',
  'declined',
  'expired',
  'withdrawn',
]);

const INTERVIEW_RESULTS = Object.freeze([
  'pending',
  'passed',
  'failed',
  'rescheduled',
  'no-show',
]);

module.exports = {
  ROLES,
  BRANCHES,
  APPLICATION_STATUSES,
  COMPANY_APPROVAL_STATUSES,
  JOB_STATUSES,
  DRIVE_STATUSES,
  DRIVE_MODES,
  WORK_MODES,
  JOB_TYPES,
  OFFER_STATUSES,
  INTERVIEW_RESULTS,
};
