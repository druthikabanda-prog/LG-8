const { Readable } = require('stream');
const Student = require('../models/Student');
const Company = require('../models/Company');
const Job = require('../models/Job');
const Application = require('../models/Application');
const Offer = require('../models/Offer');
const { getAsync } = require('../config/sqlite');
const { toCsvRow } = require('../utils/csvHelper');

async function getPlacementSummary() {
  const [
    totalStudents,
    verifiedStudents,
    totalCompanies,
    approvedCompanies,
    pendingCompanies,
    totalJobs,
    approvedJobs,
    pendingJobs,
    totalApplications,
    statusCountsAgg,
    uniqueSelectedAgg,
    branchStatsAgg,
    companyStatsAgg,
    packageStatsAgg,
    driveCounts,
    interviewsScheduled,
    interviewsPassed,
    offerCountsAgg,
  ] = await Promise.all([
    Student.countDocuments(),
    Student.countDocuments({ isVerified: true }),
    Company.countDocuments(),
    Company.countDocuments({ approvalStatus: 'approved' }),
    Company.countDocuments({ approvalStatus: 'pending' }),
    Job.countDocuments(),
    Job.countDocuments({ isApproved: true, status: 'approved' }),
    Job.countDocuments({ status: 'pending' }),
    Application.countDocuments(),
    Application.aggregate([
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    Application.aggregate([
      { $match: { status: 'selected' } },
      { $group: { _id: '$student' } },
      { $count: 'count' },
    ]),
    // Branch-wise statistics combining students and selected applications
    Student.aggregate([
      {
        $lookup: {
          from: 'applications',
          localField: '_id',
          foreignField: 'student',
          as: 'applications',
        },
      },
      {
        $project: {
          branch: 1,
          cgpa: 1,
          isVerified: 1,
          totalApplications: { $size: '$applications' },
          isSelected: {
            $gt: [
              {
                $size: {
                  $filter: {
                    input: '$applications',
                    as: 'app',
                    cond: { $eq: ['$$app.status', 'selected'] },
                  },
                },
              },
              0,
            ],
          },
          selectedOffers: {
            $size: {
              $filter: {
                input: '$applications',
                as: 'app',
                cond: { $eq: ['$$app.status', 'selected'] },
              },
            },
          },
        },
      },
      {
        $group: {
          _id: '$branch',
          totalStudents: { $sum: 1 },
          verifiedStudents: { $sum: { $cond: ['$isVerified', 1, 0] } },
          placedStudents: { $sum: { $cond: ['$isSelected', 1, 0] } },
          totalOffers: { $sum: '$selectedOffers' },
          totalApplications: { $sum: '$totalApplications' },
          avgCgpa: { $avg: '$cgpa' },
        },
      },
      { $sort: { _id: 1 } },
    ]),
    // Company-wise placement statistics
    Company.aggregate([
      {
        $lookup: {
          from: 'jobs',
          localField: '_id',
          foreignField: 'company',
          as: 'jobs',
        },
      },
      {
        $lookup: {
          from: 'applications',
          localField: '_id',
          foreignField: 'company',
          as: 'applications',
        },
      },
      {
        $project: {
          companyName: 1,
          industry: 1,
          approvalStatus: 1,
          totalJobs: { $size: '$jobs' },
          approvedJobs: {
            $size: {
              $filter: {
                input: '$jobs',
                as: 'j',
                cond: { $eq: ['$$j.isApproved', true] },
              },
            },
          },
          totalApplications: { $size: '$applications' },
          shortlistedCount: {
            $size: {
              $filter: {
                input: '$applications',
                as: 'a',
                cond: { $eq: ['$$a.status', 'shortlisted'] },
              },
            },
          },
          selectedCount: {
            $size: {
              $filter: {
                input: '$applications',
                as: 'a',
                cond: { $eq: ['$$a.status', 'selected'] },
              },
            },
          },
          rejectedCount: {
            $size: {
              $filter: {
                input: '$applications',
                as: 'a',
                cond: { $eq: ['$$a.status', 'rejected'] },
              },
            },
          },
          maxPackageLpa: { $max: '$jobs.packageLpa' },
        },
      },
      { $sort: { selectedCount: -1, totalApplications: -1, companyName: 1 } },
    ]),
    Application.aggregate([
      { $match: { status: 'selected' } },
      {
        $lookup: {
          from: 'jobs',
          localField: 'job',
          foreignField: '_id',
          as: 'jobDoc',
        },
      },
      { $unwind: '$jobDoc' },
      {
        $group: {
          _id: null,
          highestPackageLpa: { $max: '$jobDoc.packageLpa' },
          averagePackageLpa: { $avg: '$jobDoc.packageLpa' },
        },
      },
    ]),
    getAsync(
      `SELECT
        COUNT(*) AS totalDrives,
        SUM(CASE WHEN status = 'scheduled' THEN 1 ELSE 0 END) AS scheduledDrives,
        SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completedDrives
       FROM drives`
    ).catch(() => ({ totalDrives: 0, scheduledDrives: 0, completedDrives: 0 })),
    Application.countDocuments({ 'interview.isScheduled': true }),
    Application.countDocuments({ 'interview.result': 'passed' }),
    Offer.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
  ]);

  const offerBreakdown = { sent: 0, accepted: 0, declined: 0, expired: 0, withdrawn: 0 };
  let totalOffersIssued = 0;
  for (const row of offerCountsAgg) {
    if (Object.prototype.hasOwnProperty.call(offerBreakdown, row._id)) {
      offerBreakdown[row._id] = row.count;
      totalOffersIssued += row.count;
    }
  }

  const statusBreakdown = {
    applied: 0,
    shortlisted: 0,
    selected: 0,
    rejected: 0,
  };
  for (const row of statusCountsAgg) {
    if (Object.prototype.hasOwnProperty.call(statusBreakdown, row._id)) {
      statusBreakdown[row._id] = row.count;
    }
  }

  const uniqueSelectedStudents = uniqueSelectedAgg[0]?.count || 0;
  const packageStats = packageStatsAgg[0] || { highestPackageLpa: 0, averagePackageLpa: 0 };

  const branchWise = branchStatsAgg.map((b) => ({
    branch: b._id,
    totalStudents: b.totalStudents,
    verifiedStudents: b.verifiedStudents,
    placedStudents: b.placedStudents,
    totalOffers: b.totalOffers,
    totalApplications: b.totalApplications,
    avgCgpa: Number((b.avgCgpa || 0).toFixed(2)),
    placementRate: b.totalStudents > 0 ? Number(((b.placedStudents / b.totalStudents) * 100).toFixed(1)) : 0,
  }));

  const companyWise = companyStatsAgg.map((c) => ({
    companyId: c._id,
    companyName: c.companyName,
    industry: c.industry,
    approvalStatus: c.approvalStatus,
    totalJobs: c.totalJobs,
    approvedJobs: c.approvedJobs,
    totalApplications: c.totalApplications,
    shortlistedCount: c.shortlistedCount,
    selectedCount: c.selectedCount,
    rejectedCount: c.rejectedCount,
    maxPackageLpa: c.maxPackageLpa || 0,
  }));

  return {
    overview: {
      totalStudents,
      verifiedStudents,
      totalCompanies,
      approvedCompanies,
      pendingCompanies,
      totalJobs,
      approvedJobs,
      pendingJobs,
      totalApplications,
      selectedOffers: statusBreakdown.selected,
      selectedStudents: uniqueSelectedStudents,
      shortlistedApplications: statusBreakdown.shortlisted,
      rejectedApplications: statusBreakdown.rejected,
      appliedApplications: statusBreakdown.applied,
      placementRate:
        totalStudents > 0 ? Number(((uniqueSelectedStudents / totalStudents) * 100).toFixed(1)) : 0,
      highestPackageLpa: Number((packageStats.highestPackageLpa || 0).toFixed(2)),
      averagePackageLpa: Number((packageStats.averagePackageLpa || 0).toFixed(2)),
      totalDrives: driveCounts?.totalDrives || 0,
      scheduledDrives: driveCounts?.scheduledDrives || 0,
      completedDrives: driveCounts?.completedDrives || 0,
      interviewsScheduled,
      interviewsPassed,
      totalOffersIssued,
      offersAccepted: offerBreakdown.accepted,
      offersSent: offerBreakdown.sent,
    },
    offerBreakdown,
    statusBreakdown,
    branchWise,
    companyWise,
    generatedAt: new Date().toISOString(),
  };
}

/**
 * Creates a Node.js Readable stream producing CSV rows of selected candidates (or filtered status).
 * Uses a Mongoose cursor so large exports do not buffer everything in memory.
 */
function createCandidatesCsvStream(statusFilter = 'selected') {
  const query = statusFilter === 'all' ? {} : { status: statusFilter };

  const headerRow = toCsvRow([
    'Application ID',
    'Student Name',
    'Roll Number',
    'Email',
    'Branch',
    'CGPA',
    'Passing Year',
    'Active Backlogs',
    'Company Name',
    'Job Title',
    'Package (LPA)',
    'Location',
    'Status',
    'Applied Date',
  ]);

  const cursor = Application.find(query)
    .sort({ appliedAt: -1 })
    .populate({
      path: 'student',
      populate: { path: 'user', select: 'name email' },
    })
    .populate('company', 'companyName industry')
    .populate('job', 'title packageLpa location jobType')
    .cursor();

  let headerSent = false;

  return new Readable({
    async read() {
      try {
        if (!headerSent) {
          headerSent = true;
          this.push(headerRow);
          return;
        }
        const doc = await cursor.next();
        if (!doc) {
          this.push(null);
          return;
        }
        const student = doc.student;
        const user = student?.user;
        const company = doc.company;
        const job = doc.job;

        const row = toCsvRow([
          doc._id,
          user?.name || '',
          student?.rollNumber || '',
          user?.email || '',
          student?.branch || '',
          typeof student?.cgpa === 'number' ? student.cgpa.toFixed(2) : '',
          student?.passingYear || '',
          student?.activeBacklogs ?? '',
          company?.companyName || '',
          job?.title || '',
          typeof job?.packageLpa === 'number' ? job.packageLpa.toFixed(2) : '',
          job?.location || '',
          doc.status,
          doc.appliedAt ? new Date(doc.appliedAt).toISOString().split('T')[0] : '',
        ]);
        this.push(row);
      } catch (err) {
        this.destroy(err);
      }
    },
    destroy(err, callback) {
      cursor.close().finally(() => callback(err));
    },
  });
}

async function getPublicOverviewMetrics() {
  const [
    totalStudents,
    approvedCompanies,
    approvedJobs,
    uniqueSelectedAgg,
    highestJob,
    driveRow,
  ] = await Promise.all([
    Student.countDocuments(),
    Company.countDocuments({ approvalStatus: 'approved' }),
    Job.countDocuments({ isApproved: true, status: 'approved', deadline: { $gte: new Date() } }),
    Application.aggregate([
      { $match: { status: 'selected' } },
      { $group: { _id: '$student' } },
      { $count: 'count' },
    ]),
    Job.findOne({ isApproved: true, status: 'approved' }).sort({ packageLpa: -1 }).select('packageLpa').lean(),
    getAsync('SELECT COUNT(*) AS totalDrives FROM drives').catch(() => ({ totalDrives: 0 })),
  ]);

  return {
    totalStudents,
    approvedCompanies,
    approvedJobs,
    selectedStudents: uniqueSelectedAgg[0]?.count || 0,
    highestPackageLpa: Number((highestJob?.packageLpa || 0).toFixed(2)),
    totalDrives: driveRow?.totalDrives || 0,
  };
}

module.exports = {
  getPlacementSummary,
  getPublicOverviewMetrics,
  createCandidatesCsvStream,
};
