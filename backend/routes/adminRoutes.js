const express = require('express');
const { body, param } = require('express-validator');
const adminController = require('../controllers/adminController');
const { authenticate, authorize } = require('../middleware/auth');
const { handleValidation } = require('../middleware/validate');
const { ROLES } = require('../utils/constants');

const router = express.Router();

router.use(authenticate, authorize(ROLES.ADMIN));

router.get('/stats', adminController.getAdminStats);
router.get('/users', adminController.listUsers);

router.post(
  '/officers',
  [
    body('name')
      .customSanitizer((v) => String(v ?? '').trim().replace(/\s+/g, ' '))
      .isLength({ min: 2, max: 60 })
      .withMessage('Please enter a valid name using alphabets only.')
      .matches(/^[A-Za-z]+(?: [A-Za-z]+)*$/)
      .withMessage('Please enter a valid name using alphabets only.'),
    body('email')
      .customSanitizer((v) => String(v ?? '').trim().toLowerCase())
      .isEmail()
      .withMessage('Please enter a valid email address.'),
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
  ],
  handleValidation,
  adminController.createOfficer
);

router.patch(
  '/users/:id/status',
  [
    param('id').isMongoId().withMessage('Invalid user ID.'),
    body('isActive').isBoolean().withMessage('isActive must be a boolean.'),
  ],
  handleValidation,
  adminController.updateUserStatus
);

module.exports = router;
