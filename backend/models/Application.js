const mongoose = require('mongoose');
const { APPLICATION_STATUSES } = require('../utils/constants');

const statusHistorySchema = new mongoose.Schema(
  {
    status: {
      type: String,
      enum: APPLICATION_STATUSES,
      required: true,
    },
    changedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    changedByRole: {
      type: String,
      default: 'student',
    },
    note: {
      type: String,
      trim: true,
      default: '',
      maxlength: [400, 'Status note cannot exceed 400 characters'],
    },
    changedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const applicationSchema = new mongoose.Schema(
  {
    job: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Job',
      required: true,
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
    status: {
      type: String,
      enum: APPLICATION_STATUSES,
      default: 'applied',
      index: true,
    },
    appliedAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    coverNote: {
      type: String,
      trim: true,
      default: '',
      maxlength: [600, 'Cover note cannot exceed 600 characters'],
    },
    statusHistory: {
      type: [statusHistorySchema],
      default: [],
    },
    resumeSnapshot: {
      originalFilename: { type: String, default: null },
      storedFilename: { type: String, default: null },
      uploadedAt: { type: Date, default: null },
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        if (ret.resumeSnapshot && ret.resumeSnapshot.storedFilename) {
          ret.hasResume = true;
          ret.resumeSnapshot = {
            originalFilename: ret.resumeSnapshot.originalFilename,
            uploadedAt: ret.resumeSnapshot.uploadedAt,
          };
        } else {
          ret.hasResume = false;
          ret.resumeSnapshot = null;
        }
        delete ret.__v;
        return ret;
      },
    },
  }
);

// Prevent duplicate applications for the same student and job at the database level
applicationSchema.index({ student: 1, job: 1 }, { unique: true });

module.exports = mongoose.model('Application', applicationSchema);
