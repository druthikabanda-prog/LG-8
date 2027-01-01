const mongoose = require('mongoose');
const { JOB_TYPES, OFFER_STATUSES } = require('../utils/constants');

const offerLetterSchema = new mongoose.Schema(
  {
    storedFilename: { type: String, default: null },
    originalFilename: { type: String, default: null },
    mimeType: { type: String, default: null },
    sizeBytes: { type: Number, default: 0 },
    uploadedAt: { type: Date, default: null },
    // Persistent fallback for serverless deployments where /tmp is ephemeral (max 2 MB PDF)
    contentBase64: { type: String, default: null, select: false },
  },
  { _id: false }
);

const offerSchema = new mongoose.Schema(
  {
    application: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Application',
      required: true,
      unique: true, // Prevents duplicate placement offers for the same application
      index: true,
    },
    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Student',
      required: true,
      index: true,
    },
    company: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
      index: true,
    },
    job: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Job',
      required: true,
      index: true,
    },
    issuedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    studentName: {
      type: String,
      required: [true, 'Student name is required'],
      trim: true,
      maxlength: [120, 'Student name too long'],
    },
    designation: {
      type: String,
      required: [true, 'Job designation is required'],
      trim: true,
      minlength: [2, 'Job designation must be at least 2 characters'],
      maxlength: [120, 'Job designation cannot exceed 120 characters'],
    },
    packageLpa: {
      type: Number,
      required: [true, 'Annual salary package (LPA) is required'],
      min: [0, 'Salary package cannot be negative'],
      max: [500, 'Salary package value seems invalid'],
    },
    location: {
      type: String,
      required: [true, 'Job location is required'],
      trim: true,
      maxlength: [120, 'Location cannot exceed 120 characters'],
    },
    jobType: {
      type: String,
      enum: JOB_TYPES,
      default: 'full-time',
    },
    joiningDate: {
      type: Date,
      required: [true, 'Joining date is required'],
    },
    acceptanceDeadline: {
      type: Date,
      required: [true, 'Offer acceptance deadline is required'],
      index: true,
    },
    instructions: {
      type: String,
      trim: true,
      default: '',
      maxlength: [1200, 'Instructions cannot exceed 1200 characters'],
    },
    offerLetter: {
      type: offerLetterSchema,
      default: () => ({}),
    },
    status: {
      type: String,
      enum: OFFER_STATUSES,
      default: 'sent',
      index: true,
    },
    isTestOffer: {
      type: Boolean,
      default: false,
      index: true,
    },
    issuedAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    studentResponseNote: {
      type: String,
      trim: true,
      default: '',
      maxlength: [500, 'Response note cannot exceed 500 characters'],
    },
    respondedAt: {
      type: Date,
      default: null,
    },
    withdrawnReason: {
      type: String,
      trim: true,
      default: '',
      maxlength: [500, 'Withdrawal reason cannot exceed 500 characters'],
    },
    withdrawnAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        if (ret.offerLetter && ret.offerLetter.storedFilename) {
          ret.hasOfferLetter = true;
          ret.offerLetter = {
            originalFilename: ret.offerLetter.originalFilename,
            mimeType: ret.offerLetter.mimeType,
            sizeBytes: ret.offerLetter.sizeBytes,
            uploadedAt: ret.offerLetter.uploadedAt,
          };
        } else {
          ret.hasOfferLetter = false;
          ret.offerLetter = null;
        }
        delete ret.__v;
        return ret;
      },
    },
  }
);

offerSchema.index({ company: 1, status: 1, issuedAt: -1 });
offerSchema.index({ student: 1, status: 1, issuedAt: -1 });

module.exports = mongoose.model('Offer', offerSchema);
