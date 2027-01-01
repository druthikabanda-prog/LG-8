const express = require('express');
const { param } = require('express-validator');
const notificationController = require('../controllers/notificationController');
const { authenticate } = require('../middleware/auth');
const { handleValidation } = require('../middleware/validate');

const router = express.Router();

router.use(authenticate);

router.get('/my', notificationController.getMyNotifications);
router.patch('/read-all', notificationController.markAllRead);
router.patch(
  '/:id/read',
  [param('id').isMongoId().withMessage('Invalid notification ID.')],
  handleValidation,
  notificationController.markNotificationRead
);

module.exports = router;
