/**
 * Idempotent demo data seeder for MongoDB + SQLite.
 * Run with: npm run seed
 */
const fs = require('fs');
const path = require('path');
const env = require('../config/env');
const { connectMongoDB, disconnectMongoDB } = require('../config/db');
const { initSQLite, closeSQLite, runAsync, getAsync } = require('../config/sqlite');

const User = require('../models/User');
const Student = require('../models/Student');
const Company = require('../models/Company');
const Job = require('../models/Job');
const Application = require('../models/Application');
const { ROLES } = require('./constants');

function ensureSamplePdf(filename, studentName, rollNumber, branch, cgpa) {
  if (!fs.existsSync(env.RESUME_UPLOAD_DIR)) {
    fs.mkdirSync(env.RESUME_UPLOAD_DIR, { recursive: true });
  }
  const targetPath = path.join(env.RESUME_UPLOAD_DIR, filename);
  if (fs.existsSync(targetPath)) {
    return fs.statSync(targetPath).size;
  }

  // Minimal valid PDF document containing %PDF-1.4 header and readable student metadata
  const text = `${studentName} | ${rollNumber} | B.Tech ${branch} | CGPA: ${cgpa}`;
  const contentStream = `BT /F1 14 Tf 50 740 Td (${text}) Tj 0 -24 Td (Academic Demo Resume - College Placement Portal) Tj ET`;
  const pdf = `%PDF-1.4
1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj
2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj
3 0 obj << /Type /Page /Parent 2 0 R /Resources << /Font << /F1 4 0 R >> >> /MediaBox [0 0 612 792] /Contents 5 0 R >> endobj
4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj
5 0 obj << /Length ${contentStream.length} >> stream
${contentStream}
endstream endobj
xref
0 6
0000000000 65535 f 
0000000009 00000 n 
0000000058 00000 n 
0000000115 00000 n 
0000000241 00000 n 
0000000309 00000 n 
trailer << /Size 6 /Root 1 0 R >>
startxref
${365 + contentStream.length}
%%EOF
`;
  fs.writeFileSync(targetPath, pdf, 'utf8');
  return Buffer.byteLength(pdf, 'utf8');
}

function futureDate(daysAhead) {
  const d = new Date();
  d.setDate(d.getDate() + daysAhead);
  d.setHours(23, 59, 59, 0);
  return d;
}

async function upsertUser({ name, email, password, role, createdBy = null }) {
  const normalized = email.toLowerCase();
  let user = await User.findOne({ email: normalized });
  if (!user) {
    const passwordHash = await User.hashPassword(password);
    user = await User.create({
      name,
      email: normalized,
      passwordHash,
      role,
      isActive: true,
      createdBy,
    });
  }
  return user;
}

async function seedDatabase({ closeConnections = true } = {}) {
  await initSQLite();
  await connectMongoDB();

  console.log('[Seed] Seeding users, students, companies, jobs, applications, and SQLite drives...');

  const adminEmail = process.env.SEED_ADMIN_EMAIL || 'admin@campus.edu';
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'Admin@12345';
  const officerEmail = process.env.SEED_OFFICER_EMAIL || 'officer@campus.edu';
  const officerPassword = process.env.SEED_OFFICER_PASSWORD || 'Officer@12345';

  // 1. Admin & Placement Officer
  const adminUser = await upsertUser({
    name: 'Dr. Kavita Rao',
    email: adminEmail,
    password: adminPassword,
    role: ROLES.ADMIN,
  });

  const officerUser = await upsertUser({
    name: 'Prof. Arjun Menon',
    email: officerEmail,
    password: officerPassword,
    role: ROLES.OFFICER,
    createdBy: adminUser._id,
  });

  // 2. Companies
  const companySpecs = [
    {
      name: 'Riya Sharma (HR)',
      email: 'hr@apexcloud.demo',
      companyName: 'Apex Cloud Technologies',
      industry: 'Cloud & SaaS',
      location: 'Bengaluru',
      website: 'https://apexcloud.example.com',
      description: 'Enterprise cloud infrastructure and distributed systems engineering company hiring fresh B.Tech graduates.',
      hrName: 'Riya Sharma',
      hrPhone: '+91-9845001101',
      approvalStatus: 'approved',
      isApproved: true,
    },
    {
      name: 'Vikram Deshmukh (HR)',
      email: 'talent@finnovate.demo',
      companyName: 'Finnovate Systems',
      industry: 'FinTech',
      location: 'Hyderabad',
      website: 'https://finnovate.example.com',
      description: 'Digital banking and high-throughput payments platform focused on reliable backend APIs and security.',
      hrName: 'Vikram Deshmukh',
      hrPhone: '+91-9845001102',
      approvalStatus: 'approved',
      isApproved: true,
    },
    {
      name: 'Neha Verma (HR)',
      email: 'careers@neuraai.demo',
      companyName: 'NeuraAI Labs',
      industry: 'Artificial Intelligence',
      location: 'Pune',
      website: 'https://neuraai.example.com',
      description: 'Applied machine learning and analytics lab building intelligent automation software.',
      hrName: 'Neha Verma',
      hrPhone: '+91-9845001103',
      approvalStatus: 'approved',
      isApproved: true,
    },
    {
      name: 'Suresh Iyer (HR)',
      email: 'campus@coremech.demo',
      companyName: 'CoreMech Dynamics',
      industry: 'Automotive & Robotics',
      location: 'Chennai',
      website: 'https://coremech.example.com',
      description: 'EV powertrain and embedded robotics engineering firm awaiting campus verification.',
      hrName: 'Suresh Iyer',
      hrPhone: '+91-9845001104',
      approvalStatus: 'pending',
      isApproved: false,
    },
  ];

  const companies = {};
  for (const spec of companySpecs) {
    const user = await upsertUser({
      name: spec.name,
      email: spec.email,
      password: 'Company@123',
      role: ROLES.COMPANY,
    });
    let company = await Company.findOne({ user: user._id });
    if (!company) {
      company = await Company.create({
        user: user._id,
        companyName: spec.companyName,
        industry: spec.industry,
        location: spec.location,
        website: spec.website,
        description: spec.description,
        hrName: spec.hrName,
        hrPhone: spec.hrPhone,
        approvalStatus: spec.approvalStatus,
        isApproved: spec.isApproved,
        approvedBy: spec.isApproved ? officerUser._id : null,
        approvedAt: spec.isApproved ? new Date() : null,
        approvalNotes: spec.isApproved ? 'Verified during campus drive onboarding.' : '',
      });
    }
    companies[spec.companyName] = { user, company };
  }

  // 3. Students
  const studentSpecs = [
    {
      name: 'Aarav Kulkarni',
      email: 'aarav.cse@student.edu',
      rollNumber: 'BT24CSE001',
      branch: 'CSE',
      cgpa: 8.95,
      passingYear: 2027,
      activeBacklogs: 0,
      skills: ['Node.js', 'Express', 'MongoDB', 'React', 'DSA'],
      phone: '+91-9900112201',
      bio: 'Backend enthusiast passionate about scalable REST APIs and distributed databases.',
      isVerified: true,
    },
    {
      name: 'Ananya Nair',
      email: 'ananya.it@student.edu',
      rollNumber: 'BT24IT0014',
      branch: 'IT',
      cgpa: 8.42,
      passingYear: 2027,
      activeBacklogs: 0,
      skills: ['Python', 'SQL', 'FastAPI', 'JavaScript', 'Docker'],
      phone: '+91-9900112202',
      bio: 'Full-stack learner focused on reliable web apps and database modeling.',
      isVerified: true,
    },
    {
      name: 'Rohan Mehta',
      email: 'rohan.ece@student.edu',
      rollNumber: 'BT24ECE022',
      branch: 'ECE',
      cgpa: 7.65,
      passingYear: 2027,
      activeBacklogs: 0,
      skills: ['C++', 'Embedded C', 'IoT', 'SQL', 'Linux'],
      phone: '+91-9900112203',
      bio: 'Electronics engineer exploring embedded firmware and edge systems.',
      isVerified: true,
    },
    {
      name: 'Meera Joshi',
      email: 'meera.aiml@student.edu',
      rollNumber: 'BT24AIML09',
      branch: 'AIML',
      cgpa: 9.18,
      passingYear: 2027,
      activeBacklogs: 0,
      skills: ['Python', 'PyTorch', 'TensorFlow', 'Pandas', 'SQL'],
      phone: '+91-9900112204',
      bio: 'Focused on applied NLP, model evaluation, and production ML pipelines.',
      isVerified: true,
    },
    {
      name: 'Karthik Reddy',
      email: 'karthik.mech@student.edu',
      rollNumber: 'BT24MECH31',
      branch: 'MECH',
      cgpa: 6.45,
      passingYear: 2027,
      activeBacklogs: 2,
      skills: ['AutoCAD', 'SolidWorks', 'Python'],
      phone: '+91-9900112205',
      bio: 'Mechanical engineering undergraduate interested in CAD and robotics.',
      isVerified: true,
    },
    {
      name: 'Sneha Patel',
      email: 'sneha.cse@student.edu',
      rollNumber: 'BT24CSE045',
      branch: 'CSE',
      cgpa: 8.1,
      passingYear: 2027,
      activeBacklogs: 0,
      skills: ['Java', 'Spring Boot', 'MySQL', 'HTML/CSS'],
      phone: '+91-9900112206',
      bio: 'Unverified sample student for demonstrating verification checks.',
      isVerified: false,
    },
  ];

  const students = {};
  for (const spec of studentSpecs) {
    const user = await upsertUser({
      name: spec.name,
      email: spec.email,
      password: 'Student@123',
      role: ROLES.STUDENT,
    });
    let student = await Student.findOne({ user: user._id });
    if (!student) {
      const storedFilename = `seed_${spec.rollNumber.toLowerCase()}.pdf`;
      const sizeBytes = ensureSamplePdf(storedFilename, spec.name, spec.rollNumber, spec.branch, spec.cgpa);
      student = await Student.create({
        user: user._id,
        rollNumber: spec.rollNumber,
        branch: spec.branch,
        cgpa: spec.cgpa,
        passingYear: spec.passingYear,
        activeBacklogs: spec.activeBacklogs,
        skills: spec.skills,
        phone: spec.phone,
        bio: spec.bio,
        resume: {
          storedFilename,
          originalFilename: `${spec.rollNumber}_Resume.pdf`,
          mimeType: 'application/pdf',
          sizeBytes,
          uploadedAt: new Date(),
        },
        isVerified: spec.isVerified,
        verifiedBy: spec.isVerified ? officerUser._id : null,
        verifiedAt: spec.isVerified ? new Date() : null,
        verificationNotes: spec.isVerified ? 'Transcripts verified against university records.' : '',
      });
    }
    students[spec.rollNumber] = { user, student };
  }

  // 4. Jobs
  const jobSpecs = [
    {
      companyName: 'Apex Cloud Technologies',
      title: 'Junior Backend Engineer (Node.js)',
      description: 'Design and maintain RESTful microservices in Node.js, Express, MongoDB, and PostgreSQL. Collaborate on API performance, authentication, and automated testing.',
      location: 'Bengaluru',
      workMode: 'hybrid',
      jobType: 'full-time',
      packageLpa: 12.5,
      openings: 8,
      skillsRequired: ['Node.js', 'Express', 'MongoDB', 'REST APIs'],
      deadline: futureDate(45),
      eligibility: {
        minCgpa: 7.5,
        maxActiveBacklogs: 0,
        eligibleBranches: ['CSE', 'IT', 'AIML', 'DS', 'ECE'],
        passingYears: [2027],
        requireVerifiedProfile: true,
      },
      status: 'approved',
      isApproved: true,
    },
    {
      companyName: 'Apex Cloud Technologies',
      title: 'Cloud Infrastructure Intern (PPO)',
      description: 'Six-month engineering internship covering Linux containers, CI/CD automation, observability dashboards, and reliability tooling with Pre-Placement Offer.',
      location: 'Bengaluru',
      workMode: 'remote',
      jobType: 'internship-ppo',
      packageLpa: 9.0,
      openings: 5,
      skillsRequired: ['Linux', 'Docker', 'JavaScript', 'Git'],
      deadline: futureDate(35),
      eligibility: {
        minCgpa: 7.0,
        maxActiveBacklogs: 0,
        eligibleBranches: ['CSE', 'IT', 'ECE', 'EEE', 'AIML'],
        passingYears: [2027],
        requireVerifiedProfile: true,
      },
      status: 'approved',
      isApproved: true,
    },
    {
      companyName: 'Finnovate Systems',
      title: 'Software Development Engineer - Payments',
      description: 'Build secure ledger and transaction settlement services handling high concurrency, strict data integrity, and audit logging.',
      location: 'Hyderabad',
      workMode: 'on-site',
      jobType: 'full-time',
      packageLpa: 15.0,
      openings: 6,
      skillsRequired: ['DSA', 'SQL', 'Java', 'Node.js'],
      deadline: futureDate(40),
      eligibility: {
        minCgpa: 8.0,
        maxActiveBacklogs: 0,
        eligibleBranches: ['CSE', 'IT', 'AIML'],
        passingYears: [2027],
        requireVerifiedProfile: true,
      },
      status: 'approved',
      isApproved: true,
    },
    {
      companyName: 'NeuraAI Labs',
      title: 'Applied ML & Data Engineer',
      description: 'Develop data ingestion pipelines, feature stores, and evaluation benchmarks for enterprise language and vision models.',
      location: 'Pune',
      workMode: 'hybrid',
      jobType: 'full-time',
      packageLpa: 18.0,
      openings: 4,
      skillsRequired: ['Python', 'PyTorch', 'SQL', 'Pandas'],
      deadline: futureDate(50),
      eligibility: {
        minCgpa: 8.5,
        maxActiveBacklogs: 0,
        eligibleBranches: ['CSE', 'AIML', 'DS', 'IT'],
        passingYears: [2027],
        requireVerifiedProfile: true,
      },
      status: 'approved',
      isApproved: true,
    },
    {
      companyName: 'Finnovate Systems',
      title: 'QA Automation Engineer',
      description: 'Create API and browser regression suites for core banking modules. Pending final approval from Placement Officer.',
      location: 'Hyderabad',
      workMode: 'hybrid',
      jobType: 'full-time',
      packageLpa: 7.5,
      openings: 10,
      skillsRequired: ['Postman', 'JavaScript', 'SQL'],
      deadline: futureDate(60),
      eligibility: {
        minCgpa: 6.5,
        maxActiveBacklogs: 1,
        eligibleBranches: ['CSE', 'IT', 'ECE', 'EEE', 'MECH'],
        passingYears: [2027],
        requireVerifiedProfile: true,
      },
      status: 'pending',
      isApproved: false,
    },
  ];

  const jobs = {};
  for (const spec of jobSpecs) {
    const companyEntry = companies[spec.companyName];
    let job = await Job.findOne({ company: companyEntry.company._id, title: spec.title });
    if (!job) {
      job = await Job.create({
        company: companyEntry.company._id,
        createdBy: companyEntry.user._id,
        title: spec.title,
        description: spec.description,
        location: spec.location,
        workMode: spec.workMode,
        jobType: spec.jobType,
        packageLpa: spec.packageLpa,
        openings: spec.openings,
        skillsRequired: spec.skillsRequired,
        deadline: spec.deadline,
        eligibility: spec.eligibility,
        status: spec.status,
        isApproved: spec.isApproved,
        approvedBy: spec.isApproved ? officerUser._id : null,
        approvedAt: spec.isApproved ? new Date() : null,
        approvalNotes: spec.isApproved ? 'Approved for 2027 placement cycle.' : '',
      });
    }
    jobs[spec.title] = job;
  }

  // 5. Sample Applications with history
  const appSpecs = [
    {
      rollNumber: 'BT24CSE001',
      jobTitle: 'Junior Backend Engineer (Node.js)',
      status: 'selected',
      note: 'Cleared technical round 1, system design, and HR round. Offer released.',
    },
    {
      rollNumber: 'BT24CSE001',
      jobTitle: 'Software Development Engineer - Payments',
      status: 'shortlisted',
      note: 'Shortlisted after online coding assessment.',
    },
    {
      rollNumber: 'BT24IT0014',
      jobTitle: 'Junior Backend Engineer (Node.js)',
      status: 'shortlisted',
      note: 'Strong SQL & API project portfolio.',
    },
    {
      rollNumber: 'BT24IT0014',
      jobTitle: 'Software Development Engineer - Payments',
      status: 'selected',
      note: 'Selected for Hyderabad backend payments team.',
    },
    {
      rollNumber: 'BT24ECE022',
      jobTitle: 'Cloud Infrastructure Intern (PPO)',
      status: 'applied',
      note: 'Application submitted by student.',
    },
    {
      rollNumber: 'BT24AIML09',
      jobTitle: 'Applied ML & Data Engineer',
      status: 'selected',
      note: 'Top score in ML case study interview.',
    },
    {
      rollNumber: 'BT24AIML09',
      jobTitle: 'Junior Backend Engineer (Node.js)',
      status: 'rejected',
      note: 'Position filled before final panel slot.',
    },
  ];

  for (const spec of appSpecs) {
    const studentEntry = students[spec.rollNumber];
    const job = jobs[spec.jobTitle];
    if (!studentEntry || !job) continue;
    const exists = await Application.findOne({ student: studentEntry.student._id, job: job._id });
    if (!exists) {
      const history = [
        {
          status: 'applied',
          changedBy: studentEntry.user._id,
          changedByRole: ROLES.STUDENT,
          note: 'Application submitted by student.',
          changedAt: new Date(Date.now() - 1000 * 60 * 60 * 48),
        },
      ];
      if (spec.status !== 'applied') {
        history.push({
          status: spec.status,
          changedBy: officerUser._id,
          changedByRole: ROLES.OFFICER,
          note: spec.note,
          changedAt: new Date(Date.now() - 1000 * 60 * 60 * 12),
        });
      }
      await Application.create({
        job: job._id,
        student: studentEntry.student._id,
        company: job.company,
        status: spec.status,
        appliedAt: new Date(Date.now() - 1000 * 60 * 60 * 48),
        resumeSnapshot: {
          originalFilename: studentEntry.student.resume.originalFilename,
          storedFilename: studentEntry.student.resume.storedFilename,
          uploadedAt: studentEntry.student.resume.uploadedAt,
        },
        statusHistory: history,
      });
    }
  }

  // 6. SQLite Drives & Activity Register
  const existingDriveCount = await getAsync('SELECT COUNT(*) AS count FROM drives');
  if (!existingDriveCount || existingDriveCount.count === 0) {
    const drivesToSeed = [
      [
        'Apex Cloud Technologies',
        'Apex Cloud Campus Recruitment Drive 2027',
        futureDate(10).toISOString().slice(0, 10),
        'Main Auditorium, Block A',
        'on-campus',
        12.5,
        'CSE, IT, AIML, DS, ECE',
        7.5,
        150,
        'scheduled',
        String(companies['Apex Cloud Technologies'].company._id),
        'Pre-placement talk at 9:30 AM followed by coding test.',
        String(officerUser._id),
      ],
      [
        'Finnovate Systems',
        'Finnovate Backend Hiring Sprint',
        futureDate(18).toISOString().slice(0, 10),
        'Innovation Lab 2 / Zoom',
        'hybrid',
        15.0,
        'CSE, IT, AIML',
        8.0,
        100,
        'scheduled',
        String(companies['Finnovate Systems'].company._id),
        'Bring updated printed resume and college ID card.',
        String(officerUser._id),
      ],
      [
        'NeuraAI Labs',
        'NeuraAI Applied ML Assessment',
        futureDate(25).toISOString().slice(0, 10),
        'Online Assessment Portal',
        'virtual',
        18.0,
        'CSE, AIML, DS, IT',
        8.5,
        80,
        'ongoing',
        String(companies['NeuraAI Labs'].company._id),
        'Two-part Python & ML evaluation round.',
        String(officerUser._id),
      ],
    ];

    for (const row of drivesToSeed) {
      const insertRes = await runAsync(
        `INSERT INTO drives (
          company_name, drive_title, drive_date, location, mode,
          package_lpa, eligible_branches, min_cgpa, max_slots,
          status, mongo_company_id, notes, created_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        row
      );

      await runAsync(
        `INSERT INTO activity (
          drive_id, actor_id, actor_role, actor_email,
          action_type, entity_type, entity_id, description
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          insertRes.lastID,
          String(officerUser._id),
          ROLES.OFFICER,
          officerUser.email,
          'DRIVE_SEEDED',
          'Drive',
          String(insertRes.lastID),
          `Initialized placement drive register entry: "${row[1]}" (${row[0]})`,
        ]
      );
    }
  }

  console.log('\n[Seed] Complete! Demo Accounts Ready:');
  console.log(`  Admin    : ${adminEmail} / ${adminPassword}`);
  console.log(`  Officer  : ${officerEmail} / ${officerPassword}`);
  console.log('  Company  : hr@apexcloud.demo / Company@123 (Approved)');
  console.log('  Company  : talent@finnovate.demo / Company@123 (Approved)');
  console.log('  Company  : campus@coremech.demo / Company@123 (Pending)');
  console.log('  Student  : aarav.cse@student.edu / Student@123 (Verified, 8.95 CGPA)');
  console.log('  Student  : karthik.mech@student.edu / Student@123 (Verified, 6.45 CGPA, 2 backlogs)');
  console.log('  Student  : sneha.cse@student.edu / Student@123 (Unverified)\n');

  if (closeConnections) {
    await Promise.allSettled([disconnectMongoDB(), closeSQLite()]);
  }
}

if (require.main === module) {
  seedDatabase({ closeConnections: true })
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('[SeedError]', err);
      process.exit(1);
    });
}

module.exports = { seedDatabase };
