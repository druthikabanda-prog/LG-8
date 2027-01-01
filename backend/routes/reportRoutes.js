const express = require('express');
const reportController = require('../controllers/reportController');
const { authenticate, authorize } = require('../middleware/auth');
const { ROLES } = require('../utils/constants');

const router = express.Router();

// Non-sensitive counters for landing page
router.get('/public-overview', reportController.getPublicOverview);

// Detailed reports and streamed CSV export restricted to Admin & Placement Officer
router.get('/summary', authenticate, authorize(ROLES.ADMIN, ROLES.OFFICER), reportController.getSummary);
router.get('/export', authenticate, authorize(ROLES.ADMIN, ROLES.OFFICER), reportController.exportCsvReport);

module.exports = router;
