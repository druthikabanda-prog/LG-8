const { runAsync } = require('../config/sqlite');

/**
 * Logs placement portal events into SQLite `activity` table.
 * Never throws so auditing does not break primary user workflows.
 */
async function logActivity({
  driveId = null,
  actor = null,
  actionType,
  entityType,
  entityId = null,
  description,
  metadata = null,
}) {
  try {
    await runAsync(
      `INSERT INTO activity (
        drive_id, actor_id, actor_role, actor_email,
        action_type, entity_type, entity_id, description, metadata
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        driveId,
        actor && actor._id ? String(actor._id) : actor && actor.id ? String(actor.id) : null,
        (actor && actor.role) || 'system',
        (actor && actor.email) || null,
        actionType,
        entityType,
        entityId ? String(entityId) : null,
        description,
        metadata ? JSON.stringify(metadata) : null,
      ]
    );
  } catch (err) {
    console.warn('[ActivityLogger] Failed to write SQLite activity log:', err.message);
  }
}

module.exports = {
  logActivity,
};
