const express = require('express');
const { body, param } = require('express-validator');
const studentController = require('../controllers/studentController');
const { authenticate, authorize } = require('../middleware/auth');
const { uploadResume } = require('../middleware/upload');
const { handleValidation } = require('../middleware/validate');
const { ROLES, BRANCHES } = require('../utils/constants');

const router = express.Router();

router.use(authenticate);

// Student self-service routes (must come before /:id)
router.get('/me', authorize(ROLES.STUDENT), studentController.getMyProfile);

const NAME_RX = /^[A-Za-z]+(?: [A-Za-z]+)*$/;
const ROLL_RX = /^[A-Z0-9]{10}$/;
const PHONE_RX = /^(?:\+91)?[6-9]\d{9}$/;

router.put(
  '/me',
  authorize(ROLES.STUDENT),
  [
    body('name')
      .optional()
      .customSanitizer((v) => String(v ?? '').trim().replace(/\s+/g, ' '))
      .isLength({ min: 2, max: 60 })
      .withMessage('Please enter a valid name using alphabets only.')
      .matches(NAME_RX)
      .withMessage('Please enter a valid name using alphabets only.'),
    body('rollNumber')
      .optional()
      .customSanitizer((v) => String(v ?? '').trim().toUpperCase())
      .matches(ROLL_RX)
      .withMessage('Please enter a valid 10-character university roll number.'),
    body('branch').optional().trim().toUpperCase().isIn(BRANCHES).withMessage('Please select your branch.'),
    body('cgpa')
      .optional()
      .custom((v) => /^\d+(?:\.\d{1,2})?$/.test(String(v ?? '').trim()))
      .withMessage('CGPA must be between 0 and 10.')
      .isFloat({ min: 0, max: 10 })
      .withMessage('CGPA must be between 0 and 10.'),
    body('passingYear').optional().isInt({ min: 2024, max: 2032 }).withMessage('Please select a valid passing year.'),
    body('activeBacklogs')
      .optional()
      .custom((v) => /^\d+$/.test(String(v ?? '').trim()))
      .withMessage('Please enter a valid number of backlogs.')
      .isInt({ min: 0, max: 50 })
      .withMessage('Please enter a valid number of backlogs.'),
    body('phone')
      .optional({ checkFalsy: true })
      .customSanitizer((v) => String(v ?? '').trim().replace(/[\s-]/g, ''))
      .matches(PHONE_RX)
      .withMessage('Please enter a valid 10-digit mobile number.'),
    body('bio').optional().trim().isLength({ max: 600 }),
    body('linkedinUrl')
      .optional({ checkFalsy: true })
      .trim()
      .isURL({ protocols: ['http', 'https'], require_protocol: true })
      .withMessage('Invalid LinkedIn URL (must start with http:// or https://).'),
    body('githubUrl')
      .optional({ checkFalsy: true })
      .trim()
      .isURL({ protocols: ['http', 'https'], require_protocol: true })
      .withMessage('Invalid GitHub URL (must start with http:// or https://).'),
    body('collegeName').optional().trim().isLength({ max: 150 }).withMessage('College name cannot exceed 150 characters.'),
    body('class12School').optional().trim().isLength({ max: 150 }).withMessage('Class XII school name cannot exceed 150 characters.'),
    body('class12Board').optional().trim().isLength({ max: 80 }).withMessage('Class XII board cannot exceed 80 characters.'),
    body('class12Year').optional().trim().isLength({ max: 10 }).withMessage('Class XII year is too long.'),
    body('class12Score').optional().trim().isLength({ max: 30 }).withMessage('Class XII score is too long.'),
    body('class10School').optional().trim().isLength({ max: 150 }).withMessage('Class X school name cannot exceed 150 characters.'),
    body('class10Board').optional().trim().isLength({ max: 80 }).withMessage('Class X board cannot exceed 80 characters.'),
    body('class10Year').optional().trim().isLength({ max: 10 }).withMessage('Class X year is too long.'),
    body('class10Score').optional().trim().isLength({ max: 30 }).withMessage('Class X score is too long.'),
    body('internships').optional().isArray({ max: 10 }).withMessage('Up to 10 internship entries are allowed.'),
    body('internships.*.role').optional().trim().isLength({ max: 100 }),
    body('internships.*.company').optional().trim().isLength({ max: 120 }),
    body('internships.*.duration').optional().trim().isLength({ max: 60 }),
    body('internships.*.description').optional().trim().isLength({ max: 600 }),
    body('specialization').optional().trim().isLength({ max: 100 }),
    body('softSkills').optional(),
    body('certifications').optional(),
    body('projects').optional().isArray({ max: 15 }).withMessage('Up to 15 project entries are allowed.'),
    body('projects.*.title').optional().trim().isLength({ max: 120 }),
    body('projects.*.techStack').optional().trim().isLength({ max: 200 }),
    body('projects.*.description').optional().trim().isLength({ max: 600 }),
    body('projects.*.link').optional().trim().isLength({ max: 200 }),
  ],
  handleValidation,
  studentController.updateMyProfile
);

router.post(
  '/me/resume',
  authorize(ROLES.STUDENT),
  uploadResume.single('resume'),
  studentController.uploadMyResume
);

router.get('/me/resume', authorize(ROLES.STUDENT), studentController.downloadMyResume);

// Admin & Placement Officer directory routes
router.get('/', authorize(ROLES.ADMIN, ROLES.OFFICER), studentController.listStudents);

router.get(
  '/:id',
  [param('id').isMongoId().withMessage('Invalid student ID.')],
  handleValidation,
  studentController.getStudentById
);

router.get(
  '/:id/resume',
  [param('id').isMongoId().withMessage('Invalid student ID.')],
  handleValidation,
  studentController.downloadStudentResume
);

router.patch(
  '/:id/verify',
  authorize(ROLES.ADMIN, ROLES.OFFICER),
  [
    param('id').isMongoId().withMessage('Invalid student ID.'),
    body('isVerified').optional().isBoolean().withMessage('isVerified must be a boolean.'),
    body('verificationStatus').optional().isIn(['pending', 'verified', 'rejected']).withMessage('verificationStatus must be pending, verified, or rejected.'),
    body('notes').optional().trim().isLength({ max: 400 }),
  ],
  handleValidation,
  studentController.verifyStudent
);

module.exports = router;
