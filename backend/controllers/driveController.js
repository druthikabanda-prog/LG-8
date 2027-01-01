const { runAsync, getAsync, allAsync } = require('../config/sqlite');
const { AppError, sendSuccess, asyncHandler } = require('../utils/apiResponse');
const { ROLES, DRIVE_STATUSES, DRIVE_MODES } = require('../utils/constants');
const { logActivity } = require('../services/activityLogger');

function sanitizeDriveForPublic(drive, isPrivileged) {
  if (isPrivileged || !drive) return drive;
  const copy = { ...drive };
  delete copy.created_by;
  delete copy.notes;
  delete copy.mongo_company_id;
  return copy;
}

/**
 * GET /api/drives
 * Lists placement drives from SQLite with LEFT JOIN activity counts.
 */
const listDrives = asyncHandler(async (req, res) => {
  const isPrivileged = req.user && (req.user.role === ROLES.ADMIN || req.user.role === ROLES.OFFICER);
  const conditions = [];
  const params = [];

  if (req.query.status && DRIVE_STATUSES.includes(req.query.status)) {
    conditions.push('d.status = ?');
    params.push(req.query.status);
  }
  if (req.query.mode && DRIVE_MODES.includes(req.query.mode)) {
    conditions.push('d.mode = ?');
    params.push(req.query.mode);
  }
  if (req.query.search && req.query.search.trim()) {
    const like = `%${req.query.search.trim()}%`;
    conditions.push('(d.company_name LIKE ? OR d.drive_title LIKE ? OR d.location LIKE ? OR d.eligible_branches LIKE ?)');
    params.push(like, like, like, like);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const sortMap = {
    drive_date: 'd.drive_date',
    company_name: 'd.company_name',
    package_lpa: 'd.package_lpa',
    created_at: 'd.created_at',
    status: 'd.status',
  };
  let orderBy = 'd.drive_date ASC, d.id DESC';
  if (req.query.sort) {
    const raw = String(req.query.sort).trim();
    const desc = raw.startsWith('-');
    const col = sortMap[desc ? raw.slice(1) : raw];
    if (col) orderBy = `${col} ${desc ? 'DESC' : 'ASC'}`;
  }

  const drives = await allAsync(
    `SELECT
      d.*,
      COUNT(a.id) AS activity_count
     FROM drives d
     LEFT JOIN activity a ON a.drive_id = d.id
     ${whereClause}
     GROUP BY d.id
     ORDER BY ${orderBy}`,
    params
  );

  return sendSuccess(
    res,
    200,
    'Placement drives retrieved from SQLite register.',
    drives.map((d) => sanitizeDriveForPublic(d, isPrivileged))
  );
});

/**
 * GET /api/drives/activity/logs
 * Demonstrates INNER/LEFT JOIN between SQLite `activity` and `drives` tables.
 */
const listActivityLogs = asyncHandler(async (req, res) => {
  const limit = Math.min(200, Math.max(1, Number.parseInt(req.query.limit, 10) || 40));
  const conditions = [];
  const params = [];

  if (req.query.driveId !== undefined && req.query.driveId !== '') {
    const parsedDriveId = Number.parseInt(req.query.driveId, 10);
    if (Number.isNaN(parsedDriveId) || parsedDriveId <= 0) {
      throw new AppError('driveId filter must be a positive integer.', 400);
    }
    conditions.push('a.drive_id = ?');
    params.push(parsedDriveId);
  }
  if (req.query.actionType && req.query.actionType.trim()) {
    conditions.push('a.action_type LIKE ?');
    params.push(`%${req.query.actionType.trim()}%`);
  }
  if (req.query.role && req.query.role.trim()) {
    conditions.push('a.actor_role = ?');
    params.push(req.query.role.trim());
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  params.push(limit);

  const logs = await allAsync(
    `SELECT
      a.id,
      a.drive_id,
      d.drive_title,
      d.company_name AS drive_company_name,
      a.actor_id,
      a.actor_role,
      a.actor_email,
      a.action_type,
      a.entity_type,
      a.entity_id,
      a.description,
      a.metadata,
      a.created_at
     FROM activity a
     LEFT JOIN drives d ON a.drive_id = d.id
     ${whereClause}
     ORDER BY a.id DESC
     LIMIT ?`,
    params
  );

  return sendSuccess(res, 200, 'SQLite activity logs retrieved.', logs);
});

/**
 * GET /api/drives/:id
 * Single drive with joined activity timeline from SQLite.
 */
const getDriveById = asyncHandler(async (req, res) => {
  const isPrivileged = req.user && (req.user.role === ROLES.ADMIN || req.user.role === ROLES.OFFICER);
  const driveId = Number.parseInt(req.params.id, 10);
  if (Number.isNaN(driveId) || driveId <= 0) {
    throw new AppError('Invalid drive ID. Must be a positive integer.', 400);
  }

  const drive = await getAsync('SELECT * FROM drives WHERE id = ?', [driveId]);
  if (!drive) {
    throw new AppError('Placement drive not found.', 404);
  }

  const base = sanitizeDriveForPublic(drive, isPrivileged);
  if (isPrivileged) {
    const activities = await allAsync(
      `SELECT id, actor_role, actor_email, action_type, description, created_at
       FROM activity
       WHERE drive_id = ?
       ORDER BY id DESC`,
      [driveId]
    );
    return sendSuccess(res, 200, 'Placement drive details retrieved.', {
      ...base,
      activities,
    });
  }

  return sendSuccess(res, 200, 'Placement drive details retrieved.', base);
});

/**
 * POST /api/drives
 * Create a new placement drive record in SQLite.
 */
const createDrive = asyncHandler(async (req, res) => {
  const {
    company_name,
    drive_title,
    drive_date,
    location,
    mode = 'on-campus',
    package_lpa = 0,
    eligible_branches,
    min_cgpa = 0,
    max_slots = 100,
    status = 'scheduled',
    mongo_company_id = null,
    notes = '',
  } = req.body;

  const branchesStr = Array.isArray(eligible_branches)
    ? eligible_branches.join(', ')
    : String(eligible_branches || '').trim();

  const result = await runAsync(
    `INSERT INTO drives (
      company_name, drive_title, drive_date, location, mode,
      package_lpa, eligible_branches, min_cgpa, max_slots,
      status, mongo_company_id, notes, created_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      String(company_name).trim(),
      String(drive_title).trim(),
      String(drive_date).trim(),
      String(location).trim(),
      mode,
      Number(package_lpa) || 0,
      branchesStr,
      Number(min_cgpa) || 0,
      Number(max_slots) || 100,
      status,
      mongo_company_id ? String(mongo_company_id).trim() : null,
      String(notes || '').trim(),
      String(req.user._id),
    ]
  );

  const created = await getAsync('SELECT * FROM drives WHERE id = ?', [result.lastID]);

  await logActivity({
    driveId: result.lastID,
    actor: req.user,
    actionType: 'DRIVE_CREATED',
    entityType: 'Drive',
    entityId: result.lastID,
    description: `Scheduled placement drive: "${created.drive_title}" for ${created.company_name} on ${created.drive_date}`,
  });

  return sendSuccess(res, 201, 'Placement drive created in SQLite register.', created);
});

/**
 * PUT /api/drives/:id
 * Update an existing placement drive record in SQLite.
 */
const updateDrive = asyncHandler(async (req, res) => {
  const driveId = Number.parseInt(req.params.id, 10);
  if (Number.isNaN(driveId) || driveId <= 0) {
    throw new AppError('Invalid drive ID. Must be a positive integer.', 400);
  }

  const existing = await getAsync('SELECT * FROM drives WHERE id = ?', [driveId]);
  if (!existing) {
    throw new AppError('Placement drive not found.', 404);
  }

  const {
    company_name = existing.company_name,
    drive_title = existing.drive_title,
    drive_date = existing.drive_date,
    location = existing.location,
    mode = existing.mode,
    package_lpa = existing.package_lpa,
    eligible_branches = existing.eligible_branches,
    min_cgpa = existing.min_cgpa,
    max_slots = existing.max_slots,
    status = existing.status,
    mongo_company_id = existing.mongo_company_id,
    notes = existing.notes,
  } = req.body;

  const branchesStr = Array.isArray(eligible_branches)
    ? eligible_branches.join(', ')
    : String(eligible_branches).trim();

  await runAsync(
    `UPDATE drives
     SET company_name = ?,
         drive_title = ?,
         drive_date = ?,
         location = ?,
         mode = ?,
         package_lpa = ?,
         eligible_branches = ?,
         min_cgpa = ?,
         max_slots = ?,
         status = ?,
         mongo_company_id = ?,
         notes = ?,
         updated_at = datetime('now')
     WHERE id = ?`,
    [
      String(company_name).trim(),
      String(drive_title).trim(),
      String(drive_date).trim(),
      String(location).trim(),
      mode,
      Number(package_lpa),
      branchesStr,
      Number(min_cgpa),
      Number(max_slots),
      status,
      mongo_company_id ? String(mongo_company_id).trim() : null,
      String(notes || '').trim(),
      driveId,
    ]
  );

  const updated = await getAsync('SELECT * FROM drives WHERE id = ?', [driveId]);

  await logActivity({
    driveId,
    actor: req.user,
    actionType: 'DRIVE_UPDATED',
    entityType: 'Drive',
    entityId: driveId,
    description: `Updated placement drive #${driveId}: "${updated.drive_title}" (status: ${updated.status})`,
  });

  return sendSuccess(res, 200, 'Placement drive updated successfully.', updated);
});

/**
 * DELETE /api/drives/:id
 * Deletes a placement drive record from SQLite (activity FK safely sets drive_id = NULL).
 */
const deleteDrive = asyncHandler(async (req, res) => {
  const driveId = Number.parseInt(req.params.id, 10);
  if (Number.isNaN(driveId) || driveId <= 0) {
    throw new AppError('Invalid drive ID. Must be a positive integer.', 400);
  }

  const existing = await getAsync('SELECT * FROM drives WHERE id = ?', [driveId]);
  if (!existing) {
    throw new AppError('Placement drive not found.', 404);
  }

  await runAsync('DELETE FROM drives WHERE id = ?', [driveId]);

  await logActivity({
    driveId: null,
    actor: req.user,
    actionType: 'DRIVE_DELETED',
    entityType: 'Drive',
    entityId: driveId,
    description: `Deleted placement drive #${driveId}: "${existing.drive_title}" (${existing.company_name})`,
  });

  return sendSuccess(res, 200, 'Placement drive deleted from SQLite register.');
});

module.exports = {
  listDrives,
  listActivityLogs,
  getDriveById,
  createDrive,
  updateDrive,
  deleteDrive,
};
