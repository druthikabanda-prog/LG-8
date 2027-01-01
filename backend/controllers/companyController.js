const User = require('../models/User');
const Company = require('../models/Company');
const Job = require('../models/Job');
const Application = require('../models/Application');
const { signAccessToken } = require('../middleware/auth');
const { AppError, sendSuccess, asyncHandler } = require('../utils/apiResponse');
const { ROLES, COMPANY_APPROVAL_STATUSES } = require('../utils/constants');
const { buildPagination, buildSort, paginationMeta, escapeRegex } = require('../utils/pagination');
const { logActivity } = require('../services/activityLogger');
const { createNotification } = require('../services/notificationService');

/**
 * POST /api/companies/register
 * Registers a company user + company profile (always starts as pending approval).
 */
const registerCompany = asyncHandler(async (req, res) => {
  const {
    name,
    email,
    password,
    companyName,
    industry,
    website = '',
    location,
    description = '',
    hrName = '',
    hrPhone = '',
  } = req.body;

  const normalizedEmail = String(email).trim().toLowerCase();
  const existingUser = await User.findOne({ email: normalizedEmail });
  if (existingUser) {
    throw new AppError('This email is already registered.', 409);
  }

  const trimmedCompanyName = String(companyName).trim();
  const existingCompany = await Company.findOne({
    companyName: new RegExp(`^${escapeRegex(trimmedCompanyName)}$`, 'i'),
  });
  if (existingCompany) {
    throw new AppError('This company is already registered.', 409);
  }

  const passwordHash = await User.hashPassword(password);

  const user = await User.create({
    name: String(name || hrName || companyName).trim(),
    email: normalizedEmail,
    passwordHash,
    role: ROLES.COMPANY,
    isActive: true,
    lastLoginAt: new Date(),
  });

  let company;
  try {
    company = await Company.create({
      user: user._id,
      companyName: String(companyName).trim(),
      industry: String(industry).trim(),
      website: String(website || '').trim(),
      location: String(location).trim(),
      description: String(description || '').trim(),
      hrName: String(hrName || name || '').trim(),
      hrPhone: String(hrPhone || '').trim(),
      isApproved: false,
      approvalStatus: 'pending',
    });
  } catch (err) {
    await User.findByIdAndDelete(user._id).catch(() => {});
    throw err;
  }

  const token = signAccessToken(user);

  await logActivity({
    actor: user,
    actionType: 'COMPANY_REGISTERED',
    entityType: 'Company',
    entityId: company._id,
    description: `New company registered (pending approval): ${company.companyName} (${company.industry})`,
  });

  return sendSuccess(res, 201, 'Company registered successfully. Awaiting placement officer approval.', {
    token,
    user: user.toJSON(),
    profile: company.toJSON(),
  });
});

/**
 * GET /api/companies/me
 */
const getMyCompany = asyncHandler(async (req, res) => {
  const company = await Company.findOne({ user: req.user._id })
    .populate('user', 'name email isActive lastLoginAt')
    .populate('approvedBy', 'name email');
  if (!company) {
    throw new AppError('Company profile not found.', 404);
  }

  const [jobCount, approvedJobCount, applicationCount, selectedCount] = await Promise.all([
    Job.countDocuments({ company: company._id }),
    Job.countDocuments({ company: company._id, isApproved: true, status: 'approved' }),
    Application.countDocuments({ company: company._id }),
    Application.countDocuments({ company: company._id, status: 'selected' }),
  ]);

  return sendSuccess(res, 200, 'Company profile retrieved.', {
    ...company.toJSON(),
    stats: {
      jobCount,
      approvedJobCount,
      applicationCount,
      selectedCount,
    },
  });
});

/**
 * PUT /api/companies/me
 */
const updateMyCompany = asyncHandler(async (req, res) => {
  const company = await Company.findOne({ user: req.user._id });
  if (!company) {
    throw new AppError('Company profile not found.', 404);
  }

  const { companyName, industry, website, location, description, hrName, hrPhone, contactEmail, logoUrl } = req.body;
  if (companyName !== undefined) {
    const trimmedCompanyName = String(companyName).trim();
    if (trimmedCompanyName.toLowerCase() !== company.companyName.toLowerCase()) {
      const duplicate = await Company.findOne({
        companyName: new RegExp(`^${escapeRegex(trimmedCompanyName)}$`, 'i'),
        _id: { $ne: company._id },
      });
      if (duplicate) {
        throw new AppError('This company name is already registered.', 409);
      }
    }
    company.companyName = trimmedCompanyName;
  }
  if (industry !== undefined) company.industry = String(industry).trim();
  if (website !== undefined) company.website = String(website).trim();
  if (location !== undefined) company.location = String(location).trim();
  if (description !== undefined) company.description = String(description).trim();
  if (hrName !== undefined) company.hrName = String(hrName).trim();
  if (hrPhone !== undefined) company.hrPhone = String(hrPhone).trim();
  if (contactEmail !== undefined) company.contactEmail = String(contactEmail).trim().toLowerCase();
  if (logoUrl !== undefined) {
    const cleanLogo = String(logoUrl || '').trim();
    if (!cleanLogo) {
      company.logoUrl = '';
    } else if (/^data:image\/(png|jpeg|jpg|webp|svg\+xml);base64,/i.test(cleanLogo) || /^https?:\/\//i.test(cleanLogo)) {
      company.logoUrl = cleanLogo;
    } else {
      throw new AppError('Logo must be an image upload (PNG/JPG/WebP/SVG) or valid http(s) URL.', 400);
    }
  }

  await company.save();

  await logActivity({
    actor: req.user,
    actionType: 'COMPANY_UPDATED',
    entityType: 'Company',
    entityId: company._id,
    description: `Company updated profile: ${company.companyName}`,
  });

  return sendSuccess(res, 200, 'Company profile updated successfully.', company.toJSON());
});

/**
 * GET /api/companies
 * Admin/Officer see all companies; public/students see approved companies only.
 */
const listCompanies = asyncHandler(async (req, res) => {
  const { page, limit, skip } = buildPagination(req.query, 15, 100);
  const sort = buildSort(
    req.query.sort,
    { companyName: 'companyName', industry: 'industry', createdAt: 'createdAt', approvalStatus: 'approvalStatus' },
    { createdAt: -1 }
  );

  const filter = {};
  const isPrivileged = req.user && (req.user.role === ROLES.ADMIN || req.user.role === ROLES.OFFICER);

  if (!isPrivileged) {
    filter.approvalStatus = 'approved';
  } else if (req.query.approvalStatus && COMPANY_APPROVAL_STATUSES.includes(req.query.approvalStatus)) {
    filter.approvalStatus = req.query.approvalStatus;
  }

  if (req.query.industry && req.query.industry.trim()) {
    filter.industry = new RegExp(escapeRegex(req.query.industry.trim()), 'i');
  }
  if (req.query.search && req.query.search.trim()) {
    const rx = new RegExp(escapeRegex(req.query.search.trim()), 'i');
    filter.$or = [{ companyName: rx }, { industry: rx }, { location: rx }];
  }

  const [companies, total] = await Promise.all([
    Company.find(filter)
      .populate('user', 'name email isActive lastLoginAt')
      .populate('approvedBy', 'name email')
      .sort(sort)
      .skip(skip)
      .limit(limit),
    Company.countDocuments(filter),
  ]);

  return sendSuccess(
    res,
    200,
    'Companies retrieved successfully.',
    companies.map((c) => c.toJSON()),
    paginationMeta(total, page, limit)
  );
});

/**
 * GET /api/companies/:id
 */
const getCompanyById = asyncHandler(async (req, res) => {
  const company = await Company.findById(req.params.id)
    .populate('user', 'name email isActive')
    .populate('approvedBy', 'name email');

  if (!company) {
    throw new AppError('Company not found.', 404);
  }

  const isPrivileged = req.user && (req.user.role === ROLES.ADMIN || req.user.role === ROLES.OFFICER);
  const isOwner = req.user && String(company.user._id) === String(req.user._id);
  if (!isPrivileged && !isOwner && company.approvalStatus !== 'approved') {
    throw new AppError('Access denied.', 403);
  }

  return sendSuccess(res, 200, 'Company details retrieved.', company.toJSON());
});

/**
 * PATCH /api/companies/:id/approve
 * Placement Officer / Admin approves or rejects a company registration.
 */
const approveCompany = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { status, isApproved, notes = '' } = req.body;

  const company = await Company.findById(id).populate('user', 'name email');
  if (!company) {
    throw new AppError('Company not found.', 404);
  }

  let nextStatus = status;
  if (!nextStatus && typeof isApproved === 'boolean') {
    nextStatus = isApproved ? 'approved' : 'rejected';
  }
  if (!['approved', 'rejected', 'pending'].includes(nextStatus)) {
    throw new AppError('Invalid approval status. Must be "approved", "rejected", or "pending".', 400);
  }

  company.approvalStatus = nextStatus;
  company.isApproved = nextStatus === 'approved';
  company.approvalNotes = String(notes || '').trim();
  company.approvedBy = req.user._id;
  company.approvedAt = new Date();
  await company.save();

  await createNotification({
    userId: company.user?._id,
    title: nextStatus === 'approved' ? 'Company Verified' : `Company Status: ${nextStatus.toUpperCase()}`,
    message: nextStatus === 'approved'
      ? `${company.companyName} has been verified. You can now post job openings and issue placement offers.`
      : `Your company verification status is "${nextStatus}".${company.approvalNotes ? ` Note: ${company.approvalNotes}` : ''}`,
    type: nextStatus === 'approved' ? 'success' : 'warning',
    entityType: 'Company',
    entityId: company._id,
  });

  await logActivity({
    actor: req.user,
    actionType: `COMPANY_${nextStatus.toUpperCase()}`,
    entityType: 'Company',
    entityId: company._id,
    description: `Company "${company.companyName}" marked as ${nextStatus.toUpperCase()}`,
    metadata: { notes: company.approvalNotes },
  });

  return sendSuccess(res, 200, `Company ${nextStatus} successfully.`, company.toJSON());
});

module.exports = {
  registerCompany,
  getMyCompany,
  updateMyCompany,
  listCompanies,
  getCompanyById,
  approveCompany,
};
