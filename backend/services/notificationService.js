const Notification = require('../models/Notification');

/**
 * Persists a user notification in MongoDB.
 * Never throws so notification failures cannot break primary workflows.
 */
async function createNotification({
  userId,
  title,
  message,
  type = 'info',
  entityType = null,
  entityId = null,
}) {
  if (!userId || !title || !message) return null;
  try {
    return await Notification.create({
      user: userId,
      title: String(title).trim().slice(0, 140),
      message: String(message).trim().slice(0, 600),
      type,
      entityType,
      entityId: entityId ? String(entityId) : null,
    });
  } catch (err) {
    console.warn('[NotificationService] Failed to create notification:', err.message);
    return null;
  }
}

module.exports = {
  createNotification,
};
