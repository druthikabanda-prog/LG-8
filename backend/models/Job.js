const mongoose = require('mongoose');
const { BRANCHES, JOB_STATUSES, WORK_MODES, JOB_TYPES } = require('../utils/constants');

const eligibilitySchema = new mongoose.Schema(
  {
    minCgpa: {
      type: Number,
      default: 0,
      min: [0, 'Minimum CGPA cannot be negative'],
      max: [10, 'Minimum CGPA cannot exceed 10'],
    },
    maxActiveBacklogs: {
      type: Number,
      default: 0,
      min: [0, 'Max active backlogs cannot be negative'],
      max: [20, 'Max active backlogs cannot exceed 20'],
    },
    eligibleBranches: {
      type: [String],
      required: [true, 'At least one eligible branch is required'],
      validate: {
        validator(arr) {
          return Array.isArray(arr) && arr.length > 0 && arr.every((b) => BRANCHES.includes(b));
        },
        message: 'Eligible branches must contain valid branch codes',
      },
    },
    passingYears: {
      type: [Number],
      default: [],
      validate: {
        validator(arr) {
          return !Array.isArray(arr) || arr.every((y) => Number.isInteger(y) && y >= 2000 && y <= 2050);
        },
        message: 'Passing years must be valid 4-digit years',
      },
    },
    requireVerifiedProfile: {
      type: Boolean,
      default: false,
    },
    requireSkillsMatch: {
      type: Boolean,
      default: false,
    },
  },
  { _id: false }
);

const jobSchema = new mongoose.Schema(
  {
    company: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
      index: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    title: {
      type: String,
      required: [true, 'Job title is required'],
      trim: true,
      minlength: [3, 'Job title must be at least 3 characters'],
      maxlength: [120, 'Job title cannot exceed 120 characters'],
      index: true,
    },
    description: {
      type: String,
      required: [true, 'Job description is required'],
      trim: true,
      minlength: [10, 'Job description must be at least 10 characters'],
      maxlength: [3000, 'Job description cannot exceed 3000 characters'],
    },
    location: {
      type: String,
      required: [true, 'Job location is required'],
      trim: true,
      maxlength: [120, 'Location cannot exceed 120 characters'],
      index: true,
    },
    workMode: {
      type: String,
      enum: WORK_MODES,
      default: 'on-site',
    },
    jobType: {
      type: String,
      enum: JOB_TYPES,
      default: 'full-time',
    },
    packageLpa: {
      type: Number,
      required: [true, 'Package (LPA) is required'],
      min: [0, 'Package cannot be negative'],
      max: [500, 'Package value seems invalid'],
      index: true,
    },
    openings: {
      type: Number,
      default: 1,
      min: [1, 'At least 1 opening is required'],
      max: [5000, 'Openings value seems invalid'],
    },
    skillsRequired: {
      type: [String],
      default: [],
      set: (arr) =>
        Array.isArray(arr)
          ? Array.from(new Set(arr.map((s) => String(s || '').trim()).filter(Boolean).slice(0, 20)))
          : [],
    },
    softSkillsRequired: {
      type: [String],
      default: [],
      set: (arr) =>
        Array.isArray(arr)
          ? Array.from(new Set(arr.map((s) => String(s || '').trim()).filter(Boolean).slice(0, 20)))
          : [],
    },
    requiredQualifications: {
      type: String,
      trim: true,
      default: '',
      maxlength: [400, 'Qualifications text too long'],
    },
    selectionRounds: {
      type: String,
      trim: true,
      default: '',
      maxlength: [400, 'Selection rounds text too long'],
    },
    deadline: {
      type: Date,
      required: [true, 'Application deadline is required'],
      index: true,
    },
    eligibility: {
      type: eligibilitySchema,
      required: true,
    },
    status: {
      type: String,
      enum: JOB_STATUSES,
      default: 'pending',
      index: true,
    },
    isApproved: {
      type: Boolean,
      default: false,
      index: true,
    },
    approvalNotes: {
      type: String,
      trim: true,
      default: '',
      maxlength: [400, 'Approval notes cannot exceed 400 characters'],
    },
    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    approvedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

jobSchema.index({ isApproved: 1, status: 1, deadline: 1 });
jobSchema.index({ title: 'text', description: 'text', location: 'text' });

module.exports = mongoose.model('Job', jobSchema);
