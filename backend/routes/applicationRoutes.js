const express = require('express');
const { body, param } = require('express-validator');
const applicationController = require('../controllers/applicationController');
const { authenticate, authorize } = require('../middleware/auth');
const { handleValidation } = require('../middleware/validate');
const { ROLES, APPLICATION_STATUSES, DRIVE_MODES, INTERVIEW_RESULTS } = require('../utils/constants');

const router = express.Router();

router.use(authenticate);

// Student's own applications (must come before /:id)
router.get('/my', authorize(ROLES.STUDENT), applicationController.getMyApplications);

// Officer, Admin, and Company (scoped to own jobs)
router.get('/', authorize(ROLES.ADMIN, ROLES.OFFICER, ROLES.COMPANY), applicationController.listApplications);

router.get(
  '/:id',
  [param('id').isMongoId().withMessage('Invalid application ID.')],
  handleValidation,
  applicationController.getApplicationById
);

router.get(
  '/:id/resume',
  [param('id').isMongoId().withMessage('Invalid application ID.')],
  handleValidation,
  applicationController.downloadApplicationResume
);

router.patch(
  '/:id/withdraw',
  authorize(ROLES.STUDENT),
  [param('id').isMongoId().withMessage('Invalid application ID.')],
  handleValidation,
  applicationController.withdrawApplication
);

router.patch(
  '/:id/status',
  authorize(ROLES.ADMIN, ROLES.OFFICER, ROLES.COMPANY),
  [
    param('id').isMongoId().withMessage('Invalid application ID.'),
    body('status').isIn(APPLICATION_STATUSES).withMessage(`Status must be one of: ${APPLICATION_STATUSES.join(', ')}.`),
    body('note').optional().trim().isLength({ max: 400 }),
  ],
  handleValidation,
  applicationController.updateApplicationStatus
);

router.patch(
  '/:id/interview',
  authorize(ROLES.ADMIN, ROLES.OFFICER, ROLES.COMPANY),
  [
    param('id').isMongoId().withMessage('Invalid application ID.'),
    body('round').optional().trim().isLength({ min: 2, max: 100 }),
    body('scheduledAt').optional({ checkFalsy: true }).isISO8601().withMessage('Valid interview date/time is required.'),
    body('mode').optional().isIn(DRIVE_MODES).withMessage('Invalid interview mode.'),
    body('locationOrLink').optional().trim().isLength({ max: 300 }),
    body('interviewer').optional().trim().isLength({ max: 120 }),
    body('notes').optional().trim().isLength({ max: 500 }),
    body('result').optional().isIn(INTERVIEW_RESULTS).withMessage('Invalid interview result.'),
    body('feedback').optional().trim().isLength({ max: 500 }),
  ],
  handleValidation,
  applicationController.scheduleOrUpdateInterview
);

module.exports = router;
