const mongoose = require('mongoose');
const Job = require('../models/Job');
const Company = require('../models/Company');
const Student = require('../models/Student');
const Application = require('../models/Application');
const { AppError, sendSuccess, asyncHandler } = require('../utils/apiResponse');
const { ROLES, BRANCHES, JOB_STATUSES, WORK_MODES, JOB_TYPES } = require('../utils/constants');
const { buildPagination, buildSort, paginationMeta, escapeRegex } = require('../utils/pagination');
const { checkStudentEligibility } = require('../services/eligibilityService');
const { logActivity } = require('../services/activityLogger');
const env = require('../config/env');

/**
 * GET /api/jobs
 * Role-aware listing with search, filter, sort, pagination, and live eligibility evaluation for students.
 */
const listJobs = asyncHandler(async (req, res) => {
  const { page, limit, skip } = buildPagination(req.query, 12, 100);
  const sort = buildSort(
    req.query.sort,
    {
      title: 'title',
      packageLpa: 'packageLpa',
      deadline: 'deadline',
      createdAt: 'createdAt',
      location: 'location',
    },
    { createdAt: -1 }
  );

  const filter = {};
  const role = req.user ? req.user.role : null;

  if (role === ROLES.COMPANY) {
    const company = await Company.findOne({ user: req.user._id });
    if (!company) {
      return sendSuccess(res, 200, 'Jobs retrieved.', [], paginationMeta(0, page, limit));
    }
    filter.company = company._id;
    if (req.query.status && JOB_STATUSES.includes(req.query.status)) {
      filter.status = req.query.status;
    }
  } else if (role === ROLES.ADMIN || role === ROLES.OFFICER) {
    if (req.query.status && JOB_STATUSES.includes(req.query.status)) {
      filter.status = req.query.status;
    }
    if (req.query.company) {
      if (!mongoose.isValidObjectId(req.query.company)) {
        throw new AppError('Invalid company filter identifier.', 400);
      }
      filter.company = req.query.company;
    }
  } else {
    // Public or student only sees approved open jobs
    filter.isApproved = true;
    filter.status = 'approved';
    if (req.query.includeExpired !== 'true') {
      filter.deadline = { $gte: new Date() };
    }
  }

  if (req.query.branch && BRANCHES.includes(String(req.query.branch).toUpperCase())) {
    filter['eligibility.eligibleBranches'] = String(req.query.branch).toUpperCase();
  }
  if (req.query.workMode && WORK_MODES.includes(req.query.workMode)) {
    filter.workMode = req.query.workMode;
  }
  if (req.query.jobType && JOB_TYPES.includes(req.query.jobType)) {
    filter.jobType = req.query.jobType;
  }
  if (req.query.location && req.query.location.trim()) {
    filter.location = new RegExp(escapeRegex(req.query.location.trim()), 'i');
  }
  if (req.query.minPackage !== undefined && req.query.minPackage !== '') {
    const minPkg = Number.parseFloat(req.query.minPackage);
    if (!Number.isNaN(minPkg)) filter.packageLpa = { $gte: minPkg };
  }
  if (req.query.search && req.query.search.trim()) {
    const rx = new RegExp(escapeRegex(req.query.search.trim()), 'i');
    const matchedCompanies = await Company.find({ companyName: rx }).select('_id');
    const companyIds = matchedCompanies.map((c) => c._id);
    filter.$or = [
      { title: rx },
      { description: rx },
      { location: rx },
      { skillsRequired: rx },
      ...(companyIds.length ? [{ company: { $in: companyIds } }] : []),
    ];
  }

  const eligibleOnly = role === ROLES.STUDENT && req.query.eligibleOnly === 'true';

  let jobs;
  let total;
  let student = null;

  if (eligibleOnly) {
    student = await Student.findOne({ user: req.user._id });
    const allJobs = await Job.find(filter)
      .populate('company', 'companyName industry location website logoUrl approvalStatus')
      .populate('approvedBy', 'name email')
      .sort(sort);
    const eligibleDocs = student
      ? allJobs.filter((j) => checkStudentEligibility(student, j).eligible)
      : [];
    total = eligibleDocs.length;
    jobs = eligibleDocs.slice(skip, skip + limit);
  } else {
    [jobs, total] = await Promise.all([
      Job.find(filter)
        .populate('company', 'companyName industry location website logoUrl approvalStatus')
        .populate('approvedBy', 'name email')
        .sort(sort)
        .skip(skip)
        .limit(limit),
      Job.countDocuments(filter),
    ]);
  }

  let appliedMap = new Map();
  let applicantCountMap = new Map();

  if (role === ROLES.STUDENT) {
    if (!student) {
      student = await Student.findOne({ user: req.user._id });
    }
    if (student && jobs.length > 0) {
      const jobIds = jobs.map((j) => j._id);
      const apps = await Application.find({ student: student._id, job: { $in: jobIds } }).select('job status appliedAt');
      for (const app of apps) {
        appliedMap.set(String(app.job), { status: app.status, appliedAt: app.appliedAt, applicationId: app._id });
      }
    }
  } else if ((role === ROLES.COMPANY || role === ROLES.ADMIN || role === ROLES.OFFICER) && jobs.length > 0) {
    const counts = await Application.aggregate([
      { $match: { job: { $in: jobs.map((j) => j._id) } } },
      { $group: { _id: '$job', count: { $sum: 1 } } },
    ]);
    for (const c of counts) {
      applicantCountMap.set(String(c._id), c.count);
    }
  }

  const data = jobs.map((job) => {
    const item = job.toJSON();
    if (student) {
      item.eligibilityCheck = checkStudentEligibility(student, job);
      const applied = appliedMap.get(String(job._id));
      item.hasApplied = Boolean(applied);
      item.myApplication = applied || null;
    }
    if (applicantCountMap.size > 0 || role === ROLES.COMPANY || role === ROLES.ADMIN || role === ROLES.OFFICER) {
      item.applicantCount = applicantCountMap.get(String(job._id)) || 0;
    }
    return item;
  });

  return sendSuccess(res, 200, 'Jobs retrieved successfully.', data, paginationMeta(total, page, limit));
});

/**
 * GET /api/jobs/:id
 */
const getJobById = asyncHandler(async (req, res) => {
  const job = await Job.findById(req.params.id)
    .populate('company', 'companyName industry location website description logoUrl contactEmail approvalStatus user')
    .populate('approvedBy', 'name email');

  if (!job) {
    throw new AppError('Job posting not found.', 404);
  }

  const role = req.user ? req.user.role : null;
  const isPrivileged = role === ROLES.ADMIN || role === ROLES.OFFICER;
  const isOwner = role === ROLES.COMPANY && job.company && String(job.company.user) === String(req.user._id);

  if (!isPrivileged && !isOwner && !(job.isApproved && job.status === 'approved')) {
    throw new AppError('This job posting is not available.', 403);
  }

  const result = job.toJSON();
  if (result.company && result.company.user) {
    delete result.company.user;
  }

  if (role === ROLES.STUDENT) {
    const student = await Student.findOne({ user: req.user._id });
    if (student) {
      result.eligibilityCheck = checkStudentEligibility(student, job);
      const existing = await Application.findOne({ student: student._id, job: job._id }).select('status appliedAt');
      result.hasApplied = Boolean(existing);
      result.myApplication = existing ? existing.toJSON() : null;
    }
  } else if (isPrivileged || isOwner) {
    result.applicantCount = await Application.countDocuments({ job: job._id });
  }

  return sendSuccess(res, 200, 'Job details retrieved.', result);
});

/**
 * GET /api/jobs/:id/eligibility
 * Student explicitly checks eligibility for a specific job.
 */
const checkJobEligibility = asyncHandler(async (req, res) => {
  const job = await Job.findById(req.params.id).populate('company', 'companyName');
  if (!job) {
    throw new AppError('Job posting not found.', 404);
  }
  if (!job.isApproved || job.status !== 'approved') {
    throw new AppError('This job posting is not currently open for eligibility review.', 403);
  }

  const student = await Student.findOne({ user: req.user._id });
  if (!student) {
    throw new AppError('Student profile not found.', 404);
  }

  const evaluation = checkStudentEligibility(student, job);
  return sendSuccess(res, 200, evaluation.eligible ? 'Student is eligible for this job.' : 'Student is not eligible for this job.', {
    jobId: job._id,
    jobTitle: job.title,
    companyName: job.company?.companyName || '',
    ...evaluation,
  });
});

/**
 * POST /api/jobs
 * Approved companies (or Admin/Officer specifying companyId) create a job posting.
 */
const createJob = asyncHandler(async (req, res) => {
  let company = null;

  if (req.user.role === ROLES.COMPANY) {
    company = await Company.findOne({ user: req.user._id });
    if (!company) {
      throw new AppError('Company profile not found.', 404);
    }
    if (!env.DEMO_MODE && (!company.isApproved || company.approvalStatus !== 'approved')) {
      throw new AppError(
        'Your company must be approved by a Placement Officer before posting job openings.',
        403
      );
    }
  } else if (req.body.companyId) {
    company = await Company.findById(req.body.companyId);
    if (!company) {
      throw new AppError('Selected company not found.', 404);
    }
  } else {
    throw new AppError('A valid companyId is required when creating a job as admin/officer.', 400);
  }

  const {
    title,
    description,
    location,
    workMode = 'on-site',
    jobType = 'full-time',
    packageLpa,
    openings = 1,
    skillsRequired = [],
    softSkillsRequired = [],
    requiredQualifications = '',
    selectionRounds = '',
    deadline,
    eligibility = {},
  } = req.body;

  const deadlineDate = new Date(deadline);
  if (Number.isNaN(deadlineDate.getTime()) || deadlineDate <= new Date()) {
    throw new AppError('Deadline must be a valid future date.', 400);
  }

  const parsedBranches = Array.isArray(eligibility.eligibleBranches)
    ? eligibility.eligibleBranches.map((b) => String(b).toUpperCase()).filter((b) => BRANCHES.includes(b))
    : [];
  if (parsedBranches.length === 0) {
    throw new AppError('Select at least one valid eligible branch.', 400);
  }

  const parsedYears = Array.isArray(eligibility.passingYears)
    ? eligibility.passingYears.map((y) => Number.parseInt(y, 10)).filter((y) => y >= 2000 && y <= 2050)
    : [];

  const parsedSkills = Array.isArray(skillsRequired)
    ? skillsRequired
    : typeof skillsRequired === 'string'
      ? skillsRequired.split(',').map((s) => s.trim()).filter(Boolean)
      : [];

  const parsedSoftSkills = Array.isArray(softSkillsRequired)
    ? softSkillsRequired
    : typeof softSkillsRequired === 'string'
      ? softSkillsRequired.split(',').map((s) => s.trim()).filter(Boolean)
      : [];

  // In academic DEMO_MODE, published jobs appear immediately in the student portal.
  // In production (DEMO_MODE=false), jobs require Placement Officer approval.
  const publishNow = env.DEMO_MODE && req.body.publish !== false;
  const initialStatus = publishNow ? 'approved' : 'pending';

  const job = await Job.create({
    company: company._id,
    createdBy: req.user._id,
    title: String(title).trim(),
    description: String(description).trim(),
    location: String(location).trim(),
    workMode,
    jobType,
    packageLpa: Number(packageLpa),
    openings: Number(openings) || 1,
    skillsRequired: parsedSkills,
    softSkillsRequired: parsedSoftSkills,
    requiredQualifications: String(requiredQualifications || '').trim(),
    selectionRounds: String(selectionRounds || '').trim(),
    deadline: deadlineDate,
    eligibility: {
      minCgpa: Number(eligibility.minCgpa ?? 0),
      maxActiveBacklogs: Number(eligibility.maxActiveBacklogs ?? 0),
      eligibleBranches: Array.from(new Set(parsedBranches)),
      passingYears: Array.from(new Set(parsedYears)),
      requireVerifiedProfile: env.DEMO_MODE ? false : eligibility.requireVerifiedProfile !== false,
      requireSkillsMatch: Boolean(eligibility.requireSkillsMatch),
    },
    status: initialStatus,
    isApproved: publishNow,
    approvedAt: publishNow ? new Date() : null,
  });

  const populated = await Job.findById(job._id).populate('company', 'companyName industry location logoUrl');

  await logActivity({
    actor: req.user,
    actionType: 'JOB_CREATED',
    entityType: 'Job',
    entityId: job._id,
    description: `Job posted (${initialStatus}): "${job.title}" by ${company.companyName} (${job.packageLpa} LPA)`,
  });

  return sendSuccess(
    res,
    201,
    publishNow
      ? 'Job opening published and visible in the student portal.'
      : 'Job posting created and submitted for Placement Officer approval.',
    populated.toJSON()
  );
});

/**
 * PUT /api/jobs/:id
 * Owner company (or Admin/Officer) edits a job posting.
 */
const updateJob = asyncHandler(async (req, res) => {
  const job = await Job.findById(req.params.id).populate('company');
  if (!job) {
    throw new AppError('Job posting not found.', 404);
  }

  const isPrivileged = req.user.role === ROLES.ADMIN || req.user.role === ROLES.OFFICER;
  const isOwner = req.user.role === ROLES.COMPANY && String(job.company?.user) === String(req.user._id);
  if (!isPrivileged && !isOwner) {
    throw new AppError('Access denied. You can only modify jobs created by your company.', 403);
  }

  const {
    title,
    description,
    location,
    workMode,
    jobType,
    packageLpa,
    openings,
    skillsRequired,
    softSkillsRequired,
    requiredQualifications,
    selectionRounds,
    deadline,
    eligibility,
    status,
  } = req.body;

  if (title !== undefined) job.title = String(title).trim();
  if (description !== undefined) job.description = String(description).trim();
  if (location !== undefined) job.location = String(location).trim();
  if (workMode !== undefined && WORK_MODES.includes(workMode)) job.workMode = workMode;
  if (jobType !== undefined && JOB_TYPES.includes(jobType)) job.jobType = jobType;
  if (packageLpa !== undefined) job.packageLpa = Number(packageLpa);
  if (openings !== undefined) job.openings = Number(openings);
  if (skillsRequired !== undefined) {
    job.skillsRequired = Array.isArray(skillsRequired)
      ? skillsRequired
      : String(skillsRequired).split(',').map((s) => s.trim()).filter(Boolean);
  }
  if (softSkillsRequired !== undefined) {
    job.softSkillsRequired = Array.isArray(softSkillsRequired)
      ? softSkillsRequired
      : String(softSkillsRequired).split(',').map((s) => s.trim()).filter(Boolean);
  }
  if (requiredQualifications !== undefined) {
    job.requiredQualifications = String(requiredQualifications || '').trim();
  }
  if (selectionRounds !== undefined) {
    job.selectionRounds = String(selectionRounds || '').trim();
  }
  if (deadline !== undefined) {
    const d = new Date(deadline);
    if (Number.isNaN(d.getTime())) {
      throw new AppError('Invalid deadline date.', 400);
    }
    if (status !== 'closed' && d <= new Date() && String(d.toISOString()) !== String(job.deadline?.toISOString())) {
      throw new AppError('Updated deadline must be a valid future date.', 400);
    }
    job.deadline = d;
  }
  if (eligibility && typeof eligibility === 'object') {
    if (eligibility.minCgpa !== undefined) job.eligibility.minCgpa = Number(eligibility.minCgpa);
    if (eligibility.maxActiveBacklogs !== undefined) job.eligibility.maxActiveBacklogs = Number(eligibility.maxActiveBacklogs);
    if (Array.isArray(eligibility.eligibleBranches) && eligibility.eligibleBranches.length > 0) {
      const validBranches = eligibility.eligibleBranches
        .map((b) => String(b).toUpperCase())
        .filter((b) => BRANCHES.includes(b));
      if (validBranches.length === 0) {
        throw new AppError('Select at least one valid eligible branch.', 400);
      }
      job.eligibility.eligibleBranches = Array.from(new Set(validBranches));
    }
    if (Array.isArray(eligibility.passingYears)) {
      job.eligibility.passingYears = eligibility.passingYears
        .map((y) => Number.parseInt(y, 10))
        .filter((y) => y >= 2000 && y <= 2050);
    }
    if (typeof eligibility.requireVerifiedProfile === 'boolean') {
      job.eligibility.requireVerifiedProfile = eligibility.requireVerifiedProfile;
    }
    if (typeof eligibility.requireSkillsMatch === 'boolean') {
      job.eligibility.requireSkillsMatch = eligibility.requireSkillsMatch;
    }
  }

  // Companies may close or (in DEMO_MODE) publish their own jobs directly
  const previousStatus = job.status;
  if (status === 'closed') {
    job.status = 'closed';
  } else if (status === 'approved' && env.DEMO_MODE) {
    job.status = 'approved';
    job.isApproved = true;
    job.approvedAt = job.approvedAt || new Date();
  }

  const editedContent =
    title !== undefined ||
    description !== undefined ||
    location !== undefined ||
    packageLpa !== undefined ||
    eligibility !== undefined ||
    deadline !== undefined;

  if (!env.DEMO_MODE && isOwner && status !== 'closed' && editedContent && (previousStatus === 'approved' || previousStatus === 'rejected')) {
    job.status = 'pending';
    job.isApproved = false;
    job.approvalNotes =
      previousStatus === 'rejected'
        ? 'Revised by company; awaiting officer review.'
        : 'Updated by company; awaiting re-approval.';
  }

  await job.save();
  const updated = await Job.findById(job._id).populate('company', 'companyName industry location logoUrl');

  await logActivity({
    actor: req.user,
    actionType: status === 'closed' ? 'JOB_CLOSED' : 'JOB_UPDATED',
    entityType: 'Job',
    entityId: job._id,
    description: `Job ${status === 'closed' ? 'closed' : 'updated'}: "${job.title}"`,
  });

  return sendSuccess(res, 200, 'Job posting updated successfully.', updated.toJSON());
});

/**
 * DELETE /api/jobs/:id
 * Owner company or Admin/Officer closes/deletes a job posting.
 * If applications already exist, returns 409 unless closed instead (prevents data loss).
 */
const deleteJob = asyncHandler(async (req, res) => {
  const job = await Job.findById(req.params.id).populate('company');
  if (!job) {
    throw new AppError('Job posting not found.', 404);
  }

  const isPrivileged = req.user.role === ROLES.ADMIN || req.user.role === ROLES.OFFICER;
  const isOwner = req.user.role === ROLES.COMPANY && String(job.company?.user) === String(req.user._id);
  if (!isPrivileged && !isOwner) {
    throw new AppError('Access denied. You can only delete jobs created by your company.', 403);
  }

  const appCount = await Application.countDocuments({ job: job._id });
  if (appCount > 0 && !(isPrivileged && req.query.force === 'true')) {
    job.status = 'closed';
    await job.save();
    return sendSuccess(
      res,
      200,
      `This job already has ${appCount} application(s), so it was closed instead of permanently deleted to preserve records.`,
      job.toJSON()
    );
  }
  if (appCount > 0 && isPrivileged && req.query.force === 'true') {
    await Application.deleteMany({ job: job._id });
  }

  await Job.findByIdAndDelete(job._id);

  await logActivity({
    actor: req.user,
    actionType: 'JOB_DELETED',
    entityType: 'Job',
    entityId: job._id,
    description: `Job deleted: "${job.title}"`,
  });

  return sendSuccess(res, 200, 'Job posting deleted successfully.');
});

/**
 * PATCH /api/jobs/:id/approve
 * Placement Officer / Admin approves, rejects, or closes a job posting.
 */
const approveJob = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { status, isApproved, notes = '' } = req.body;

  const job = await Job.findById(id).populate('company', 'companyName');
  if (!job) {
    throw new AppError('Job posting not found.', 404);
  }

  let nextStatus = status;
  if (!nextStatus && typeof isApproved === 'boolean') {
    nextStatus = isApproved ? 'approved' : 'rejected';
  }
  if (!['approved', 'rejected', 'closed', 'pending'].includes(nextStatus)) {
    throw new AppError('Invalid job status. Must be approved, rejected, closed, or pending.', 400);
  }

  job.status = nextStatus;
  job.isApproved = nextStatus === 'approved';
  job.approvalNotes = String(notes || '').trim();
  job.approvedBy = req.user._id;
  job.approvedAt = new Date();
  await job.save();

  await logActivity({
    actor: req.user,
    actionType: `JOB_${nextStatus.toUpperCase()}`,
    entityType: 'Job',
    entityId: job._id,
    description: `Job "${job.title}" (${job.company?.companyName || 'Unknown'}) marked as ${nextStatus.toUpperCase()}`,
    metadata: { notes: job.approvalNotes },
  });

  return sendSuccess(res, 200, `Job posting ${nextStatus} successfully.`, job.toJSON());
});

module.exports = {
  listJobs,
  getJobById,
  checkJobEligibility,
  createJob,
  updateJob,
  deleteJob,
  approveJob,
};
