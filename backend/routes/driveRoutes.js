const express = require('express');
const { body, param } = require('express-validator');
const driveController = require('../controllers/driveController');
const { authenticate, optionalAuth, authorize } = require('../middleware/auth');
const { handleValidation } = require('../middleware/validate');
const { ROLES, DRIVE_STATUSES, DRIVE_MODES } = require('../utils/constants');

const router = express.Router();

// SQLite activity logs joined with drives (must come before /:id)
router.get(
  '/activity/logs',
  authenticate,
  authorize(ROLES.ADMIN, ROLES.OFFICER),
  driveController.listActivityLogs
);

// Public / authenticated read of scheduled placement drives
router.get('/', optionalAuth, driveController.listDrives);

router.get(
  '/:id',
  optionalAuth,
  [param('id').isInt({ min: 1 }).withMessage('Drive ID must be a positive integer.')],
  handleValidation,
  driveController.getDriveById
);

// Write operations restricted to Admin and Placement Officer
router.post(
  '/',
  authenticate,
  authorize(ROLES.ADMIN, ROLES.OFFICER),
  [
    body('company_name').trim().isLength({ min: 2, max: 120 }).withMessage('Company name is required.'),
    body('drive_title').trim().isLength({ min: 3, max: 150 }).withMessage('Drive title is required.'),
    body('drive_date').trim().matches(/^\d{4}-\d{2}-\d{2}/).withMessage('Drive date must be in YYYY-MM-DD format.'),
    body('location').trim().isLength({ min: 2, max: 120 }).withMessage('Location is required.'),
    body('mode').optional().isIn(DRIVE_MODES).withMessage(`Mode must be one of: ${DRIVE_MODES.join(', ')}.`),
    body('package_lpa').optional().isFloat({ min: 0, max: 500 }).withMessage('Package must be >= 0.'),
    body('eligible_branches').notEmpty().withMessage('Eligible branches are required.'),
    body('min_cgpa').optional().isFloat({ min: 0, max: 10 }).withMessage('Minimum CGPA must be 0–10.'),
    body('max_slots').optional().isInt({ min: 1, max: 5000 }).withMessage('Max slots must be >= 1.'),
    body('status').optional().isIn(DRIVE_STATUSES).withMessage(`Status must be one of: ${DRIVE_STATUSES.join(', ')}.`),
  ],
  handleValidation,
  driveController.createDrive
);

router.put(
  '/:id',
  authenticate,
  authorize(ROLES.ADMIN, ROLES.OFFICER),
  [
    param('id').isInt({ min: 1 }).withMessage('Drive ID must be a positive integer.'),
    body('company_name').optional().trim().isLength({ min: 2, max: 120 }),
    body('drive_title').optional().trim().isLength({ min: 3, max: 150 }),
    body('drive_date').optional().trim().matches(/^\d{4}-\d{2}-\d{2}/),
    body('mode').optional().isIn(DRIVE_MODES),
    body('package_lpa').optional().isFloat({ min: 0, max: 500 }),
    body('min_cgpa').optional().isFloat({ min: 0, max: 10 }),
    body('max_slots').optional().isInt({ min: 1, max: 5000 }),
    body('status').optional().isIn(DRIVE_STATUSES),
  ],
  handleValidation,
  driveController.updateDrive
);

router.delete(
  '/:id',
  authenticate,
  authorize(ROLES.ADMIN, ROLES.OFFICER),
  [param('id').isInt({ min: 1 }).withMessage('Drive ID must be a positive integer.')],
  handleValidation,
  driveController.deleteDrive
);

module.exports = router;
