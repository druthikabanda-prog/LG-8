const mongoose = require('mongoose');
const { APPLICATION_STATUSES, DRIVE_MODES, INTERVIEW_RESULTS } = require('../utils/constants');

const interviewSchema = new mongoose.Schema(
  {
    isScheduled: { type: Boolean, default: false },
    round: { type: String, trim: true, default: 'Technical Interview', maxlength: [100, 'Round name too long'] },
    scheduledAt: { type: Date, default: null },
    mode: { type: String, enum: DRIVE_MODES, default: 'virtual' },
    locationOrLink: { type: String, trim: true, default: '', maxlength: [300, 'Location or meeting link too long'] },
    interviewer: { type: String, trim: true, default: '', maxlength: [120, 'Interviewer name too long'] },
    notes: { type: String, trim: true, default: '', maxlength: [500, 'Interview notes too long'] },
    result: { type: String, enum: INTERVIEW_RESULTS, default: 'pending' },
    feedback: { type: String, trim: true, default: '', maxlength: [500, 'Feedback too long'] },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    updatedAt: { type: Date, default: null },
  },
  { _id: false }
);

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
    interview: {
      type: interviewSchema,
      default: () => ({}),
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
