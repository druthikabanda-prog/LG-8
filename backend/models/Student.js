const mongoose = require('mongoose');
const { BRANCHES } = require('../utils/constants');

const resumeSchema = new mongoose.Schema(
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

const projectSchema = new mongoose.Schema(
  {
    title: { type: String, trim: true, default: '', maxlength: [120, 'Project title too long'] },
    techStack: { type: String, trim: true, default: '', maxlength: [200, 'Tech stack too long'] },
    description: { type: String, trim: true, default: '', maxlength: [600, 'Project description too long'] },
    link: { type: String, trim: true, default: '', maxlength: [200, 'Project link too long'] },
  },
  { _id: false }
);

const internshipSchema = new mongoose.Schema(
  {
    role: { type: String, trim: true, default: '', maxlength: [100, 'Role too long'] },
    company: { type: String, trim: true, default: '', maxlength: [120, 'Company name too long'] },
    duration: { type: String, trim: true, default: '', maxlength: [60, 'Duration too long'] },
    description: { type: String, trim: true, default: '', maxlength: [600, 'Description too long'] },
  },
  { _id: false }
);

const studentSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true,
    },
    rollNumber: {
      type: String,
      required: [true, 'Roll number is required'],
      unique: true,
      uppercase: true,
      trim: true,
      minlength: [10, 'Roll number must be exactly 10 characters'],
      maxlength: [10, 'Roll number must be exactly 10 characters'],
      index: true,
    },
    branch: {
      type: String,
      required: [true, 'Branch is required'],
      enum: {
        values: BRANCHES,
        message: 'Invalid branch selection',
      },
      uppercase: true,
      trim: true,
      index: true,
    },
    cgpa: {
      type: Number,
      required: [true, 'CGPA is required'],
      min: [0, 'CGPA cannot be negative'],
      max: [10, 'CGPA cannot exceed 10.0'],
      index: true,
    },
    passingYear: {
      type: Number,
      required: [true, 'Passing year is required'],
      min: [2000, 'Invalid passing year'],
      max: [2050, 'Invalid passing year'],
      index: true,
    },
    activeBacklogs: {
      type: Number,
      required: true,
      default: 0,
      min: [0, 'Active backlogs cannot be negative'],
      max: [50, 'Active backlogs value seems invalid'],
    },
    skills: {
      type: [String],
      default: [],
      set: (arr) => {
        if (!Array.isArray(arr)) return [];
        const unique = new Set(
          arr
            .map((s) => String(s || '').trim())
            .filter(Boolean)
            .slice(0, 30)
        );
        return Array.from(unique);
      },
    },
    specialization: {
      type: String,
      trim: true,
      default: '',
      maxlength: [100, 'Specialization too long'],
    },
    softSkills: {
      type: [String],
      default: [],
      set: (arr) =>
        Array.isArray(arr)
          ? Array.from(new Set(arr.map((s) => String(s || '').trim()).filter(Boolean).slice(0, 20)))
          : [],
    },
    certifications: {
      type: [String],
      default: [],
      set: (arr) =>
        Array.isArray(arr)
          ? Array.from(new Set(arr.map((s) => String(s || '').trim()).filter(Boolean).slice(0, 20)))
          : [],
    },
    projects: {
      type: [projectSchema],
      default: [],
    },
    phone: {
      type: String,
      trim: true,
      default: '',
      maxlength: [20, 'Phone number cannot exceed 20 characters'],
    },
    bio: {
      type: String,
      trim: true,
      default: '',
      maxlength: [600, 'Bio cannot exceed 600 characters'],
    },
    linkedinUrl: {
      type: String,
      trim: true,
      default: '',
      maxlength: [200, 'URL too long'],
    },
    githubUrl: {
      type: String,
      trim: true,
      default: '',
      maxlength: [200, 'URL too long'],
    },
    collegeName: {
      type: String,
      trim: true,
      default: '',
      maxlength: [150, 'College name cannot exceed 150 characters'],
    },
    class12School: {
      type: String,
      trim: true,
      default: '',
      maxlength: [150, 'School name cannot exceed 150 characters'],
    },
    class12Board: {
      type: String,
      trim: true,
      default: '',
      maxlength: [80, 'Board name cannot exceed 80 characters'],
    },
    class12Year: {
      type: String,
      trim: true,
      default: '',
      maxlength: [10, 'Year cannot exceed 10 characters'],
    },
    class12Score: {
      type: String,
      trim: true,
      default: '',
      maxlength: [30, 'Score cannot exceed 30 characters'],
    },
    class10School: {
      type: String,
      trim: true,
      default: '',
      maxlength: [150, 'School name cannot exceed 150 characters'],
    },
    class10Board: {
      type: String,
      trim: true,
      default: '',
      maxlength: [80, 'Board name cannot exceed 80 characters'],
    },
    class10Year: {
      type: String,
      trim: true,
      default: '',
      maxlength: [10, 'Year cannot exceed 10 characters'],
    },
    class10Score: {
      type: String,
      trim: true,
      default: '',
      maxlength: [30, 'Score cannot exceed 30 characters'],
    },
    internships: {
      type: [internshipSchema],
      default: [],
    },
    resume: {
      type: resumeSchema,
      default: () => ({}),
    },
    isVerified: {
      type: Boolean,
      default: false,
      index: true,
    },
    verificationStatus: {
      type: String,
      enum: ['pending', 'verified', 'rejected'],
      default: 'pending',
      index: true,
    },
    verificationNotes: {
      type: String,
      trim: true,
      default: '',
      maxlength: [400, 'Notes cannot exceed 400 characters'],
    },
    verifiedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    verifiedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform(_doc, ret) {
        if (ret.resume && ret.resume.storedFilename) {
          ret.hasResume = true;
          ret.resume = {
            originalFilename: ret.resume.originalFilename,
            mimeType: ret.resume.mimeType,
            sizeBytes: ret.resume.sizeBytes,
            uploadedAt: ret.resume.uploadedAt,
          };
        } else {
          ret.hasResume = false;
          ret.resume = null;
        }
        // Keep verificationStatus and isVerified strictly synchronized for older/newer records
        if (ret.isVerified) {
          ret.verificationStatus = 'verified';
        } else if (ret.verificationStatus === 'rejected') {
          ret.isVerified = false;
        } else {
          ret.verificationStatus = 'pending';
          ret.isVerified = false;
        }
        delete ret.__v;
        return ret;
      },
    },
  }
);

studentSchema.virtual('profileCompletion').get(function getProfileCompletion() {
  let score = 0;
  const total = 10;
  if (this.rollNumber) score += 1;
  if (this.branch) score += 1;
  if (typeof this.cgpa === 'number') score += 1;
  if (this.passingYear) score += 1;
  if (this.phone && this.phone.trim().length >= 7) score += 1;
  if (this.collegeName && this.collegeName.trim().length >= 2) score += 1;
  if (Array.isArray(this.skills) && this.skills.length > 0) score += 1;
  if (this.class10School && this.class12School) score += 1;
  if ((Array.isArray(this.projects) && this.projects.length > 0) || (Array.isArray(this.internships) && this.internships.length > 0)) score += 1;
  if (this.resume && this.resume.storedFilename) score += 1;
  return Math.round((score / total) * 100);
});

studentSchema.virtual('missingProfileFields').get(function getMissingProfileFields() {
  const missing = [];
  if (!this.phone || this.phone.trim().length < 7) missing.push('Phone number');
  if (!this.collegeName || !this.collegeName.trim()) missing.push('College name');
  if (!this.class10School || !this.class10Score) missing.push('Class X school & marks');
  if (!this.class12School || !this.class12Score) missing.push('Class XII school & marks');
  if (!Array.isArray(this.skills) || this.skills.length === 0) missing.push('Technical skills');
  if ((!Array.isArray(this.projects) || this.projects.length === 0) && (!Array.isArray(this.internships) || this.internships.length === 0)) {
    missing.push('Projects or internships');
  }
  if (!this.resume || !this.resume.storedFilename) missing.push('Resume PDF');
  return missing;
});

studentSchema.index({ branch: 1, cgpa: -1, passingYear: 1 });

module.exports = mongoose.model('Student', studentSchema);
