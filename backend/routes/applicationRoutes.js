const express = require('express');
const { body, param } = require('express-validator');
const applicationController = require('../controllers/applicationController');
const { authenticate, authorize } = require('../middleware/auth');
const { handleValidation } = require('../middleware/validate');
const { ROLES, APPLICATION_STATUSES } = require('../utils/constants');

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

module.exports = router;
