const mongoose = require('mongoose');
const Application = require('../models/Application');
const Job = require('../models/Job');
const Student = require('../models/Student');
const Company = require('../models/Company');
const User = require('../models/User');
const Offer = require('../models/Offer');
const { AppError, sendSuccess, asyncHandler } = require('../utils/apiResponse');
const { ROLES, APPLICATION_STATUSES, BRANCHES, DRIVE_MODES, INTERVIEW_RESULTS } = require('../utils/constants');
const { buildPagination, buildSort, paginationMeta, escapeRegex } = require('../utils/pagination');
const { checkStudentEligibility } = require('../services/eligibilityService');
const { logActivity } = require('../services/activityLogger');
const { createNotification } = require('../services/notificationService');
const { streamResumeFile } = require('./studentController');
const env = require('../config/env');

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
      .populate('job', 'title location packageLpa deadline jobType eligibility')
      .populate('company', 'companyName industry')
      .populate('statusHistory.changedBy', 'name role')
      .sort(sort)
      .skip(skip)
      .limit(limit),
    Application.countDocuments(filter),
  ]);

  const appIds = applications.map((a) => a._id);
  const offers = await Offer.find({ application: { $in: appIds } }).select('application status designation packageLpa isTestOffer');
  const offerMap = new Map(offers.map((o) => [String(o.application), o.toJSON()]));

  let rows = applications.map((a) => {
    const obj = a.toJSON();
    obj.offer = offerMap.get(String(a._id)) || null;
    obj.eligibilityCheck = a.student && a.job ? checkStudentEligibility(a.student, { ...a.job.toObject(), isApproved: true, status: 'approved' }) : null;
    return obj;
  });

  if (req.query.eligibleOnly === 'true') {
    rows = rows.filter((r) => r.eligibilityCheck?.eligible);
  }

  return sendSuccess(
    res,
    200,
    'Applications retrieved successfully.',
    rows,
    paginationMeta(req.query.eligibleOnly === 'true' ? rows.length : total, page, limit)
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

  if (!env.DEMO_MODE && isCompanyOwner && (!application.company?.isApproved || application.company?.approvalStatus !== 'approved')) {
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

  await createNotification({
    userId: application.student?.user?._id,
    title: `Application ${status.toUpperCase()}: ${application.job?.title || 'Job'}`,
    message: `Your application at ${application.company?.companyName || 'Company'} has been updated to "${status}".${note ? ` Note: ${String(note).trim()}` : ''}`,
    type: status === 'selected' ? 'success' : status === 'rejected' ? 'warning' : 'info',
    entityType: 'Application',
    entityId: application._id,
  });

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
 * PATCH /api/applications/:id/interview
 * Schedule an interview or update interview result/feedback.
 */
const scheduleOrUpdateInterview = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const {
    round,
    scheduledAt,
    mode,
    locationOrLink,
    interviewer,
    notes,
    result,
    feedback,
  } = req.body;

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
    throw new AppError('Access denied. You can only manage interviews for your own openings.', 403);
  }
  if (!env.DEMO_MODE && isCompanyOwner && (!application.company?.isApproved || application.company?.approvalStatus !== 'approved')) {
    throw new AppError('Only verified companies can schedule or update interviews.', 403);
  }

  const current = application.interview ? application.interview.toObject() : {};
  const nextInterview = {
    ...current,
    isScheduled: current.isScheduled || Boolean(scheduledAt),
    round: round !== undefined ? String(round).trim() : (current.round || 'Technical Interview'),
    scheduledAt: scheduledAt ? new Date(scheduledAt) : current.scheduledAt || null,
    mode: mode && DRIVE_MODES.includes(mode) ? mode : (current.mode || 'virtual'),
    locationOrLink: locationOrLink !== undefined ? String(locationOrLink).trim() : (current.locationOrLink || ''),
    interviewer: interviewer !== undefined ? String(interviewer).trim() : (current.interviewer || ''),
    notes: notes !== undefined ? String(notes).trim() : (current.notes || ''),
    result: result && INTERVIEW_RESULTS.includes(result) ? result : (current.result || 'pending'),
    feedback: feedback !== undefined ? String(feedback).trim() : (current.feedback || ''),
    updatedBy: req.user._id,
    updatedAt: new Date(),
  };

  if (nextInterview.scheduledAt && Number.isNaN(new Date(nextInterview.scheduledAt).getTime())) {
    throw new AppError('Please provide a valid interview date and time.', 400);
  }

  application.interview = nextInterview;

  // Automatically shortlist applied candidates when an interview is scheduled
  const isNewSchedule = Boolean(scheduledAt) && !result;
  if (application.status === 'applied' && nextInterview.isScheduled) {
    application.status = 'shortlisted';
    application.statusHistory.push({
      status: 'shortlisted',
      changedBy: req.user._id,
      changedByRole: req.user.role,
      note: `Interview scheduled: ${nextInterview.round} (${nextInterview.mode}).`,
      changedAt: new Date(),
    });
  } else if (scheduledAt || result) {
    application.statusHistory.push({
      status: application.status,
      changedBy: req.user._id,
      changedByRole: req.user.role,
      note: result
        ? `Interview result updated to "${nextInterview.result}"${nextInterview.feedback ? ` — ${nextInterview.feedback}` : ''}.`
        : `Interview updated: ${nextInterview.round} (${nextInterview.mode}).`,
      changedAt: new Date(),
    });
  }

  await application.save();

  const updated = await Application.findById(application._id)
    .populate({ path: 'student', populate: { path: 'user', select: 'name email' } })
    .populate('job', 'title location packageLpa')
    .populate('company', 'companyName industry')
    .populate('statusHistory.changedBy', 'name role');

  await createNotification({
    userId: application.student?.user?._id,
    title: isNewSchedule
      ? `Interview Scheduled: ${application.company?.companyName || 'Company'}`
      : `Interview Update: ${application.job?.title || 'Job'}`,
    message: result
      ? `Interview result for "${application.job?.title}" is "${nextInterview.result}".${nextInterview.feedback ? ` Feedback: ${nextInterview.feedback}` : ''}`
      : `${nextInterview.round} scheduled${nextInterview.scheduledAt ? ` on ${new Date(nextInterview.scheduledAt).toLocaleString('en-IN')}` : ''} (${nextInterview.mode}).${nextInterview.locationOrLink ? ` Details: ${nextInterview.locationOrLink}` : ''}`,
    type: nextInterview.result === 'passed' ? 'success' : nextInterview.result === 'failed' ? 'warning' : 'info',
    entityType: 'Application',
    entityId: application._id,
  });

  await logActivity({
    actor: req.user,
    actionType: result ? 'INTERVIEW_RESULT_UPDATED' : 'INTERVIEW_SCHEDULED',
    entityType: 'Application',
    entityId: application._id,
    description: `${application.student?.rollNumber || 'Student'} (${application.job?.title}): ${result ? `Interview result -> ${nextInterview.result}` : `Scheduled ${nextInterview.round}`}`,
  });

  return sendSuccess(res, 200, result ? 'Interview result updated.' : 'Interview scheduled successfully.', updated.toJSON());
});

/**
 * GET /api/applications/:id/resume
 * Authorized resume download linked directly to an application record.
 */
const downloadApplicationResume = asyncHandler(async (req, res) => {
  const application = await Application.findById(req.params.id)
    .populate({ path: 'student', select: '+resume.contentBase64' })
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

  streamResumeFile(res, stored, original, application.student && application.student.resume && application.student.resume.contentBase64);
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
  scheduleOrUpdateInterview,
  withdrawApplication,
  downloadApplicationResume,
};
