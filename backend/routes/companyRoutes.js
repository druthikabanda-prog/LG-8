const express = require('express');
const { body, param } = require('express-validator');
const companyController = require('../controllers/companyController');
const { authenticate, optionalAuth, authorize } = require('../middleware/auth');
const { authLimiter } = require('../middleware/rateLimiter');
const { handleValidation } = require('../middleware/validate');
const { ROLES } = require('../utils/constants');

const router = express.Router();

const NAME_RX = /^[A-Za-z]+(?: [A-Za-z]+)*$/;
const PHONE_RX = /^(?:\+91)?[6-9]\d{9}$/;
const COMPANY_NAME_RX = /^[A-Za-z0-9&.,'()\- /]+$/;

// Public company registration (accepts valid business email or Gmail)
router.post(
  '/register',
  authLimiter,
  [
    body('email')
      .customSanitizer((v) => String(v ?? '').trim().toLowerCase())
      .isEmail()
      .withMessage('Please enter a valid business email or Gmail address.'),
    body('password')
      .isString()
      .isLength({ min: 8, max: 100 })
      .withMessage('Password must contain at least 8 characters.')
      .matches(/[A-Z]/)
      .withMessage('Please include an uppercase letter.')
      .matches(/[a-z]/)
      .withMessage('Please include a lowercase letter.')
      .matches(/\d/)
      .withMessage('Please include a number.')
      .matches(/[^A-Za-z0-9\s]/)
      .withMessage('Please include a special character.'),
    body('companyName')
      .trim()
      .isLength({ min: 2, max: 120 })
      .withMessage('Company name is required (2–120 chars).')
      .matches(COMPANY_NAME_RX)
      .withMessage('Please enter a valid company name.'),
    body('industry').trim().isLength({ min: 2, max: 80 }).withMessage('Industry is required.'),
    body('location').trim().isLength({ min: 2, max: 120 }).withMessage('Location is required.'),
    body('website')
      .optional({ checkFalsy: true })
      .trim()
      .isURL({ protocols: ['http', 'https'], require_protocol: true })
      .withMessage('Please provide a valid website URL (http:// or https://).'),
    body('hrName')
      .optional({ checkFalsy: true })
      .customSanitizer((v) => String(v ?? '').trim().replace(/\s+/g, ' '))
      .isLength({ min: 2, max: 60 })
      .withMessage('Please enter a valid name using alphabets only.')
      .matches(NAME_RX)
      .withMessage('Please enter a valid name using alphabets only.'),
    body('hrPhone')
      .optional({ checkFalsy: true })
      .customSanitizer((v) => String(v ?? '').trim().replace(/[\s-]/g, ''))
      .matches(PHONE_RX)
      .withMessage('Please enter a valid 10-digit mobile number.'),
    body('description').optional().trim().isLength({ max: 1200 }),
  ],
  handleValidation,
  companyController.registerCompany
);

// Company self-service routes (before /:id)
router.get('/me', authenticate, authorize(ROLES.COMPANY), companyController.getMyCompany);

router.put(
  '/me',
  authenticate,
  authorize(ROLES.COMPANY),
  [
    body('companyName').optional().trim().isLength({ min: 2, max: 120 }),
    body('industry').optional().trim().isLength({ min: 2, max: 80 }),
    body('location').optional().trim().isLength({ min: 2, max: 120 }),
    body('website')
      .optional({ checkFalsy: true })
      .trim()
      .isURL({ protocols: ['http', 'https'], require_protocol: true })
      .withMessage('Invalid website URL (http:// or https://).'),
    body('hrName').optional().trim().isLength({ max: 100 }),
    body('hrPhone').optional().trim().isLength({ max: 20 }),
    body('contactEmail').optional({ checkFalsy: true }).trim().isEmail().withMessage('Invalid contact email.'),
    body('logoUrl').optional({ checkFalsy: true }).isString().isLength({ max: 300000 }),
    body('description').optional().trim().isLength({ max: 1200 }),
  ],
  handleValidation,
  companyController.updateMyCompany
);

// Directory (public sees approved; admin/officer see all)
router.get('/', optionalAuth, companyController.listCompanies);

router.get(
  '/:id',
  optionalAuth,
  [param('id').isMongoId().withMessage('Invalid company ID.')],
  handleValidation,
  companyController.getCompanyById
);

router.patch(
  '/:id/approve',
  authenticate,
  authorize(ROLES.ADMIN, ROLES.OFFICER),
  [
    param('id').isMongoId().withMessage('Invalid company ID.'),
    body('status').optional().isIn(['approved', 'rejected', 'pending']),
    body('isApproved').optional().isBoolean(),
    body('notes').optional().trim().isLength({ max: 400 }),
  ],
  handleValidation,
  companyController.approveCompany
);

module.exports = router;
