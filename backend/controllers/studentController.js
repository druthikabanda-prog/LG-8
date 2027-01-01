const fs = require('fs');
const path = require('path');
const Student = require('../models/Student');
const Company = require('../models/Company');
const Application = require('../models/Application');
const User = require('../models/User');
const env = require('../config/env');
const { AppError, sendSuccess, asyncHandler } = require('../utils/apiResponse');
const { ROLES, BRANCHES } = require('../utils/constants');
const { buildPagination, buildSort, paginationMeta, escapeRegex } = require('../utils/pagination');
const { isValidPdfSignature, safeDeleteFile, sanitizeOriginalFilename } = require('../utils/fileValidator');
const { logActivity } = require('../services/activityLogger');
const { createNotification } = require('../services/notificationService');

/**
 * GET /api/students/me
 */
const getMyProfile = asyncHandler(async (req, res) => {
  const student = await Student.findOne({ user: req.user._id }).populate('user', 'name email role isActive lastLoginAt');
  if (!student) {
    throw new AppError('Student profile not found.', 404);
  }
  return sendSuccess(res, 200, 'Student profile retrieved.', student.toJSON());
});

/**
 * PUT /api/students/me
 */
const updateMyProfile = asyncHandler(async (req, res) => {
  const student = await Student.findOne({ user: req.user._id });
  if (!student) {
    throw new AppError('Student profile not found.', 404);
  }

  const {
    name,
    rollNumber,
    branch,
    cgpa,
    passingYear,
    activeBacklogs,
    skills,
    specialization,
    softSkills,
    certifications,
    projects,
    phone,
    bio,
    linkedinUrl,
    githubUrl,
    collegeName,
    class12School,
    class12Board,
    class12Year,
    class12Score,
    class10School,
    class10Board,
    class10Year,
    class10Score,
    internships,
  } = req.body;

  // Track if critical academic fields changed so officer re-verifies
  let academicChanged = false;

  if (rollNumber !== undefined && String(rollNumber).trim().toUpperCase() !== student.rollNumber) {
    const normalizedRoll = String(rollNumber).trim().toUpperCase();
    const exists = await Student.findOne({ rollNumber: normalizedRoll, _id: { $ne: student._id } });
    if (exists) {
      throw new AppError('Another student is already registered with this roll number.', 409);
    }
    student.rollNumber = normalizedRoll;
    academicChanged = true;
  }

  if (branch !== undefined && String(branch).toUpperCase() !== student.branch) {
    student.branch = String(branch).toUpperCase();
    academicChanged = true;
  }
  if (cgpa !== undefined && Number(cgpa) !== Number(student.cgpa)) {
    student.cgpa = Number(cgpa);
    academicChanged = true;
  }
  if (passingYear !== undefined && Number(passingYear) !== Number(student.passingYear)) {
    student.passingYear = Number(passingYear);
    academicChanged = true;
  }
  if (activeBacklogs !== undefined && Number(activeBacklogs) !== Number(student.activeBacklogs)) {
    student.activeBacklogs = Number(activeBacklogs);
    academicChanged = true;
  }

  if (skills !== undefined) {
    student.skills = Array.isArray(skills)
      ? skills
      : String(skills).split(',').map((s) => s.trim()).filter(Boolean);
  }
  if (specialization !== undefined) student.specialization = String(specialization).trim().slice(0, 100);
  if (softSkills !== undefined) {
    student.softSkills = Array.isArray(softSkills)
      ? softSkills
      : String(softSkills).split(',').map((s) => s.trim()).filter(Boolean);
  }
  if (certifications !== undefined) {
    student.certifications = Array.isArray(certifications)
      ? certifications
      : String(certifications).split(/[\r\n,]+/).map((s) => s.trim()).filter(Boolean);
  }
  if (projects !== undefined && Array.isArray(projects)) {
    student.projects = projects
      .slice(0, 15)
      .map((item) => ({
        title: String(item?.title || '').trim().slice(0, 120),
        techStack: String(item?.techStack || '').trim().slice(0, 200),
        description: String(item?.description || '').trim().slice(0, 600),
        link: String(item?.link || '').trim().slice(0, 200),
      }))
      .filter((item) => item.title || item.techStack || item.description || item.link);
  }
  if (phone !== undefined) student.phone = String(phone).trim();
  if (bio !== undefined) student.bio = String(bio).trim();
  if (linkedinUrl !== undefined) student.linkedinUrl = String(linkedinUrl).trim();
  if (githubUrl !== undefined) student.githubUrl = String(githubUrl).trim();
  if (collegeName !== undefined) student.collegeName = String(collegeName).trim();
  if (class12School !== undefined) student.class12School = String(class12School).trim();
  if (class12Board !== undefined) student.class12Board = String(class12Board).trim();
  if (class12Year !== undefined) student.class12Year = String(class12Year).trim();
  if (class12Score !== undefined) student.class12Score = String(class12Score).trim();
  if (class10School !== undefined) student.class10School = String(class10School).trim();
  if (class10Board !== undefined) student.class10Board = String(class10Board).trim();
  if (class10Year !== undefined) student.class10Year = String(class10Year).trim();
  if (class10Score !== undefined) student.class10Score = String(class10Score).trim();
  if (internships !== undefined && Array.isArray(internships)) {
    student.internships = internships
      .slice(0, 10)
      .map((item) => ({
        role: String(item?.role || '').trim().slice(0, 100),
        company: String(item?.company || '').trim().slice(0, 120),
        duration: String(item?.duration || '').trim().slice(0, 60),
        description: String(item?.description || '').trim().slice(0, 600),
      }))
      .filter((item) => item.role || item.company || item.duration || item.description);
  }

  if (academicChanged && (student.isVerified || student.verificationStatus === 'rejected')) {
    student.isVerified = false;
    student.verificationStatus = 'pending';
    student.verifiedAt = null;
    student.verifiedBy = null;
    student.verificationNotes = 'Academic details updated by student; awaiting re-verification.';
  }

  await student.save();

  if (name !== undefined && String(name).trim().length >= 2) {
    req.user.name = String(name).trim();
    await req.user.save();
  }

  const populated = await Student.findById(student._id).populate('user', 'name email role isActive');

  await logActivity({
    actor: req.user,
    actionType: 'STUDENT_PROFILE_UPDATED',
    entityType: 'Student',
    entityId: student._id,
    description: `Student updated profile: ${req.user.name} (${student.rollNumber})${academicChanged ? ' — re-verification required' : ''}`,
  });

  return sendSuccess(
    res,
    200,
    academicChanged
      ? 'Profile updated. Because academic fields changed, your profile awaits officer re-verification.'
      : 'Student profile updated successfully.',
    populated.toJSON()
  );
});

/**
 * GET /api/students
 * Admin & Placement Officer: list, search, filter, sort, paginate students.
 */
const listStudents = asyncHandler(async (req, res) => {
  const { page, limit, skip } = buildPagination(req.query, 15, 100);
  const sort = buildSort(
    req.query.sort,
    {
      rollNumber: 'rollNumber',
      cgpa: 'cgpa',
      passingYear: 'passingYear',
      branch: 'branch',
      createdAt: 'createdAt',
      activeBacklogs: 'activeBacklogs',
    },
    { createdAt: -1 }
  );

  const filter = {};
  if (req.query.branch && BRANCHES.includes(String(req.query.branch).toUpperCase())) {
    filter.branch = String(req.query.branch).toUpperCase();
  }
  if (req.query.passingYear) {
    const year = Number.parseInt(req.query.passingYear, 10);
    if (!Number.isNaN(year)) filter.passingYear = year;
  }
  if (req.query.minCgpa !== undefined && req.query.minCgpa !== '') {
    const min = Number.parseFloat(req.query.minCgpa);
    if (!Number.isNaN(min)) filter.cgpa = { $gte: min };
  }
  if (req.query.verificationStatus) {
    const vs = String(req.query.verificationStatus).toLowerCase().trim();
    if (vs === 'verified') {
      filter.isVerified = true;
    } else if (vs === 'rejected') {
      filter.isVerified = false;
      filter.verificationStatus = 'rejected';
    } else if (vs === 'pending') {
      filter.isVerified = false;
      filter.verificationStatus = { $ne: 'rejected' };
    } else if (vs === 'unverified') {
      filter.isVerified = false;
    }
  } else if (req.query.isVerified === 'true' || req.query.isVerified === 'false') {
    filter.isVerified = req.query.isVerified === 'true';
  }
  if (req.query.search && req.query.search.trim()) {
    const rx = new RegExp(escapeRegex(req.query.search.trim()), 'i');
    const matchingUsers = await User.find({
      role: ROLES.STUDENT,
      $or: [{ name: rx }, { email: rx }],
    }).select('_id');
    const userIds = matchingUsers.map((u) => u._id);

    filter.$or = [
      { rollNumber: rx },
      { branch: rx },
      { skills: rx },
      { user: { $in: userIds } },
    ];
  }

  const [students, total] = await Promise.all([
    Student.find(filter)
      .populate('user', 'name email isActive lastLoginAt')
      .populate('verifiedBy', 'name email')
      .sort(sort)
      .skip(skip)
      .limit(limit),
    Student.countDocuments(filter),
  ]);

  return sendSuccess(
    res,
    200,
    'Students retrieved successfully.',
    students.map((s) => s.toJSON()),
    paginationMeta(total, page, limit)
  );
});

/**
 * GET /api/students/:id
 * Accessible by admin, officer, the student themselves, or a company receiving an application from them.
 */
const getStudentById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const student = await Student.findById(id)
    .populate('user', 'name email isActive lastLoginAt')
    .populate('verifiedBy', 'name email');

  if (!student) {
    throw new AppError('Student not found.', 404);
  }

  if (req.user.role === ROLES.STUDENT && String(student.user._id) !== String(req.user._id)) {
    throw new AppError('Access denied. You can only view your own profile.', 403);
  }

  if (req.user.role === ROLES.COMPANY) {
    const company = await Company.findOne({ user: req.user._id });
    if (!company) {
      throw new AppError('Company profile not found.', 404);
    }
    const applicationExists = await Application.exists({ student: student._id, company: company._id });
    if (!applicationExists) {
      throw new AppError('Access denied. You can only view profiles of students who applied to your jobs.', 403);
    }
  }

  return sendSuccess(res, 200, 'Student details retrieved.', student.toJSON());
});

/**
 * PATCH /api/students/:id/verify
 * Placement Officer / Admin verifies or rejects verification of a student profile.
 */
const verifyStudent = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { isVerified, verificationStatus, notes = '' } = req.body;

  const student = await Student.findById(id).populate('user', 'name email');
  if (!student) {
    throw new AppError('Student not found.', 404);
  }

  let nextStatus;
  if (verificationStatus && ['pending', 'verified', 'rejected'].includes(verificationStatus)) {
    nextStatus = verificationStatus;
  } else if (typeof isVerified === 'boolean') {
    nextStatus = isVerified ? 'verified' : 'pending';
  } else {
    throw new AppError('Provide either verificationStatus ("verified", "rejected", "pending") or isVerified boolean.', 400);
  }

  student.verificationStatus = nextStatus;
  student.isVerified = nextStatus === 'verified';
  student.verificationNotes = String(notes || '').trim();
  student.verifiedBy = req.user._id;
  student.verifiedAt = new Date();
  await student.save();

  await createNotification({
    userId: student.user?._id,
    title:
      nextStatus === 'verified'
        ? 'Academic Profile Verified'
        : nextStatus === 'rejected'
          ? 'Academic Profile Rejected'
          : 'Profile Verification Pending',
    message:
      nextStatus === 'verified'
        ? 'Your academic profile has been verified by the Placement Officer. You can now apply for eligible job openings.'
        : nextStatus === 'rejected'
          ? `Your academic profile verification was rejected.${student.verificationNotes ? ` Reason: ${student.verificationNotes}` : ' Please update your details and await re-review.'}`
          : `Your academic profile is currently pending verification.${student.verificationNotes ? ` Note: ${student.verificationNotes}` : ''}`,
    type: nextStatus === 'verified' ? 'success' : nextStatus === 'rejected' ? 'danger' : 'warning',
    entityType: 'Student',
    entityId: student._id,
  });

  await logActivity({
    actor: req.user,
    actionType: `STUDENT_${nextStatus.toUpperCase()}`,
    entityType: 'Student',
    entityId: student._id,
    description: `Student ${student.rollNumber} (${student.user?.name || 'Unknown'}) marked as ${nextStatus.toUpperCase()}`,
    metadata: { notes: student.verificationNotes },
  });

  return sendSuccess(
    res,
    200,
    `Student profile marked ${nextStatus} successfully.`,
    student.toJSON()
  );
});

/**
 * POST /api/students/me/resume
 * Uploads PDF resume via Multer, verifies %PDF- magic bytes, stores outside public/.
 */
const uploadMyResume = asyncHandler(async (req, res) => {
  if (!req.file) {
    throw new AppError('Please attach a PDF resume file under the "resume" field.', 400);
  }

  const uploadedPath = req.file.path;

  // Verify actual PDF file signature (magic bytes) to prevent spoofed extensions
  const validSignature = await isValidPdfSignature(uploadedPath);
  if (!validSignature) {
    await safeDeleteFile(uploadedPath, env.RESUME_UPLOAD_DIR);
    throw new AppError('Please upload a valid PDF resume under or equal to 2 MB.', 400);
  }

  const student = await Student.findOne({ user: req.user._id });
  if (!student) {
    await safeDeleteFile(uploadedPath, env.RESUME_UPLOAD_DIR);
    throw new AppError('Student profile not found.', 404);
  }

  // Delete previous resume file to avoid orphaned files
  const previousStored = student.resume && student.resume.storedFilename;

  // Store base64 buffer in MongoDB as persistent fallback for serverless hosts (max 2 MB PDF)
  const pdfBuffer = await fs.promises.readFile(uploadedPath);
  student.resume = {
    storedFilename: req.file.filename,
    originalFilename: sanitizeOriginalFilename(req.file.originalname),
    mimeType: 'application/pdf',
    sizeBytes: req.file.size,
    uploadedAt: new Date(),
    contentBase64: pdfBuffer.toString('base64'),
  };

  await student.save();

  if (previousStored && previousStored !== req.file.filename) {
    // Preserve previous PDF on disk if any submitted application references it as a resumeSnapshot
    const referencedByApp = await Application.exists({ 'resumeSnapshot.storedFilename': previousStored });
    if (!referencedByApp) {
      const oldPath = path.join(env.RESUME_UPLOAD_DIR, path.basename(previousStored));
      await safeDeleteFile(oldPath, env.RESUME_UPLOAD_DIR);
    }
  }

  await logActivity({
    actor: req.user,
    actionType: 'RESUME_UPLOADED',
    entityType: 'Student',
    entityId: student._id,
    description: `Student ${student.rollNumber} uploaded resume (${student.resume.originalFilename}, ${(req.file.size / 1024).toFixed(1)} KB)`,
  });

  return sendSuccess(res, 200, 'Resume uploaded successfully.', {
    resume: student.toJSON().resume,
    profileCompletion: student.profileCompletion,
  });
});

/**
 * Helper to stream a PDF resume securely from outside public/ using fs.createReadStream.
 */
function streamResumeFile(res, storedFilename, downloadName, fallbackBase64 = null) {
  if (!storedFilename && !fallbackBase64) {
    throw new AppError('No resume file has been uploaded for this student.', 404);
  }

  const safeDownloadName = sanitizeOriginalFilename(downloadName || 'resume.pdf');

  if (storedFilename) {
    const safeBasename = path.basename(storedFilename);
    const fullPath = path.resolve(env.RESUME_UPLOAD_DIR, safeBasename);

    if (!fullPath.startsWith(path.resolve(env.RESUME_UPLOAD_DIR) + path.sep)) {
      throw new AppError('Invalid file path.', 400);
    }

    if (fs.existsSync(fullPath)) {
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${safeDownloadName}"`);
      res.setHeader('X-Content-Type-Options', 'nosniff');

      const stream = fs.createReadStream(fullPath);
      stream.on('error', () => {
        if (!res.headersSent) {
          res.status(500).json({ success: false, message: 'Error reading resume file.' });
        } else {
          res.destroy();
        }
      });
      stream.pipe(res);
      return;
    }
  }

  if (fallbackBase64) {
    const buf = Buffer.from(fallbackBase64, 'base64');
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${safeDownloadName}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(buf);
    return;
  }

  throw new AppError('Resume file not found on server storage.', 404);
}

/**
 * GET /api/students/:id/resume
 * Strictly authorized PDF stream download.
 */
const downloadStudentResume = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const student = await Student.findById(id).select('+resume.contentBase64');
  if (!student) {
    throw new AppError('Student not found.', 404);
  }

  if (req.user.role === ROLES.STUDENT) {
    if (String(student.user) !== String(req.user._id)) {
      throw new AppError('Access denied. You can only download your own resume.', 403);
    }
  } else if (req.user.role === ROLES.COMPANY) {
    const company = await Company.findOne({ user: req.user._id });
    if (!company) {
      throw new AppError('Company profile not found.', 404);
    }
    const appliedToCompany = await Application.exists({ student: student._id, company: company._id });
    if (!appliedToCompany) {
      throw new AppError(
        'Access denied. You can only download resumes of students who have applied to your company jobs.',
        403
      );
    }
  }
  // Admin and Officer are permitted

  const stored = student.resume && student.resume.storedFilename;
  const downloadName = (student.resume && student.resume.originalFilename) || `${student.rollNumber}_resume.pdf`;
  streamResumeFile(res, stored, downloadName, student.resume && student.resume.contentBase64);
});

/**
 * GET /api/students/me/resume
 */
const downloadMyResume = asyncHandler(async (req, res) => {
  const student = await Student.findOne({ user: req.user._id }).select('+resume.contentBase64');
  if (!student) {
    throw new AppError('Student profile not found.', 404);
  }
  const stored = student.resume && student.resume.storedFilename;
  const downloadName = (student.resume && student.resume.originalFilename) || `${student.rollNumber}_resume.pdf`;
  streamResumeFile(res, stored, downloadName, student.resume && student.resume.contentBase64);
});

module.exports = {
  getMyProfile,
  updateMyProfile,
  listStudents,
  getStudentById,
  verifyStudent,
  uploadMyResume,
  downloadStudentResume,
  downloadMyResume,
  streamResumeFile,
};
