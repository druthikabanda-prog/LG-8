const express = require('express');
const { body, param } = require('express-validator');
const jobController = require('../controllers/jobController');
const applicationController = require('../controllers/applicationController');
const { authenticate, optionalAuth, authorize } = require('../middleware/auth');
const { handleValidation } = require('../middleware/validate');
const { ROLES, BRANCHES, WORK_MODES, JOB_TYPES } = require('../utils/constants');

const router = express.Router();

// Listing & detail (public / student / company / officer / admin aware)
router.get('/', optionalAuth, jobController.listJobs);

router.get(
  '/:id',
  optionalAuth,
  [param('id').isMongoId().withMessage('Invalid job ID.')],
  handleValidation,
  jobController.getJobById
);

router.get(
  '/:id/eligibility',
  authenticate,
  authorize(ROLES.STUDENT),
  [param('id').isMongoId().withMessage('Invalid job ID.')],
  handleValidation,
  jobController.checkJobEligibility
);

router.post(
  '/',
  authenticate,
  authorize(ROLES.COMPANY, ROLES.ADMIN, ROLES.OFFICER),
  [
    body('title').trim().isLength({ min: 3, max: 120 }).withMessage('Job title must be 3–120 characters.'),
    body('description').trim().isLength({ min: 10, max: 3000 }).withMessage('Description must be at least 10 characters.'),
    body('location').trim().isLength({ min: 2, max: 120 }).withMessage('Location is required.'),
    body('workMode').optional().isIn(WORK_MODES).withMessage('Invalid work mode.'),
    body('jobType').optional().isIn(JOB_TYPES).withMessage('Invalid job type.'),
    body('packageLpa').isFloat({ gt: 0, max: 500 }).withMessage('Salary package must be a positive number.'),
    body('openings').optional().isInt({ min: 1, max: 5000 }).withMessage('Openings must be at least 1.'),
    body('deadline').isISO8601().withMessage('Deadline must be a valid date (YYYY-MM-DD).'),
    body('eligibility.minCgpa').optional().isFloat({ min: 0, max: 10 }).withMessage('Minimum CGPA must be 0–10.'),
    body('eligibility.maxActiveBacklogs').optional().isInt({ min: 0, max: 20 }).withMessage('Max backlogs must be 0–20.'),
    body('eligibility.eligibleBranches')
      .isArray({ min: 1 })
      .withMessage('At least one eligible branch is required.')
      .custom((arr) => arr.every((b) => BRANCHES.includes(String(b).toUpperCase())))
      .withMessage(`Eligible branches must be from: ${BRANCHES.join(', ')}.`),
  ],
  handleValidation,
  jobController.createJob
);

router.put(
  '/:id',
  authenticate,
  authorize(ROLES.COMPANY, ROLES.ADMIN, ROLES.OFFICER),
  [
    param('id').isMongoId().withMessage('Invalid job ID.'),
    body('title').optional().trim().isLength({ min: 3, max: 120 }),
    body('description').optional().trim().isLength({ min: 10, max: 3000 }),
    body('location').optional().trim().isLength({ min: 2, max: 120 }),
    body('packageLpa').optional().isFloat({ min: 0, max: 500 }),
    body('openings').optional().isInt({ min: 1, max: 5000 }),
    body('workMode').optional().isIn(WORK_MODES),
    body('jobType').optional().isIn(JOB_TYPES),
    body('deadline').optional().isISO8601(),
    body('eligibility.minCgpa').optional().isFloat({ min: 0, max: 10 }),
    body('eligibility.maxActiveBacklogs').optional().isInt({ min: 0, max: 20 }),
    body('eligibility.eligibleBranches')
      .optional()
      .isArray({ min: 1 })
      .custom((arr) => arr.every((b) => BRANCHES.includes(String(b).toUpperCase())))
      .withMessage(`Eligible branches must be from: ${BRANCHES.join(', ')}.`),
  ],
  handleValidation,
  jobController.updateJob
);

router.delete(
  '/:id',
  authenticate,
  authorize(ROLES.COMPANY, ROLES.ADMIN, ROLES.OFFICER),
  [param('id').isMongoId().withMessage('Invalid job ID.')],
  handleValidation,
  jobController.deleteJob
);

router.patch(
  '/:id/approve',
  authenticate,
  authorize(ROLES.ADMIN, ROLES.OFFICER),
  [
    param('id').isMongoId().withMessage('Invalid job ID.'),
    body('status').optional().isIn(['approved', 'rejected', 'closed', 'pending']),
    body('isApproved').optional().isBoolean(),
    body('notes').optional().trim().isLength({ max: 400 }),
  ],
  handleValidation,
  jobController.approveJob
);

// Student applies for a job
router.post(
  '/:id/apply',
  authenticate,
  authorize(ROLES.STUDENT),
  [
    param('id').isMongoId().withMessage('Invalid job ID.'),
    body('coverNote').optional().trim().isLength({ max: 600 }),
  ],
  handleValidation,
  applicationController.applyForJob
);

module.exports = router;
