/**
 * Evaluates a student's eligibility against a job posting's criteria.
 * Returns { eligible: boolean, reasons: string[], checks: Array<{ key, label, passed, required, actual, message }> }
 */
function checkStudentEligibility(student, job) {
  const checks = [];
  const reasons = [];

  if (!student || !job) {
    return {
      eligible: false,
      reasons: ['Student profile or job details are missing.'],
      checks: [],
    };
  }

  const eligibility = job.eligibility || {};

  // 1. Job availability / approval & deadline check
  const isJobOpen = job.isApproved && job.status === 'approved';
  const deadlinePassed = job.deadline ? new Date(job.deadline) < new Date() : false;
  checks.push({
    key: 'job_open',
    label: 'Job Posting Open',
    passed: isJobOpen && !deadlinePassed,
    required: 'Approved and before deadline',
    actual: !isJobOpen ? `Status: ${job.status}` : deadlinePassed ? 'Deadline passed' : 'Open',
    message: !isJobOpen
      ? 'This job posting is not currently approved/open for applications.'
      : deadlinePassed
        ? 'The application deadline for this job has passed.'
        : 'Job is open for applications.',
  });
  if (!isJobOpen) reasons.push('This job posting is not currently open for applications.');
  if (deadlinePassed) reasons.push('The application deadline has passed.');

  // 2. Profile verification check
  const requireVerified = eligibility.requireVerifiedProfile !== false;
  const verifiedPassed = !requireVerified || Boolean(student.isVerified);
  checks.push({
    key: 'verified',
    label: 'Profile Verification',
    passed: verifiedPassed,
    required: requireVerified ? 'Verified by Placement Officer' : 'Not required',
    actual: student.isVerified ? 'Verified' : 'Unverified',
    message: verifiedPassed
      ? 'Academic profile verification requirement met.'
      : 'Your academic profile must be verified by the Placement Officer before applying.',
  });
  if (!verifiedPassed) {
    reasons.push('Your academic profile is not yet verified by the Placement Officer.');
  }

  // 3. Minimum CGPA check
  const minCgpa = Number(eligibility.minCgpa ?? 0);
  const studentCgpa = Number(student.cgpa ?? 0);
  const cgpaPassed = studentCgpa >= minCgpa;
  checks.push({
    key: 'cgpa',
    label: 'Minimum CGPA',
    passed: cgpaPassed,
    required: `>= ${minCgpa.toFixed(2)}`,
    actual: studentCgpa.toFixed(2),
    message: cgpaPassed
      ? `CGPA ${studentCgpa.toFixed(2)} meets the minimum ${minCgpa.toFixed(2)}.`
      : `CGPA ${studentCgpa.toFixed(2)} is below the required minimum of ${minCgpa.toFixed(2)}.`,
  });
  if (!cgpaPassed) {
    reasons.push(`Minimum CGPA required is ${minCgpa.toFixed(2)}, but your CGPA is ${studentCgpa.toFixed(2)}.`);
  }

  // 4. Maximum active backlogs check
  const maxBacklogs = Number(eligibility.maxActiveBacklogs ?? 0);
  const studentBacklogs = Number(student.activeBacklogs ?? 0);
  const backlogsPassed = studentBacklogs <= maxBacklogs;
  checks.push({
    key: 'backlogs',
    label: 'Active Backlogs',
    passed: backlogsPassed,
    required: `<= ${maxBacklogs}`,
    actual: String(studentBacklogs),
    message: backlogsPassed
      ? `${studentBacklogs} active backlog(s) within allowed limit of ${maxBacklogs}.`
      : `You have ${studentBacklogs} active backlog(s), exceeding the maximum allowed (${maxBacklogs}).`,
  });
  if (!backlogsPassed) {
    reasons.push(`Maximum active backlogs allowed is ${maxBacklogs}, but you have ${studentBacklogs}.`);
  }

  // 5. Eligible branches check
  const eligibleBranches = Array.isArray(eligibility.eligibleBranches)
    ? eligibility.eligibleBranches.map((b) => String(b).toUpperCase())
    : [];
  const studentBranch = String(student.branch || '').toUpperCase();
  const branchPassed = eligibleBranches.length === 0 || eligibleBranches.includes(studentBranch);
  checks.push({
    key: 'branch',
    label: 'Eligible Branch',
    passed: branchPassed,
    required: eligibleBranches.length > 0 ? eligibleBranches.join(', ') : 'All branches',
    actual: studentBranch || 'Not set',
    message: branchPassed
      ? `Branch ${studentBranch} is eligible.`
      : `Branch ${studentBranch} is not in the eligible branches (${eligibleBranches.join(', ')}).`,
  });
  if (!branchPassed) {
    reasons.push(`Eligible branches are [${eligibleBranches.join(', ')}], but your branch is ${studentBranch || 'not set'}.`);
  }

  // 6. Passing year check
  const passingYears = Array.isArray(eligibility.passingYears)
    ? eligibility.passingYears.map((y) => Number(y))
    : [];
  const studentYear = Number(student.passingYear);
  const yearPassed = passingYears.length === 0 || passingYears.includes(studentYear);
  checks.push({
    key: 'passing_year',
    label: 'Passing Year',
    passed: yearPassed,
    required: passingYears.length > 0 ? passingYears.join(', ') : 'Any batch',
    actual: studentYear ? String(studentYear) : 'Not set',
    message: yearPassed
      ? `Passing year ${studentYear} is eligible.`
      : `Passing year ${studentYear} is not in the eligible batches (${passingYears.join(', ')}).`,
  });
  if (!yearPassed) {
    reasons.push(`Eligible passing year(s): [${passingYears.join(', ')}], but your passing year is ${studentYear || 'not set'}.`);
  }

  return {
    eligible: reasons.length === 0,
    reasons,
    checks,
  };
}

module.exports = {
  checkStudentEligibility,
};
