const User = require('../models/User');
const { AppError, sendSuccess, asyncHandler } = require('../utils/apiResponse');
const { ROLES } = require('../utils/constants');
const { buildPagination, buildSort, paginationMeta, escapeRegex } = require('../utils/pagination');
const { logActivity } = require('../services/activityLogger');
const { getPlacementSummary } = require('../services/reportService');

/**
 * GET /api/admin/users
 * Lists all users with role/status/search filters and pagination.
 */
const listUsers = asyncHandler(async (req, res) => {
  const { page, limit, skip } = buildPagination(req.query, 15, 100);
  const sort = buildSort(
    req.query.sort,
    { name: 'name', email: 'email', role: 'role', createdAt: 'createdAt', lastLoginAt: 'lastLoginAt' },
    { createdAt: -1 }
  );

  const filter = {};
  if (req.query.role && Object.values(ROLES).includes(req.query.role)) {
    filter.role = req.query.role;
  }
  if (req.query.isActive === 'true' || req.query.isActive === 'false') {
    filter.isActive = req.query.isActive === 'true';
  }
  if (req.query.search && req.query.search.trim()) {
    const rx = new RegExp(escapeRegex(req.query.search.trim()), 'i');
    filter.$or = [{ name: rx }, { email: rx }];
  }

  const [users, total] = await Promise.all([
    User.find(filter).sort(sort).skip(skip).limit(limit),
    User.countDocuments(filter),
  ]);

  return sendSuccess(res, 200, 'Users retrieved successfully.', users, paginationMeta(total, page, limit));
});

/**
 * POST /api/admin/officers
 * Admin creates a Placement Officer account.
 */
const createOfficer = asyncHandler(async (req, res) => {
  const { name, email, password } = req.body;
  const normalizedEmail = String(email).trim().toLowerCase();

  const existing = await User.findOne({ email: normalizedEmail });
  if (existing) {
    throw new AppError('An account with this email already exists.', 409);
  }

  const passwordHash = await User.hashPassword(password);
  const officer = await User.create({
    name: String(name).trim(),
    email: normalizedEmail,
    passwordHash,
    role: ROLES.OFFICER,
    isActive: true,
    createdBy: req.user._id,
  });

  await logActivity({
    actor: req.user,
    actionType: 'OFFICER_CREATED',
    entityType: 'User',
    entityId: officer._id,
    description: `Admin created placement officer account: ${officer.name} (${officer.email})`,
  });

  return sendSuccess(res, 201, 'Placement Officer account created successfully.', officer.toJSON());
});

/**
 * PATCH /api/admin/users/:id/status
 * Activate or deactivate a user account.
 */
const updateUserStatus = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { isActive } = req.body;

  if (String(id) === String(req.user._id) && isActive === false) {
    throw new AppError('You cannot deactivate your own admin account.', 400);
  }

  const user = await User.findById(id);
  if (!user) {
    throw new AppError('User account not found.', 404);
  }

  user.isActive = Boolean(isActive);
  await user.save();

  await logActivity({
    actor: req.user,
    actionType: user.isActive ? 'USER_ACTIVATED' : 'USER_DEACTIVATED',
    entityType: 'User',
    entityId: user._id,
    description: `Account ${user.isActive ? 'activated' : 'deactivated'}: ${user.email} (${user.role})`,
  });

  return sendSuccess(
    res,
    200,
    `User account ${user.isActive ? 'activated' : 'deactivated'} successfully.`,
    user.toJSON()
  );
});

/**
 * GET /api/admin/stats
 */
const getAdminStats = asyncHandler(async (_req, res) => {
  const [summary, userCounts] = await Promise.all([
    getPlacementSummary(),
    User.aggregate([
      {
        $group: {
          _id: '$role',
          total: { $sum: 1 },
          active: { $sum: { $cond: ['$isActive', 1, 0] } },
        },
      },
    ]),
  ]);

  const roleBreakdown = {};
  for (const row of userCounts) {
    roleBreakdown[row._id] = { total: row.total, active: row.active };
  }

  return sendSuccess(res, 200, 'Admin statistics retrieved.', {
    ...summary,
    roleBreakdown,
  });
});

module.exports = {
  listUsers,
  createOfficer,
  updateUserStatus,
  getAdminStats,
};
