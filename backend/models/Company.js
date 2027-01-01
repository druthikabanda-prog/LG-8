const mongoose = require('mongoose');
const { COMPANY_APPROVAL_STATUSES } = require('../utils/constants');

const companySchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true,
    },
    companyName: {
      type: String,
      required: [true, 'Company name is required'],
      trim: true,
      minlength: [2, 'Company name must be at least 2 characters'],
      maxlength: [120, 'Company name cannot exceed 120 characters'],
    },
    industry: {
      type: String,
      required: [true, 'Industry is required'],
      trim: true,
      maxlength: [80, 'Industry cannot exceed 80 characters'],
      index: true,
    },
    website: {
      type: String,
      trim: true,
      default: '',
      maxlength: [200, 'Website URL cannot exceed 200 characters'],
    },
    location: {
      type: String,
      required: [true, 'Headquarters / primary location is required'],
      trim: true,
      maxlength: [120, 'Location cannot exceed 120 characters'],
    },
    description: {
      type: String,
      trim: true,
      default: '',
      maxlength: [1200, 'Description cannot exceed 1200 characters'],
    },
    hrName: {
      type: String,
      trim: true,
      default: '',
      maxlength: [100, 'HR name cannot exceed 100 characters'],
    },
    hrPhone: {
      type: String,
      trim: true,
      default: '',
      maxlength: [20, 'Phone number cannot exceed 20 characters'],
    },
    contactEmail: {
      type: String,
      trim: true,
      lowercase: true,
      default: '',
      maxlength: [120, 'Contact email too long'],
    },
    logoUrl: {
      type: String,
      trim: true,
      default: '',
      maxlength: [300000, 'Logo data exceeds allowed size (max ~200 KB image)'],
    },
    isApproved: {
      type: Boolean,
      default: false,
      index: true,
    },
    approvalStatus: {
      type: String,
      enum: COMPANY_APPROVAL_STATUSES,
      default: 'pending',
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
      virtuals: true,
      transform(_doc, ret) {
        if (ret.approvalStatus === 'approved' || ret.isApproved === true) {
          ret.approvalStatus = ret.approvalStatus === 'rejected' ? 'rejected' : 'approved';
          ret.isApproved = ret.approvalStatus === 'approved';
        } else {
          ret.isApproved = false;
          ret.approvalStatus = ret.approvalStatus === 'rejected' ? 'rejected' : 'pending';
        }
        delete ret.__v;
        return ret;
      },
    },
  }
);

companySchema.virtual('profileComplete').get(function getCompanyProfileComplete() {
  return Boolean(
    this.companyName &&
    this.industry &&
    this.location &&
    this.description &&
    this.description.trim().length >= 10 &&
    (this.hrName || this.contactEmail)
  );
});

companySchema.index(
  { companyName: 1 },
  { unique: true, collation: { locale: 'en', strength: 2 } }
);
companySchema.virtual('profileComplete').get(function getCompanyProfileComplete() {
  return Boolean(
    this.companyName &&
    this.industry &&
    this.location &&
    this.description &&
    this.description.trim().length >= 10 &&
    (this.hrName || this.contactEmail)
  );
});

companySchema.index({ companyName: 1, approvalStatus: 1 });

module.exports = mongoose.model('Company', companySchema);
