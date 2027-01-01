const User = require('../models/User');
const Student = require('../models/Student');
const Company = require('../models/Company');
const { signAccessToken } = require('../middleware/auth');
const { AppError, sendSuccess, asyncHandler } = require('../utils/apiResponse');
const { ROLES } = require('../utils/constants');
const { logActivity } = require('../services/activityLogger');
const env = require('../config/env');

/**
 * POST /api/auth/register
 * Public registration for STUDENTS only.
 * Never trusts role tampering for admin/officer accounts.
 */
const register = asyncHandler(async (req, res) => {
  const {
    name,
    email,
    password,
    role,
    rollNumber,
    branch,
    cgpa,
    passingYear,
    activeBacklogs = 0,
    skills = [],
    phone = '',
  } = req.body;

  // Explicitly block attempts to self-assign privileged roles
  if (role && String(role).toLowerCase() !== ROLES.STUDENT) {
    throw new AppError(
      'Public registration is restricted to students. Companies must use /api/companies/register; Admin and Officer accounts cannot be self-registered.',
      403
    );
  }

  const normalizedEmail = String(email).trim().toLowerCase();
  const existingUser = await User.findOne({ email: normalizedEmail });
  if (existingUser) {
    throw new AppError('This email is already registered.', 409);
  }

  const normalizedRoll = String(rollNumber || '').trim().toUpperCase();
  const existingRoll = await Student.findOne({ rollNumber: normalizedRoll });
  if (existingRoll) {
    throw new AppError('A student with this roll number is already registered.', 409);
  }

  const passwordHash = await User.hashPassword(password);

  const user = await User.create({
    name: String(name).trim(),
    email: normalizedEmail,
    passwordHash,
    role: ROLES.STUDENT,
    isActive: true,
    lastLoginAt: new Date(),
  });

  let student;
  try {
    const parsedSkills = Array.isArray(skills)
      ? skills
      : typeof skills === 'string'
        ? skills.split(',').map((s) => s.trim()).filter(Boolean)
        : [];

    student = await Student.create({
      user: user._id,
      rollNumber: normalizedRoll,
      branch: String(branch).trim().toUpperCase(),
      cgpa: Number(cgpa),
      passingYear: Number(passingYear),
      activeBacklogs: Number(activeBacklogs) || 0,
      skills: parsedSkills,
      phone: String(phone || '').trim(),
      isVerified: false,
    });
  } catch (err) {
    // Clean up orphaned user record if student profile creation fails
    await User.findByIdAndDelete(user._id).catch(() => {});
    throw err;
  }

  const token = signAccessToken(user);

  await logActivity({
    actor: user,
    actionType: 'STUDENT_REGISTERED',
    entityType: 'Student',
    entityId: student._id,
    description: `New student registered: ${user.name} (${student.rollNumber}, ${student.branch})`,
  });

  return sendSuccess(res, 201, 'Student registered successfully.', {
    token,
    user: user.toJSON(),
    profile: student.toJSON(),
    demoMode: env.DEMO_MODE,
  });
});

/**
 * POST /api/auth/login
 */
const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const normalizedEmail = String(email).trim().toLowerCase();

  const user = await User.findOne({ email: normalizedEmail }).select('+passwordHash');
  if (!user) {
    throw new AppError('Invalid email or password.', 401);
  }

  const isMatch = await user.comparePassword(password);
  if (!isMatch) {
    throw new AppError('Invalid email or password.', 401);
  }

  if (!user.isActive) {
    throw new AppError('Your account has been deactivated. Please contact the administrator.', 403);
  }

  user.lastLoginAt = new Date();
  await user.save();

  let profile = null;
  if (user.role === ROLES.STUDENT) {
    profile = await Student.findOne({ user: user._id });
  } else if (user.role === ROLES.COMPANY) {
    profile = await Company.findOne({ user: user._id });
  }

  const token = signAccessToken(user);

  await logActivity({
    actor: user,
    actionType: 'USER_LOGIN',
    entityType: 'User',
    entityId: user._id,
    description: `${user.role.toUpperCase()} logged in: ${user.email}`,
  });

  return sendSuccess(res, 200, 'Login successful.', {
    token,
    user: user.toJSON(),
    profile: profile ? profile.toJSON() : null,
    demoMode: env.DEMO_MODE,
  });
});

/**
 * POST /api/auth/logout
 * Revokes the current user's JWT sessions by incrementing tokenVersion.
 */
const logout = asyncHandler(async (req, res) => {
  await User.findByIdAndUpdate(req.user._id, { $inc: { tokenVersion: 1 } });

  await logActivity({
    actor: req.user,
    actionType: 'USER_LOGOUT',
    entityType: 'User',
    entityId: req.user._id,
    description: `${req.user.role.toUpperCase()} logged out: ${req.user.email}`,
  });

  return sendSuccess(res, 200, 'Logged out successfully. Active session tokens have been revoked.');
});

/**
 * PUT /api/auth/me
 * Update current user's display name.
 */
const updateMe = asyncHandler(async (req, res) => {
  const { name } = req.body;
  req.user.name = String(name).trim();
  await req.user.save();

  await logActivity({
    actor: req.user,
    actionType: 'ACCOUNT_UPDATED',
    entityType: 'User',
    entityId: req.user._id,
    description: `User updated account display name: ${req.user.email}`,
  });

  return sendSuccess(res, 200, 'Account details updated successfully.', {
    user: req.user.toJSON(),
  });
});

/**
 * POST /api/auth/change-password
 * Verifies current password, updates hash, rotates tokenVersion, issues fresh JWT.
 */
const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  if (currentPassword === newPassword) {
    throw new AppError('New password must be different from your current password.', 400);
  }

  const user = await User.findById(req.user._id).select('+passwordHash');
  if (!user) {
    throw new AppError('Account not found.', 404);
  }

  const matches = await user.comparePassword(currentPassword);
  if (!matches) {
    throw new AppError('Current password is incorrect.', 401);
  }

  user.passwordHash = await User.hashPassword(newPassword);
  user.tokenVersion = (user.tokenVersion || 0) + 1;
  await user.save();

  const token = signAccessToken(user);

  await logActivity({
    actor: user,
    actionType: 'PASSWORD_CHANGED',
    entityType: 'User',
    entityId: user._id,
    description: `Password changed and prior sessions revoked for ${user.email}`,
  });

  return sendSuccess(res, 200, 'Password updated successfully. Other active sessions have been signed out.', {
    token,
    user: user.toJSON(),
  });
});

/**
 * GET /api/auth/me
 */
const getMe = asyncHandler(async (req, res) => {
  let profile = null;
  if (req.user.role === ROLES.STUDENT) {
    profile = await Student.findOne({ user: req.user._id });
  } else if (req.user.role === ROLES.COMPANY) {
    profile = await Company.findOne({ user: req.user._id });
  }

  return sendSuccess(res, 200, 'Authenticated user retrieved.', {
    user: req.user.toJSON(),
    profile: profile ? profile.toJSON() : null,
    demoMode: env.DEMO_MODE,
  });
});

module.exports = {
  register,
  login,
  logout,
  getMe,
  updateMe,
  changePassword,
};
