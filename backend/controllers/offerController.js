const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const Offer = require('../models/Offer');
const Application = require('../models/Application');
const Company = require('../models/Company');
const Student = require('../models/Student');
const env = require('../config/env');
const { AppError, sendSuccess, asyncHandler } = require('../utils/apiResponse');
const { ROLES, OFFER_STATUSES } = require('../utils/constants');
const { buildPagination, paginationMeta } = require('../utils/pagination');
const { isValidPdfSignature, safeDeleteFile, sanitizeOriginalFilename } = require('../utils/fileValidator');
const { logActivity } = require('../services/activityLogger');
const { createNotification } = require('../services/notificationService');

async function expireOverdueOffers(extraFilter = {}) {
  const now = new Date();
  await Offer.updateMany(
    {
      ...extraFilter,
      status: 'sent',
      acceptanceDeadline: { $lt: now },
    },
    { $set: { status: 'expired' } }
  );
}

function streamOfferLetter(res, storedFilename, downloadName, fallbackBase64 = null) {
  if (!storedFilename && !fallbackBase64) {
    throw new AppError('No offer letter PDF has been uploaded for this offer.', 404);
  }
  const safeDownloadName = sanitizeOriginalFilename(downloadName || 'offer_letter.pdf');

  if (storedFilename) {
    const safeBasename = path.basename(storedFilename);
    const fullPath = path.resolve(env.OFFER_UPLOAD_DIR, safeBasename);

    if (!fullPath.startsWith(path.resolve(env.OFFER_UPLOAD_DIR) + path.sep)) {
      throw new AppError('Invalid file path.', 400);
    }
    if (fs.existsSync(fullPath)) {
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${safeDownloadName}"`);
      res.setHeader('X-Content-Type-Options', 'nosniff');

      const stream = fs.createReadStream(fullPath);
      stream.on('error', () => {
        if (!res.headersSent) {
          res.status(500).json({ success: false, message: 'Error reading offer letter file.' });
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

  throw new AppError('Offer letter PDF not found on server storage.', 404);
}

/**
 * POST /api/offers
 * Verified owning company (or Admin/Officer) issues a placement offer for a SELECTED application.
 */
const createOffer = asyncHandler(async (req, res) => {
  const uploadedPath = req.file ? req.file.path : null;
  const cleanupUpload = async () => {
    if (uploadedPath) await safeDeleteFile(uploadedPath, env.OFFER_UPLOAD_DIR);
  };

  try {
    const {
      applicationId,
      studentName,
      designation,
      packageLpa,
      location,
      jobType = 'full-time',
      joiningDate,
      acceptanceDeadline,
      instructions = '',
      isTestOffer = false,
    } = req.body;

    if (!mongoose.isValidObjectId(applicationId)) {
      await cleanupUpload();
      throw new AppError('Valid applicationId is required.', 400);
    }

    const application = await Application.findById(applicationId)
      .populate({ path: 'student', populate: { path: 'user', select: 'name email' } })
      .populate('company', 'companyName user isApproved approvalStatus')
      .populate('job', 'title location jobType packageLpa');

    if (!application) {
      await cleanupUpload();
      throw new AppError('Application not found.', 404);
    }

    const isPrivileged = req.user.role === ROLES.ADMIN || req.user.role === ROLES.OFFICER;
    const isCompanyOwner =
      req.user.role === ROLES.COMPANY && String(application.company?.user) === String(req.user._id);

    if (!isPrivileged && !isCompanyOwner) {
      await cleanupUpload();
      throw new AppError('Access denied. You can only issue offers for your own applicants.', 403);
    }

    if (!env.DEMO_MODE && req.user.role === ROLES.COMPANY && (!application.company?.isApproved || application.company?.approvalStatus !== 'approved')) {
      await cleanupUpload();
      throw new AppError('Only verified companies are allowed to issue placement offers.', 403);
    }

    if (application.status !== 'selected') {
      await cleanupUpload();
      throw new AppError(
        `Offers can only be issued to applicants marked "selected" (current status: "${application.status}").`,
        400
      );
    }

    const existingOffer = await Offer.findOne({ application: application._id });
    if (existingOffer) {
      await cleanupUpload();
      throw new AppError('A placement offer has already been issued for this application.', 409);
    }

    const joinDt = new Date(joiningDate);
    const deadlineDt = new Date(acceptanceDeadline);
    if (Number.isNaN(joinDt.getTime())) {
      await cleanupUpload();
      throw new AppError('Please provide a valid joining date.', 400);
    }
    if (Number.isNaN(deadlineDt.getTime())) {
      await cleanupUpload();
      throw new AppError('Please provide a valid offer acceptance deadline.', 400);
    }
    if (deadlineDt.getTime() < Date.now() - 60 * 1000) {
      await cleanupUpload();
      throw new AppError('Offer acceptance deadline must be in the future.', 400);
    }

    let offerLetter = {};
    if (req.file) {
      const validPdf = await isValidPdfSignature(req.file.path);
      if (!validPdf) {
        await cleanupUpload();
        throw new AppError('Offer letter must be a valid PDF file under or equal to 2 MB.', 400);
      }
      const pdfBuffer = await fs.promises.readFile(req.file.path);
      offerLetter = {
        storedFilename: req.file.filename,
        originalFilename: sanitizeOriginalFilename(req.file.originalname),
        mimeType: 'application/pdf',
        sizeBytes: req.file.size,
        uploadedAt: new Date(),
        contentBase64: pdfBuffer.toString('base64'),
      };
    }

    const resolvedStudentName =
      String(studentName || '').trim() || application.student?.user?.name || 'Student';

    const offer = await Offer.create({
      application: application._id,
      student: application.student._id,
      company: application.company._id,
      job: application.job._id,
      issuedBy: req.user._id,
      studentName: resolvedStudentName,
      designation: String(designation).trim(),
      packageLpa: Number(packageLpa),
      location: String(location).trim(),
      jobType,
      joiningDate: joinDt,
      acceptanceDeadline: deadlineDt,
      instructions: String(instructions || '').trim(),
      offerLetter,
      status: 'sent',
      isTestOffer: String(isTestOffer) === 'true' || isTestOffer === true,
      issuedAt: new Date(),
    });

    const populated = await Offer.findById(offer._id)
      .populate({ path: 'student', populate: { path: 'user', select: 'name email' } })
      .populate('company', 'companyName industry location')
      .populate('job', 'title jobType packageLpa location');

    await createNotification({
      userId: application.student?.user?._id,
      title: `Placement Offer Received: ${application.company?.companyName || 'Company'}`,
      message: `${offer.isTestOffer ? '[TEST OFFER] ' : ''}You received an offer for "${offer.designation}" at ${Number(offer.packageLpa).toFixed(1)} LPA (${offer.location}). Respond before ${deadlineDt.toLocaleDateString('en-IN')}.`,
      type: 'success',
      entityType: 'Offer',
      entityId: offer._id,
    });

    await logActivity({
      actor: req.user,
      actionType: 'OFFER_ISSUED',
      entityType: 'Offer',
      entityId: offer._id,
      description: `${offer.isTestOffer ? '[TEST] ' : ''}Issued offer to ${application.student?.rollNumber || resolvedStudentName} for "${offer.designation}" (${Number(offer.packageLpa).toFixed(1)} LPA) at ${application.company?.companyName || 'Company'}`,
    });

    return sendSuccess(res, 201, 'Placement offer issued successfully.', populated.toJSON());
  } catch (err) {
    if (err && err.code === 11000) {
      await cleanupUpload();
      throw new AppError('A placement offer has already been issued for this application.', 409);
    }
    throw err;
  }
});

/**
 * GET /api/offers/my
 * Student lists all placement offers addressed to them.
 */
const getMyOffers = asyncHandler(async (req, res) => {
  const student = await Student.findOne({ user: req.user._id });
  if (!student) {
    throw new AppError('Student profile not found.', 404);
  }

  await expireOverdueOffers({ student: student._id });

  const { page, limit, skip } = buildPagination(req.query, 20, 100);
  const filter = { student: student._id };
  if (req.query.status && OFFER_STATUSES.includes(req.query.status)) {
    filter.status = req.query.status;
  }

  const [offers, total] = await Promise.all([
    Offer.find(filter)
      .populate('company', 'companyName industry location website')
      .populate('job', 'title jobType location packageLpa')
      .populate('application', 'status appliedAt interview')
      .sort({ issuedAt: -1 })
      .skip(skip)
      .limit(limit),
    Offer.countDocuments(filter),
  ]);

  return sendSuccess(
    res,
    200,
    'Your placement offers retrieved.',
    offers.map((o) => o.toJSON()),
    paginationMeta(total, page, limit)
  );
});

/**
 * GET /api/offers
 * Admin/Officer see all offers; Company sees ONLY its own issued offers.
 */
const listOffers = asyncHandler(async (req, res) => {
  const { page, limit, skip } = buildPagination(req.query, 20, 100);
  const filter = {};

  if (req.user.role === ROLES.COMPANY) {
    const company = await Company.findOne({ user: req.user._id });
    if (!company) {
      throw new AppError('Company profile not found.', 404);
    }
    filter.company = company._id;
  } else if (req.query.company) {
    if (!mongoose.isValidObjectId(req.query.company)) {
      throw new AppError('Invalid company filter ID.', 400);
    }
    filter.company = req.query.company;
  }

  await expireOverdueOffers(filter.company ? { company: filter.company } : {});

  if (req.query.status && OFFER_STATUSES.includes(req.query.status)) {
    filter.status = req.query.status;
  }

  const [offers, total, countsAgg] = await Promise.all([
    Offer.find(filter)
      .populate({ path: 'student', populate: { path: 'user', select: 'name email' } })
      .populate('company', 'companyName industry location approvalStatus')
      .populate('job', 'title jobType packageLpa')
      .sort({ issuedAt: -1 })
      .skip(skip)
      .limit(limit),
    Offer.countDocuments(filter),
    Offer.aggregate([
      ...(filter.company ? [{ $match: { company: filter.company } }] : []),
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
  ]);

  const statusCounts = { sent: 0, accepted: 0, declined: 0, expired: 0, withdrawn: 0 };
  for (const row of countsAgg) {
    if (Object.prototype.hasOwnProperty.call(statusCounts, row._id)) {
      statusCounts[row._id] = row.count;
    }
  }

  return sendSuccess(
    res,
    200,
    'Placement offers retrieved.',
    offers.map((o) => o.toJSON()),
    { ...paginationMeta(total, page, limit), statusCounts }
  );
});

/**
 * GET /api/offers/:id
 */
const getOfferById = asyncHandler(async (req, res) => {
  await expireOverdueOffers({ _id: req.params.id });

  const offer = await Offer.findById(req.params.id)
    .populate({ path: 'student', populate: { path: 'user', select: 'name email' } })
    .populate('company', 'companyName industry location website user')
    .populate('job', 'title jobType packageLpa location')
    .populate('application', 'status appliedAt interview');

  if (!offer) {
    throw new AppError('Placement offer not found.', 404);
  }

  const isPrivileged = req.user.role === ROLES.ADMIN || req.user.role === ROLES.OFFICER;
  const isStudentOwner = req.user.role === ROLES.STUDENT && String(offer.student?.user?._id) === String(req.user._id);
  const isCompanyOwner = req.user.role === ROLES.COMPANY && String(offer.company?.user) === String(req.user._id);

  if (!isPrivileged && !isStudentOwner && !isCompanyOwner) {
    throw new AppError('Access denied.', 403);
  }

  const payload = offer.toJSON();
  if (payload.company && payload.company.user) delete payload.company.user;
  return sendSuccess(res, 200, 'Offer details retrieved.', payload);
});

/**
 * GET /api/offers/:id/letter
 * Authorized offer letter PDF download stream.
 */
const downloadOfferLetter = asyncHandler(async (req, res) => {
  const offer = await Offer.findById(req.params.id)
    .select('+offerLetter.contentBase64')
    .populate('student', 'user rollNumber')
    .populate('company', 'user companyName');

  if (!offer) {
    throw new AppError('Placement offer not found.', 404);
  }

  const isPrivileged = req.user.role === ROLES.ADMIN || req.user.role === ROLES.OFFICER;
  const isStudentOwner = req.user.role === ROLES.STUDENT && String(offer.student?.user) === String(req.user._id);
  const isCompanyOwner = req.user.role === ROLES.COMPANY && String(offer.company?.user) === String(req.user._id);

  if (!isPrivileged && !isStudentOwner && !isCompanyOwner) {
    throw new AppError('Access denied. You are not authorized to download this offer letter.', 403);
  }

  const stored = offer.offerLetter && offer.offerLetter.storedFilename;
  const original =
    (offer.offerLetter && offer.offerLetter.originalFilename) ||
    `${offer.student?.rollNumber || 'student'}_offer_letter.pdf`;
  streamOfferLetter(res, stored, original, offer.offerLetter && offer.offerLetter.contentBase64);
});

/**
 * PATCH /api/offers/:id/respond
 * Student accepts or declines a sent, non-expired placement offer.
 */
const respondToOffer = asyncHandler(async (req, res) => {
  const { decision, note = '' } = req.body;
  const student = await Student.findOne({ user: req.user._id });
  if (!student) {
    throw new AppError('Student profile not found.', 404);
  }

  const offer = await Offer.findById(req.params.id)
    .populate('company', 'companyName user')
    .populate('job', 'title');

  if (!offer) {
    throw new AppError('Placement offer not found.', 404);
  }
  if (String(offer.student) !== String(student._id)) {
    throw new AppError('Access denied. You can only respond to your own offers.', 403);
  }

  if (offer.status === 'sent' && offer.acceptanceDeadline < new Date()) {
    offer.status = 'expired';
    await offer.save();
  }

  if (offer.status !== 'sent') {
    throw new AppError(`This offer cannot be responded to because its status is "${offer.status}".`, 400);
  }

  const nextStatus = decision === 'accept' ? 'accepted' : 'declined';
  offer.status = nextStatus;
  offer.studentResponseNote = String(note || '').trim();
  offer.respondedAt = new Date();
  await offer.save();

  await createNotification({
    userId: offer.company?.user,
    title: `Offer ${nextStatus.toUpperCase()}: ${offer.studentName}`,
    message: `${offer.studentName} (${student.rollNumber}) has ${nextStatus} the offer for "${offer.designation}".`,
    type: nextStatus === 'accepted' ? 'success' : 'warning',
    entityType: 'Offer',
    entityId: offer._id,
  });

  await logActivity({
    actor: req.user,
    actionType: `OFFER_${nextStatus.toUpperCase()}`,
    entityType: 'Offer',
    entityId: offer._id,
    description: `${student.rollNumber} ${nextStatus} offer for "${offer.designation}" at ${offer.company?.companyName || 'Company'}`,
  });

  return sendSuccess(res, 200, `Offer ${nextStatus} successfully.`, offer.toJSON());
});

/**
 * PATCH /api/offers/:id/withdraw
 * Owning Company (or Admin/Officer) withdraws a sent offer.
 */
const withdrawOffer = asyncHandler(async (req, res) => {
  const { reason = '' } = req.body;
  const offer = await Offer.findById(req.params.id)
    .populate('company', 'companyName user')
    .populate({ path: 'student', populate: { path: 'user', select: 'name email' } });

  if (!offer) {
    throw new AppError('Placement offer not found.', 404);
  }

  const isPrivileged = req.user.role === ROLES.ADMIN || req.user.role === ROLES.OFFICER;
  const isCompanyOwner = req.user.role === ROLES.COMPANY && String(offer.company?.user) === String(req.user._id);

  if (!isPrivileged && !isCompanyOwner) {
    throw new AppError('Access denied. You can only withdraw your own company offers.', 403);
  }
  if (!['sent', 'expired'].includes(offer.status)) {
    throw new AppError(`Cannot withdraw an offer with status "${offer.status}".`, 400);
  }

  offer.status = 'withdrawn';
  offer.withdrawnReason = String(reason || '').trim();
  offer.withdrawnAt = new Date();
  await offer.save();

  await createNotification({
    userId: offer.student?.user?._id,
    title: `Offer Withdrawn: ${offer.company?.companyName || 'Company'}`,
    message: `The offer for "${offer.designation}" has been withdrawn.${offer.withdrawnReason ? ` Reason: ${offer.withdrawnReason}` : ''}`,
    type: 'warning',
    entityType: 'Offer',
    entityId: offer._id,
  });

  await logActivity({
    actor: req.user,
    actionType: 'OFFER_WITHDRAWN',
    entityType: 'Offer',
    entityId: offer._id,
    description: `Offer for "${offer.designation}" (${offer.studentName}) withdrawn by ${req.user.role}`,
    metadata: { reason: offer.withdrawnReason },
  });

  return sendSuccess(res, 200, 'Placement offer withdrawn.', offer.toJSON());
});

module.exports = {
  createOffer,
  getMyOffers,
  listOffers,
  getOfferById,
  downloadOfferLetter,
  respondToOffer,
  withdrawOffer,
};
