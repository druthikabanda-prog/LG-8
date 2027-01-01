const env = require('../config/env');

/**
 * Evaluates a student's eligibility and skill match against a job posting.
 * Returns { eligible, reasons, checks, matchingSkills, missingSkills }
 */
function checkStudentEligibility(student, job) {
  const checks = [];
  const reasons = [];

  if (!student || !job) {
    return {
      eligible: false,
      reasons: ['Student profile or job details are missing.'],
      checks: [],
      matchingSkills: [],
      missingSkills: [],
    };
  }

  const eligibility = job.eligibility || {};

  // 1. Job availability / approval & deadline check
  const isJobOpen = (job.isApproved || env.DEMO_MODE) && job.status === 'approved';
  const deadlinePassed = job.deadline ? new Date(job.deadline) < new Date() : false;
  checks.push({
    key: 'job_open',
    label: 'Application Deadline',
    passed: isJobOpen && !deadlinePassed,
    required: 'Open and before deadline',
    actual: !isJobOpen ? `Status: ${job.status}` : deadlinePassed ? 'Deadline passed' : 'Open',
    message: !isJobOpen
      ? 'This job posting is currently closed or not published.'
      : deadlinePassed
        ? 'The application deadline for this job has passed.'
        : `Open until ${new Date(job.deadline).toLocaleDateString('en-IN')}.`,
  });
  if (!isJobOpen) reasons.push('This job posting is not currently open for applications.');
  if (deadlinePassed) reasons.push('The application deadline has passed.');

  // 2. Profile verification check (enforced only when DEMO_MODE=false and job requires verification)
  const requireVerified = !env.DEMO_MODE && eligibility.requireVerifiedProfile === true;
  if (requireVerified) {
    const verifiedPassed = Boolean(student.isVerified);
    checks.push({
      key: 'verified',
      label: 'Profile Verification',
      passed: verifiedPassed,
      required: 'Verified by Placement Officer',
      actual: student.isVerified ? 'Verified' : 'Unverified',
      message: verifiedPassed
        ? 'Academic profile verification requirement met.'
        : 'Your academic profile must be verified by the Placement Officer before applying.',
    });
    if (!verifiedPassed) {
      reasons.push('Required: Verified Profile — Your profile is not yet verified by the Placement Officer.');
    }
  }

  // 3. Minimum CGPA check
  const minCgpa = Number(eligibility.minCgpa ?? 0);
  const studentCgpa = Number(student.cgpa ?? 0);
  const cgpaPassed = studentCgpa >= minCgpa;
  checks.push({
    key: 'cgpa',
    label: 'Minimum CGPA',
    passed: cgpaPassed,
    required: minCgpa.toFixed(2),
    actual: studentCgpa.toFixed(2),
    message: cgpaPassed
      ? `Required CGPA: ${minCgpa.toFixed(2)} — Your CGPA: ${studentCgpa.toFixed(2)}.`
      : `Required CGPA: ${minCgpa.toFixed(2)} — Your CGPA: ${studentCgpa.toFixed(2)}.`,
  });
  if (!cgpaPassed) {
    reasons.push(`Required CGPA: ${minCgpa.toFixed(2)} — Your CGPA: ${studentCgpa.toFixed(2)}`);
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
      ? `Max allowed: ${maxBacklogs} — Your backlogs: ${studentBacklogs}.`
      : `Max allowed backlogs: ${maxBacklogs} — Your backlogs: ${studentBacklogs}.`,
  });
  if (!backlogsPassed) {
    reasons.push(`Max allowed backlogs: ${maxBacklogs} — Your backlogs: ${studentBacklogs}`);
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
      : `Eligible branches: ${eligibleBranches.join(', ')} — Your branch: ${studentBranch || 'Not set'}.`,
  });
  if (!branchPassed) {
    reasons.push(`Eligible branches: ${eligibleBranches.join(', ')} — Your branch: ${studentBranch || 'Not set'}`);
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
      : `Eligible passing years: ${passingYears.join(', ')} — Your passing year: ${studentYear || 'Not set'}.`,
  });
  if (!yearPassed) {
    reasons.push(`Eligible passing years: ${passingYears.join(', ')} — Your passing year: ${studentYear || 'Not set'}`);
  }

  // 7. Required qualifications (informational check if specified)
  const reqQual = String(job.requiredQualifications || '').trim();
  if (reqQual) {
    checks.push({
      key: 'qualifications',
      label: 'Required Qualifications',
      passed: true,
      required: reqQual,
      actual: `${studentBranch || 'B.Tech'} (${studentYear || '—'})`,
      message: `Required: ${reqQual}`,
    });
  }

  // 8. Skills matching (matching vs missing; mandatory ONLY when requireSkillsMatch === true)
  const requiredSkills = Array.isArray(job.skillsRequired)
    ? job.skillsRequired.map((s) => String(s || '').trim()).filter(Boolean)
    : [];
  const studentSkillsNorm = new Set([
    ...(Array.isArray(student.skills) ? student.skills : []),
    ...(Array.isArray(student.softSkills) ? student.softSkills : []),
  ].map((s) => String(s || '').trim().toLowerCase()).filter(Boolean));

  const matchingSkills = [];
  const missingSkills = [];
  for (const skill of requiredSkills) {
    if (studentSkillsNorm.has(skill.toLowerCase())) {
      matchingSkills.push(skill);
    } else {
      missingSkills.push(skill);
    }
  }

  if (requiredSkills.length > 0) {
    const enforceSkills = Boolean(eligibility.requireSkillsMatch);
    const skillsPassed = !enforceSkills || missingSkills.length === 0;
    checks.push({
      key: 'skills',
      label: enforceSkills ? 'Required Skills (Mandatory)' : 'Skills Match (Advisory)',
      passed: skillsPassed,
      required: requiredSkills.join(', '),
      actual: matchingSkills.length ? matchingSkills.join(', ') : 'None matched',
      message: missingSkills.length === 0
        ? `Matched all ${matchingSkills.length} required skill(s).`
        : `Matched: ${matchingSkills.length ? matchingSkills.join(', ') : 'None'} | Missing: ${missingSkills.join(', ')}`,
    });
    if (enforceSkills && missingSkills.length > 0) {
      reasons.push(`Missing mandatory skill(s): ${missingSkills.join(', ')}`);
    }
  }

  return {
    eligible: reasons.length === 0,
    reasons,
    checks,
    matchingSkills,
    missingSkills,
  };
}

module.exports = {
  checkStudentEligibility,
};
