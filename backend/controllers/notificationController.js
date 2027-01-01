const Notification = require('../models/Notification');
const { AppError, sendSuccess, asyncHandler } = require('../utils/apiResponse');

/**
 * GET /api/notifications/my
 */
const getMyNotifications = asyncHandler(async (req, res) => {
  const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 40));
  const [items, unreadCount] = await Promise.all([
    Notification.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(limit),
    Notification.countDocuments({ user: req.user._id, isRead: false }),
  ]);

  return sendSuccess(res, 200, 'Notifications retrieved.', {
    items: items.map((n) => n.toJSON()),
    unreadCount,
  });
});

/**
 * PATCH /api/notifications/:id/read
 */
const markNotificationRead = asyncHandler(async (req, res) => {
  const notification = await Notification.findOne({ _id: req.params.id, user: req.user._id });
  if (!notification) {
    throw new AppError('Notification not found.', 404);
  }
  if (!notification.isRead) {
    notification.isRead = true;
    notification.readAt = new Date();
    await notification.save();
  }
  return sendSuccess(res, 200, 'Notification marked as read.', notification.toJSON());
});

/**
 * PATCH /api/notifications/read-all
 */
const markAllRead = asyncHandler(async (req, res) => {
  await Notification.updateMany(
    { user: req.user._id, isRead: false },
    { $set: { isRead: true, readAt: new Date() } }
  );
  return sendSuccess(res, 200, 'All notifications marked as read.');
});

module.exports = {
  getMyNotifications,
  markNotificationRead,
  markAllRead,
};
