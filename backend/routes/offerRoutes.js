const express = require('express');
const { body, param } = require('express-validator');
const offerController = require('../controllers/offerController');
const { authenticate, authorize } = require('../middleware/auth');
const { uploadOfferLetter } = require('../middleware/upload');
const { handleValidation } = require('../middleware/validate');
const { ROLES, JOB_TYPES } = require('../utils/constants');

const router = express.Router();

router.use(authenticate);

// Student self-service routes (must come before /:id)
router.get('/my', authorize(ROLES.STUDENT), offerController.getMyOffers);

// Issue new placement offer (verified owning Company, Admin, or Officer)
router.post(
  '/',
  authorize(ROLES.COMPANY, ROLES.OFFICER, ROLES.ADMIN),
  uploadOfferLetter.single('offerLetter'),
  [
    body('applicationId').isMongoId().withMessage('Valid applicationId is required.'),
    body('studentName').optional().trim().isLength({ max: 120 }),
    body('designation').trim().isLength({ min: 2, max: 120 }).withMessage('Job designation is required (2–120 chars).'),
    body('packageLpa').isFloat({ min: 0, max: 500 }).withMessage('Annual salary package (LPA) must be a valid positive number.'),
    body('location').trim().isLength({ min: 2, max: 120 }).withMessage('Job location is required.'),
    body('jobType').optional().isIn(JOB_TYPES).withMessage('Invalid employment type.'),
    body('joiningDate').isISO8601().withMessage('Valid joining date is required.'),
    body('acceptanceDeadline').isISO8601().withMessage('Valid offer acceptance deadline is required.'),
    body('instructions').optional().trim().isLength({ max: 1200 }),
  ],
  handleValidation,
  offerController.createOffer
);

// List offers (Admin/Officer see all; Company sees only own offers)
router.get('/', authorize(ROLES.ADMIN, ROLES.OFFICER, ROLES.COMPANY), offerController.listOffers);

router.get(
  '/:id',
  [param('id').isMongoId().withMessage('Invalid offer ID.')],
  handleValidation,
  offerController.getOfferById
);

router.get(
  '/:id/letter',
  [param('id').isMongoId().withMessage('Invalid offer ID.')],
  handleValidation,
  offerController.downloadOfferLetter
);

router.patch(
  '/:id/respond',
  authorize(ROLES.STUDENT),
  [
    param('id').isMongoId().withMessage('Invalid offer ID.'),
    body('decision').isIn(['accept', 'decline']).withMessage('Decision must be "accept" or "decline".'),
    body('note').optional().trim().isLength({ max: 500 }),
  ],
  handleValidation,
  offerController.respondToOffer
);

router.patch(
  '/:id/withdraw',
  authorize(ROLES.COMPANY, ROLES.OFFICER, ROLES.ADMIN),
  [
    param('id').isMongoId().withMessage('Invalid offer ID.'),
    body('reason').optional().trim().isLength({ max: 500 }),
  ],
  handleValidation,
  offerController.withdrawOffer
);

module.exports = router;
