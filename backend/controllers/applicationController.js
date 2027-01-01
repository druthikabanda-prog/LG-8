const mongoose = require('mongoose');
const Application = require('../models/Application');
const Job = require('../models/Job');
const Student = require('../models/Student');
const Company = require('../models/Company');
const User = require('../models/User');
const { AppError, sendSuccess, asyncHandler } = require('../utils/apiResponse');
const { ROLES, APPLICATION_STATUSES, BRANCHES } = require('../utils/constants');
const { buildPagination, buildSort, paginationMeta, escapeRegex } = require('../utils/pagination');
const { checkStudentEligibility } = require('../services/eligibilityService');
const { logActivity } = require('../services/activityLogger');
const { streamResumeFile } = require('./studentController');

/**
 * POST /api/jobs/:id/apply
 * Student applies for an eligible approved job. Prevents duplicate applications.
 */
const applyForJob = asyncHandler(async (req, res) => {
  const jobId = req.params.id;
  const { coverNote = '' } = req.body;

  const [job, student] = await Promise.all([
    Job.findById(jobId).populate('company', 'companyName isApproved approvalStatus'),
    Student.findOne({ user: req.user._id }),
  ]);

  if (!job) {
    throw new AppError('Job posting not found.', 404);
  }
  if (!student) {
    throw new AppError('Student profile not found. Please complete your registration profile.', 404);
  }

  // Prevent duplicate application early
  const duplicate = await Application.findOne({ student: student._id, job: job._id });
  if (duplicate) {
    throw new AppError('You have already applied for this job.', 409);
  }

  // Enforce automatic eligibility checking
  const evaluation = checkStudentEligibility(student, job);
  if (!evaluation.eligible) {
    return res.status(400).json({
      success: false,
      message: 'You are not eligible to apply for this job.',
      errors: evaluation.reasons.map((msg) => ({ message: msg })),
      eligibilityCheck: evaluation,
    });
  }

  const application = await Application.create({
    job: job._id,
    student: student._id,
    company: job.company._id,
    status: 'applied',
    appliedAt: new Date(),
    coverNote: String(coverNote || '').trim(),
    resumeSnapshot: student.resume && student.resume.storedFilename
      ? {
          originalFilename: student.resume.originalFilename,
          storedFilename: student.resume.storedFilename,
          uploadedAt: student.resume.uploadedAt,
        }
      : {
          originalFilename: null,
          storedFilename: null,
          uploadedAt: null,
        },
    statusHistory: [
      {
        status: 'applied',
        changedBy: req.user._id,
        changedByRole: ROLES.STUDENT,
        note: 'Application submitted by student.',
        changedAt: new Date(),
      },
    ],
  });

  const populated = await Application.findById(application._id)
    .populate('job', 'title location packageLpa deadline jobType')
    .populate('company', 'companyName industry');

  await logActivity({
    actor: req.user,
    actionType: 'APPLICATION_SUBMITTED',
    entityType: 'Application',
    entityId: application._id,
    description: `${student.rollNumber} applied for "${job.title}" at ${job.company?.companyName || 'Company'}`,
  });

  return sendSuccess(res, 201, 'Application submitted successfully.', populated.toJSON());
});

/**
 * GET /api/applications/my
 * Student fetches their own applications and full status history.
 */
const getMyApplications = asyncHandler(async (req, res) => {
  const student = await Student.findOne({ user: req.user._id });
  if (!student) {
    throw new AppError('Student profile not found.', 404);
  }

  const { page, limit, skip } = buildPagination(req.query, 20, 100);
  const filter = { student: student._id };
  if (req.query.status && APPLICATION_STATUSES.includes(req.query.status)) {
    filter.status = req.query.status;
  }

  const [applications, total] = await Promise.all([
    Application.find(filter)
      .populate('job', 'title location workMode jobType packageLpa deadline status')
      .populate('company', 'companyName industry location')
      .populate('statusHistory.changedBy', 'name role')
      .sort({ appliedAt: -1 })
      .skip(skip)
      .limit(limit),
    Application.countDocuments(filter),
  ]);

  return sendSuccess(
    res,
    200,
    'Your applications retrieved successfully.',
    applications.map((a) => a.toJSON()),
    paginationMeta(total, page, limit)
  );
});

/**
 * GET /api/applications
 * Admin & Officer see all applications; Company sees ONLY applications to its own jobs.
 */
const listApplications = asyncHandler(async (req, res) => {
  const { page, limit, skip } = buildPagination(req.query, 20, 100);
  const sort = buildSort(
    req.query.sort,
    { appliedAt: 'appliedAt', status: 'status', createdAt: 'createdAt' },
    { appliedAt: -1 }
  );

  const filter = {};

  if (req.user.role === ROLES.COMPANY) {
    const company = await Company.findOne({ user: req.user._id });
    if (!company) {
      throw new AppError('Company profile not found.', 404);
    }
    filter.company = company._id;
  } else if (req.query.company) {
    if (!mongoose.isValidObjectId(req.query.company)) {
      throw new AppError('Invalid company filter identifier.', 400);
    }
    filter.company = req.query.company;
  }

  if (req.query.job) {
    if (!mongoose.isValidObjectId(req.query.job)) {
      throw new AppError('Invalid job filter identifier.', 400);
    }
    filter.job = req.query.job;
  }
  if (req.query.status && APPLICATION_STATUSES.includes(req.query.status)) {
    filter.status = req.query.status;
  }

  // Optional branch/search filters against Student/User
  if ((req.query.branch && BRANCHES.includes(String(req.query.branch).toUpperCase())) || (req.query.search && req.query.search.trim())) {
    const studentFilter = {};
    if (req.query.branch && BRANCHES.includes(String(req.query.branch).toUpperCase())) {
      studentFilter.branch = String(req.query.branch).toUpperCase();
    }
    if (req.query.search && req.query.search.trim()) {
      const rx = new RegExp(escapeRegex(req.query.search.trim()), 'i');
      const matchedUsers = await User.find({ role: ROLES.STUDENT, $or: [{ name: rx }, { email: rx }] }).select('_id');
      studentFilter.$or = [
        { rollNumber: rx },
        { user: { $in: matchedUsers.map((u) => u._id) } },
      ];
    }
    const matchedStudents = await Student.find(studentFilter).select('_id');
    filter.student = { $in: matchedStudents.map((s) => s._id) };
  }

  const [applications, total] = await Promise.all([
    Application.find(filter)
      .populate({
        path: 'student',
        populate: { path: 'user', select: 'name email' },
      })
      .populate('job', 'title location packageLpa deadline jobType')
      .populate('company', 'companyName industry')
      .populate('statusHistory.changedBy', 'name role')
      .sort(sort)
      .skip(skip)
      .limit(limit),
    Application.countDocuments(filter),
  ]);

  return sendSuccess(
    res,
    200,
    'Applications retrieved successfully.',
    applications.map((a) => a.toJSON()),
    paginationMeta(total, page, limit)
  );
});

/**
 * GET /api/applications/:id
 */
const getApplicationById = asyncHandler(async (req, res) => {
  const application = await Application.findById(req.params.id)
    .populate({
      path: 'student',
      populate: { path: 'user', select: 'name email' },
    })
    .populate('job', 'title location packageLpa deadline eligibility')
    .populate('company', 'companyName industry user')
    .populate('statusHistory.changedBy', 'name role');

  if (!application) {
    throw new AppError('Application not found.', 404);
  }

  const isPrivileged = req.user.role === ROLES.ADMIN || req.user.role === ROLES.OFFICER;
  const isStudentOwner = req.user.role === ROLES.STUDENT && String(application.student?.user?._id) === String(req.user._id);
  const isCompanyOwner = req.user.role === ROLES.COMPANY && String(application.company?.user) === String(req.user._id);

  if (!isPrivileged && !isStudentOwner && !isCompanyOwner) {
    throw new AppError('Access denied.', 403);
  }

  const payload = application.toJSON();
  if (payload.company && payload.company.user) delete payload.company.user;

  return sendSuccess(res, 200, 'Application retrieved successfully.', payload);
});

/**
 * PATCH /api/applications/:id/status
 * Officer, Admin, or owning Company updates status (applied/shortlisted/selected/rejected).
 */
const updateApplicationStatus = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { status, note = '' } = req.body;

  if (!APPLICATION_STATUSES.includes(status)) {
    throw new AppError(`Invalid status. Allowed values: ${APPLICATION_STATUSES.join(', ')}.`, 400);
  }

  const application = await Application.findById(id)
    .populate('company', 'companyName user isApproved approvalStatus')
    .populate('job', 'title')
    .populate({ path: 'student', populate: { path: 'user', select: 'name email' } });

  if (!application) {
    throw new AppError('Application not found.', 404);
  }

  const isPrivileged = req.user.role === ROLES.ADMIN || req.user.role === ROLES.OFFICER;
  const isCompanyOwner = req.user.role === ROLES.COMPANY && String(application.company?.user) === String(req.user._id);

  if (!isPrivileged && !isCompanyOwner) {
    throw new AppError('Access denied. You can only update applications for your own job postings.', 403);
  }

  if (isCompanyOwner && (!application.company?.isApproved || application.company?.approvalStatus !== 'approved')) {
    throw new AppError('Your company account must remain approved to update application statuses.', 403);
  }

  const previousStatus = application.status;
  // Transition guards for companies (Admin/Officer may override for corrections)
  if (!isPrivileged && previousStatus !== status) {
    const allowedCompanyTransitions = {
      applied: ['shortlisted', 'selected', 'rejected'],
      shortlisted: ['selected', 'rejected', 'applied'],
      selected: [],
      rejected: [],
    };
    if (!allowedCompanyTransitions[previousStatus]?.includes(status)) {
      throw new AppError(
        `Cannot transition application from "${previousStatus}" to "${status}". Contact the Placement Officer if a correction is needed.`,
        400
      );
    }
  }
  application.status = status;
  application.statusHistory.push({
    status,
    changedBy: req.user._id,
    changedByRole: req.user.role,
    note: String(note || `Status changed from ${previousStatus} to ${status}.`).trim(),
    changedAt: new Date(),
  });
  await application.save();

  const updated = await Application.findById(application._id)
    .populate({ path: 'student', populate: { path: 'user', select: 'name email' } })
    .populate('job', 'title location packageLpa')
    .populate('company', 'companyName industry')
    .populate('statusHistory.changedBy', 'name role');

  await logActivity({
    actor: req.user,
    actionType: `APPLICATION_${status.toUpperCase()}`,
    entityType: 'Application',
    entityId: application._id,
    description: `${application.student?.rollNumber || 'Student'} for "${application.job?.title || 'Job'}" at ${application.company?.companyName || 'Company'}: ${previousStatus} → ${status}`,
    metadata: { note: String(note || '').trim() },
  });

  return sendSuccess(res, 200, `Application status updated to "${status}".`, updated.toJSON());
});

/**
 * GET /api/applications/:id/resume
 * Authorized resume download linked directly to an application record.
 */
const downloadApplicationResume = asyncHandler(async (req, res) => {
  const application = await Application.findById(req.params.id)
    .populate('student')
    .populate('company', 'user');

  if (!application) {
    throw new AppError('Application not found.', 404);
  }

  const isPrivileged = req.user.role === ROLES.ADMIN || req.user.role === ROLES.OFFICER;
  const isStudentOwner = req.user.role === ROLES.STUDENT && String(application.student?.user) === String(req.user._id);
  const isCompanyOwner = req.user.role === ROLES.COMPANY && String(application.company?.user) === String(req.user._id);

  if (!isPrivileged && !isStudentOwner && !isCompanyOwner) {
    throw new AppError('Access denied. You are not authorized to download this resume.', 403);
  }

  const stored =
    (application.resumeSnapshot && application.resumeSnapshot.storedFilename) ||
    (application.student && application.student.resume && application.student.resume.storedFilename);
  const original =
    (application.resumeSnapshot && application.resumeSnapshot.originalFilename) ||
    (application.student && application.student.resume && application.student.resume.originalFilename) ||
    `${application.student?.rollNumber || 'student'}_resume.pdf`;

  streamResumeFile(res, stored, original);
});

/**
 * PATCH /api/applications/:id/withdraw
 * Student withdraws their own application while it is still in "applied" state.
 */
const withdrawApplication = asyncHandler(async (req, res) => {
  const student = await Student.findOne({ user: req.user._id });
  if (!student) {
    throw new AppError('Student profile not found.', 404);
  }

  const application = await Application.findById(req.params.id)
    .populate('job', 'title')
    .populate('company', 'companyName');

  if (!application) {
    throw new AppError('Application not found.', 404);
  }
  if (String(application.student) !== String(student._id)) {
    throw new AppError('Access denied. You can only withdraw your own applications.', 403);
  }
  if (application.status !== 'applied') {
    throw new AppError(
      `Only applications with status "applied" can be withdrawn (current status: "${application.status}").`,
      400
    );
  }

  await Application.findByIdAndDelete(application._id);

  await logActivity({
    actor: req.user,
    actionType: 'APPLICATION_WITHDRAWN',
    entityType: 'Application',
    entityId: application._id,
    description: `${student.rollNumber} withdrew application for "${application.job?.title || 'Job'}" at ${application.company?.companyName || 'Company'}`,
  });

  return sendSuccess(res, 200, 'Application withdrawn successfully.');
});

module.exports = {
  applyForJob,
  getMyApplications,
  listApplications,
  getApplicationById,
  updateApplicationStatus,
  withdrawApplication,
  downloadApplicationResume,
};
