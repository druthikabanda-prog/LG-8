const express = require('express');
const { body } = require('express-validator');
const authController = require('../controllers/authController');
const { authenticate } = require('../middleware/auth');
const { authLimiter } = require('../middleware/rateLimiter');
const { handleValidation } = require('../middleware/validate');
const { BRANCHES } = require('../utils/constants');

const router = express.Router();

const NAME_RX = /^[A-Za-z]+(?: [A-Za-z]+)*$/;
const GMAIL_RX = /^[a-z0-9._%+-]+@gmail\.com$/;
const PHONE_RX = /^(?:\+91)?[6-9]\d{9}$/;
const ROLL_RX = /^[A-Z0-9]{10}$/;

function validateStrongPassword(field = 'password') {
  return body(field)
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
    .withMessage('Please include a special character.');
}

router.post(
  '/register',
  authLimiter,
  [
    body('name')
      .customSanitizer((v) => String(v ?? '').trim().replace(/\s+/g, ' '))
      .isLength({ min: 2, max: 60 })
      .withMessage('Please enter a valid name using alphabets only.')
      .matches(NAME_RX)
      .withMessage('Please enter a valid name using alphabets only.'),
    body('email')
      .customSanitizer((v) => String(v ?? '').trim().toLowerCase())
      .matches(GMAIL_RX)
      .withMessage('Please enter a valid Gmail address ending with @gmail.com.'),
    validateStrongPassword('password'),
    body('rollNumber')
      .customSanitizer((v) => String(v ?? '').trim().toUpperCase())
      .matches(ROLL_RX)
      .withMessage('Please enter a valid 10-character university roll number.'),
    body('branch')
      .trim()
      .toUpperCase()
      .isIn(BRANCHES)
      .withMessage('Please select your branch.'),
    body('cgpa')
      .custom((v) => /^\d+(?:\.\d{1,2})?$/.test(String(v ?? '').trim()))
      .withMessage('CGPA must be between 0 and 10.')
      .isFloat({ min: 0, max: 10 })
      .withMessage('CGPA must be between 0 and 10.'),
    body('passingYear')
      .isInt({ min: 2024, max: 2032 })
      .withMessage('Please select a valid passing year.'),
    body('activeBacklogs')
      .optional()
      .custom((v) => v === '' || v === null || v === undefined || /^\d+$/.test(String(v).trim()))
      .withMessage('Please enter a valid number of backlogs.')
      .custom((v) => v === '' || v === null || v === undefined || (Number(v) >= 0 && Number(v) <= 50))
      .withMessage('Please enter a valid number of backlogs.'),
    body('phone')
      .optional({ checkFalsy: true })
      .customSanitizer((v) => String(v ?? '').trim().replace(/[\s-]/g, ''))
      .matches(PHONE_RX)
      .withMessage('Please enter a valid 10-digit mobile number.'),
  ],
  handleValidation,
  authController.register
);

router.post(
  '/login',
  authLimiter,
  [
    body('email')
      .customSanitizer((v) => String(v ?? '').trim().toLowerCase())
      .isEmail()
      .withMessage('Valid email is required.'),
    body('password').isString().notEmpty().withMessage('Password is required.'),
  ],
  handleValidation,
  authController.login
);

router.post('/logout', authenticate, authController.logout);
router.get('/me', authenticate, authController.getMe);

router.put(
  '/me',
  authenticate,
  [
    body('name')
      .customSanitizer((v) => String(v ?? '').trim().replace(/\s+/g, ' '))
      .isLength({ min: 2, max: 60 })
      .withMessage('Please enter a valid name using alphabets only.')
      .matches(NAME_RX)
      .withMessage('Please enter a valid name using alphabets only.'),
  ],
  handleValidation,
  authController.updateMe
);

router.post(
  '/change-password',
  authenticate,
  authLimiter,
  [
    body('currentPassword').isString().notEmpty().withMessage('Current password is required.'),
    validateStrongPassword('newPassword'),
  ],
  handleValidation,
  authController.changePassword
);

module.exports = router;
