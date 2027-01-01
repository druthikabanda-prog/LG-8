/**
 * Automated End-to-End API Smoke Test
 * Covers all 10 Backend Development syllabus modules:
 * - Auth & RBAC (register, duplicate email 409, role tampering 403, invalid login 401, invalid JWT 401, RBAC 403)
 * - MongoDB CRUD (Student, Company, Job, Application, unique index duplicate guard)
 * - Eligibility Checking (pass & multi-reason rejection)
 * - Multer PDF upload (magic bytes validation, spoofed PDF rejection, authorized download, unauthorized 403)
 * - SQLite CRUD (drives INSERT/SELECT/UPDATE/DELETE + activity LEFT JOIN)
 * - Reports summary & streamed CSV export
 *
 * Usage:
 *   Ensure backend is running at API_BASE (default http://localhost:5000/api) with seeded data,
 *   then run: npm run test:smoke
 *
 *   Or set IN_MEMORY_MONGO=true when running via test runner that supplies MongoMemoryServer.
 */
const assert = require('assert');
const http = require('http');

const BASE_URL = process.env.API_BASE || 'http://localhost:5000/api';

async function request(method, path, { token = null, body = null, rawFormData = null } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;

  let payload = undefined;
  if (rawFormData) {
    payload = rawFormData;
  } else if (body !== null && body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }

  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    body: payload,
  });

  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : await res.text();
  return { status: res.status, headers: res.headers, data };
}

async function runTests(overrideBaseUrl) {
  const base = overrideBaseUrl || BASE_URL;
  const req = async (method, path, opts = {}) => {
    const headers = {};
    if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
    let payload;
    if (opts.formData) {
      payload = opts.formData;
    } else if (opts.body !== undefined) {
      headers['Content-Type'] = 'application/json';
      payload = JSON.stringify(opts.body);
    }
    const res = await fetch(`${base}${path}`, { method, headers, body: payload });
    const ct = res.headers.get('content-type') || '';
    const data = ct.includes('application/json') ? await res.json() : await res.text();
    return { status: res.status, headers: res.headers, data };
  };

  let passed = 0;
  async function test(name, fn) {
    await fn();
    passed += 1;
    console.log(`  PASS  ${name}`);
  }

  console.log(`\nRunning API smoke tests against ${base}...\n`);

  // 1. Health check
  await test('GET /health reports both MongoDB and SQLite connected', async () => {
    const r = await req('GET', '/health');
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.data.databases.mongodb.connected, true);
    assert.strictEqual(r.data.databases.sqlite.connected, true);
  });

  // 2. Auth security checks
  await test('POST /auth/register blocks self-assigning admin role (403)', async () => {
    const r = await req('POST', '/auth/register', {
      body: {
        name: 'Tamper User',
        email: 'tamper@gmail.com',
        password: 'Password@123',
        role: 'admin',
        rollNumber: '252U1R9999',
        branch: 'CSE',
        cgpa: 9.1,
        passingYear: 2027,
      },
    });
    assert.strictEqual(r.status, 403);
  });

  await test('POST /auth/register rejects invalid name, non-Gmail, weak password, phone, CGPA', async () => {
    const badName = await req('POST', '/auth/register', {
      body: { name: 'John123', email: 'badname@gmail.com', password: 'Password@123', rollNumber: '252U1R8001', branch: 'CSE', cgpa: 8.5, passingYear: 2027 },
    });
    assert.strictEqual(badName.status, 400);
    assert.strictEqual(badName.data.message, 'Please enter a valid name using alphabets only.');

    const badEmail = await req('POST', '/auth/register', {
      body: { name: 'Valid Name', email: 'student@yahoo.com', password: 'Password@123', rollNumber: '252U1R8002', branch: 'CSE', cgpa: 8.5, passingYear: 2027 },
    });
    assert.strictEqual(badEmail.status, 400);
    assert.strictEqual(badEmail.data.message, 'Please enter a valid Gmail address ending with @gmail.com.');

    const weakPw = await req('POST', '/auth/register', {
      body: { name: 'Valid Name', email: 'weakpw@gmail.com', password: 'password123', rollNumber: '252U1R8003', branch: 'CSE', cgpa: 8.5, passingYear: 2027 },
    });
    assert.strictEqual(weakPw.status, 400);
    assert.strictEqual(weakPw.data.message, 'Please include an uppercase letter.');

    const badPhone = await req('POST', '/auth/register', {
      body: { name: 'Valid Name', email: 'badphone@gmail.com', password: 'Password@123', rollNumber: '252U1R8004', branch: 'CSE', cgpa: 8.5, passingYear: 2027, phone: '1234567890' },
    });
    assert.strictEqual(badPhone.status, 400);
    assert.strictEqual(badPhone.data.message, 'Please enter a valid 10-digit mobile number.');

    const badCgpa = await req('POST', '/auth/register', {
      body: { name: 'Valid Name', email: 'badcgpa@gmail.com', password: 'Password@123', rollNumber: '252U1R8005', branch: 'CSE', cgpa: 10.5, passingYear: 2027 },
    });
    assert.strictEqual(badCgpa.status, 400);
    assert.strictEqual(badCgpa.data.message, 'CGPA must be between 0 and 10.');
  });

  let newStudentToken = '';
  let newStudentId = '';
  const uniqueSuffix = Date.now().toString().slice(-5);
  await test('POST /auth/register creates new student (201)', async () => {
    const r = await req('POST', '/auth/register', {
      body: {
        name: 'Smoke Test Student',
        email: `smoke${uniqueSuffix}@gmail.com`,
        password: 'Password@123',
        rollNumber: `SMK${uniqueSuffix}`,
        branch: 'CSE',
        cgpa: 8.8,
        passingYear: 2027,
        activeBacklogs: 0,
        phone: '9876543210',
        skills: ['C++', 'C#', 'Node.js', 'React.js'],
      },
    });
    assert.strictEqual(r.status, 201);
    assert.ok(r.data.data.token);
    newStudentToken = r.data.data.token;
    newStudentId = r.data.data.profile._id;
  });

  await test('POST /auth/register rejects duplicate email (409)', async () => {
    const r = await req('POST', '/auth/register', {
      body: {
        name: 'Dup Student',
        email: `smoke${uniqueSuffix}@gmail.com`,
        password: 'Password@123',
        rollNumber: `DUP${uniqueSuffix}`,
        branch: 'CSE',
        cgpa: 8.0,
        passingYear: 2027,
      },
    });
    assert.strictEqual(r.status, 409);
  });

  await test('POST /auth/login rejects incorrect password (401)', async () => {
    const r = await req('POST', '/auth/login', {
      body: { email: 'admin@campus.edu', password: 'WrongPassword!' },
    });
    assert.strictEqual(r.status, 401);
  });

  await test('GET /students/me rejects invalid JWT (401)', async () => {
    const r = await req('GET', '/students/me', { token: 'invalid.token.value' });
    assert.strictEqual(r.status, 401);
  });

  // Login all 4 roles
  const adminLogin = await req('POST', '/auth/login', { body: { email: 'admin@campus.edu', password: 'Admin@12345' } });
  const officerLogin = await req('POST', '/auth/login', { body: { email: 'officer@campus.edu', password: 'Officer@12345' } });
  const companyLogin = await req('POST', '/auth/login', { body: { email: 'hr@apexcloud.demo', password: 'Company@123' } });
  const ineligibleStudentLogin = await req('POST', '/auth/login', { body: { email: 'karthik.mech@student.edu', password: 'Student@123' } });
  const pendingCompanyLogin = await req('POST', '/auth/login', { body: { email: 'campus@coremech.demo', password: 'Company@123' } });

  const adminToken = adminLogin.data.data.token;
  const officerToken = officerLogin.data.data.token;
  const companyToken = companyLogin.data.data.token;
  const ineligibleToken = ineligibleStudentLogin.data.data.token;
  const pendingCompanyToken = pendingCompanyLogin.data.data.token;

  await test('GET /admin/users denies student role (403)', async () => {
    const r = await req('GET', '/admin/users', { token: newStudentToken });
    assert.strictEqual(r.status, 403);
  });

  await test('Admin creates placement officer & toggles user status', async () => {
    const createRes = await req('POST', '/admin/officers', {
      token: adminToken,
      body: {
        name: 'Temp Officer',
        email: `officer_${uniqueSuffix}@campus.edu`,
        password: 'Password@123',
      },
    });
    assert.strictEqual(createRes.status, 201);
    const officerId = createRes.data.data._id;

    const deact = await req('PATCH', `/admin/users/${officerId}/status`, {
      token: adminToken,
      body: { isActive: false },
    });
    assert.strictEqual(deact.status, 200);
    assert.strictEqual(deact.data.data.isActive, false);
  });

  // 3. Resume Upload Security
  await test('POST /students/me/resume rejects spoofed non-PDF file (400)', async () => {
    const fd = new FormData();
    fd.append('resume', new Blob(['NOT_A_REAL_PDF_CONTENT'], { type: 'application/pdf' }), 'fake.pdf');
    const r = await req('POST', '/students/me/resume', { token: newStudentToken, formData: fd });
    assert.strictEqual(r.status, 400);
  });

  await test('POST /students/me/resume accepts valid PDF & allows owner download', async () => {
    const validPdfBytes = '%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\n%%EOF\n';
    const fd = new FormData();
    fd.append('resume', new Blob([validPdfBytes], { type: 'application/pdf' }), 'resume.pdf');
    const up = await req('POST', '/students/me/resume', { token: newStudentToken, formData: fd });
    assert.strictEqual(up.status, 200);

    const dl = await req('GET', '/students/me/resume', { token: newStudentToken });
    assert.strictEqual(dl.status, 200);
    assert.ok(dl.headers.get('content-type').includes('application/pdf'));
  });

  await test('GET /students/:id/resume blocks unauthorized student (403)', async () => {
    const r = await req('GET', `/students/${newStudentId}/resume`, { token: ineligibleToken });
    assert.strictEqual(r.status, 403);
  });

  // 4. Company & Job approval flow
  await test('Pending company cannot post jobs (403)', async () => {
    const r = await req('POST', '/jobs', {
      token: pendingCompanyToken,
      body: {
        title: 'Blocked Job Posting',
        description: 'Should be rejected because company is not approved yet.',
        location: 'Chennai',
        packageLpa: 9.0,
        deadline: '2027-08-15',
        eligibility: { minCgpa: 7.0, maxActiveBacklogs: 0, eligibleBranches: ['MECH'] },
      },
    });
    assert.strictEqual(r.status, 403);
  });

  let createdJobId = '';
  await test('Approved company posts job & officer approves it', async () => {
    const postRes = await req('POST', '/jobs', {
      token: companyToken,
      body: {
        title: `Smoke Backend Role ${uniqueSuffix}`,
        description: 'Smoke test backend engineering opening with strict eligibility rules.',
        location: 'Bengaluru',
        workMode: 'hybrid',
        jobType: 'full-time',
        packageLpa: 13.5,
        openings: 2,
        deadline: '2027-08-30',
        skillsRequired: ['Node.js', 'Express'],
        eligibility: {
          minCgpa: 7.5,
          maxActiveBacklogs: 0,
          eligibleBranches: ['CSE', 'IT'],
          passingYears: [2027],
          requireVerifiedProfile: true,
        },
      },
    });
    assert.strictEqual(postRes.status, 201);
    assert.strictEqual(postRes.data.data.status, 'pending');
    createdJobId = postRes.data.data._id;

    const appRes = await req('PATCH', `/jobs/${createdJobId}/approve`, {
      token: officerToken,
      body: { status: 'approved', notes: 'Approved in smoke test.' },
    });
    assert.strictEqual(appRes.status, 200);
    assert.strictEqual(appRes.data.data.isApproved, true);
  });

  // 5. Eligibility Rejection + Verification + Successful Apply + Duplicate Prevention
  await test('Ineligible student receives all failure reasons (400)', async () => {
    const r = await req('POST', `/jobs/${createdJobId}/apply`, { token: ineligibleToken });
    assert.strictEqual(r.status, 400);
    assert.ok(r.data.eligibilityCheck.reasons.length >= 3); // CGPA, backlogs, branch
  });

  await test('Unverified student is rejected until officer verifies profile', async () => {
    const before = await req('POST', `/jobs/${createdJobId}/apply`, { token: newStudentToken });
    assert.strictEqual(before.status, 400);

    const ver = await req('PATCH', `/students/${newStudentId}/verify`, {
      token: officerToken,
      body: { isVerified: true, notes: 'Verified for smoke test.' },
    });
    assert.strictEqual(ver.status, 200);
  });

  let createdAppId = '';
  await test('Verified eligible student applies (201) & duplicate is blocked (409)', async () => {
    const apply1 = await req('POST', `/jobs/${createdJobId}/apply`, {
      token: newStudentToken,
      body: { coverNote: 'Passionate about REST APIs.' },
    });
    assert.strictEqual(apply1.status, 201);
    createdAppId = apply1.data.data._id;

    const apply2 = await req('POST', `/jobs/${createdJobId}/apply`, { token: newStudentToken });
    assert.strictEqual(apply2.status, 409);
  });

  await test('Owning company downloads applicant resume & updates status to selected', async () => {
    const dl = await req('GET', `/applications/${createdAppId}/resume`, { token: companyToken });
    assert.strictEqual(dl.status, 200);

    const upd = await req('PATCH', `/applications/${createdAppId}/status`, {
      token: companyToken,
      body: { status: 'selected', note: 'Cleared all rounds.' },
    });
    assert.strictEqual(upd.status, 200);
    assert.strictEqual(upd.data.data.status, 'selected');
    assert.strictEqual(upd.data.data.statusHistory.length, 2);
  });

  await test('Unrelated company cannot update another company application (403)', async () => {
    const finLogin = await req('POST', '/auth/login', { body: { email: 'talent@finnovate.demo', password: 'Company@123' } });
    const r = await req('PATCH', `/applications/${createdAppId}/status`, {
      token: finLogin.data.data.token,
      body: { status: 'rejected' },
    });
    assert.strictEqual(r.status, 403);
  });

  // 6. SQLite CRUD + JOIN
  await test('SQLite /drives full CRUD + LEFT JOIN activity logs', async () => {
    const create = await req('POST', '/drives', {
      token: officerToken,
      body: {
        company_name: 'SQLite Test Corp',
        drive_title: 'Smoke Drive 2027',
        drive_date: '2027-03-15',
        location: 'Block C Lab',
        mode: 'on-campus',
        package_lpa: 10.5,
        eligible_branches: 'CSE, IT',
        min_cgpa: 7.0,
        max_slots: 60,
        status: 'scheduled',
      },
    });
    assert.strictEqual(create.status, 201);
    const driveId = create.data.data.id;

    const publicRead = await req('GET', `/drives/${driveId}`);
    assert.strictEqual(publicRead.status, 200);
    assert.strictEqual(publicRead.data.data.company_name, 'SQLite Test Corp');
    assert.strictEqual(publicRead.data.data.activities, undefined);
    assert.strictEqual(publicRead.data.data.created_by, undefined);

    const read = await req('GET', `/drives/${driveId}`, { token: officerToken });
    assert.strictEqual(read.status, 200);
    assert.strictEqual(read.data.data.company_name, 'SQLite Test Corp');
    assert.ok(read.data.data.activities.length >= 1);

    const upd = await req('PUT', `/drives/${driveId}`, {
      token: officerToken,
      body: { status: 'completed', notes: 'Completed successfully.' },
    });
    assert.strictEqual(upd.status, 200);
    assert.strictEqual(upd.data.data.status, 'completed');

    const logs = await req('GET', `/drives/activity/logs?driveId=${driveId}`, { token: officerToken });
    assert.strictEqual(logs.status, 200);
    assert.ok(logs.data.data.length >= 2);

    const del = await req('DELETE', `/drives/${driveId}`, { token: officerToken });
    assert.strictEqual(del.status, 200);
  });

  // 7. Reports & Streamed CSV Export
  await test('GET /reports/summary & streamed CSV export return valid data', async () => {
    const sum = await req('GET', '/reports/summary', { token: officerToken });
    assert.strictEqual(sum.status, 200);
    assert.ok(sum.data.data.overview.totalStudents >= 6);
    assert.ok(sum.data.data.branchWise.length >= 1);
    assert.ok(sum.data.data.companyWise.length >= 1);

    const csv = await req('GET', '/reports/export?status=selected', { token: officerToken });
    assert.strictEqual(csv.status, 200);
    assert.ok(csv.headers.get('content-type').includes('text/csv'));
    assert.ok(csv.data.includes('Roll Number'));
    assert.ok(csv.data.includes(`SMK${uniqueSuffix}`));
  });

  // 8. Regression checks for security hardening & bugfixes
  await test('GET /reports/public-overview returns lightweight counters', async () => {
    const r = await req('GET', '/reports/public-overview');
    assert.strictEqual(r.status, 200);
    assert.strictEqual(typeof r.data.data.totalStudents, 'number');
    assert.strictEqual(typeof r.data.data.approvedCompanies, 'number');
    assert.strictEqual(typeof r.data.data.approvedJobs, 'number');
    assert.strictEqual(typeof r.data.data.totalDrives, 'number');
  });

  await test('GET /drives strips internal fields (created_by, notes) for public callers', async () => {
    const r = await req('GET', '/drives');
    assert.strictEqual(r.status, 200);
    if (r.data.data.length > 0) {
      assert.strictEqual(r.data.data[0].created_by, undefined);
      assert.strictEqual(r.data.data[0].notes, undefined);
    }
  });

  await test('GET /drives/activity/logs rejects non-numeric driveId (400)', async () => {
    const r = await req('GET', '/drives/activity/logs?driveId=invalid', { token: officerToken });
    assert.strictEqual(r.status, 400);
  });

  await test('PUT /jobs/:id blocks resubmit:false bypass on approved job', async () => {
    const upd = await req('PUT', `/jobs/${createdJobId}`, {
      token: companyToken,
      body: { packageLpa: 99, resubmit: false },
    });
    assert.strictEqual(upd.status, 200);
    assert.strictEqual(upd.data.data.status, 'pending');
    assert.strictEqual(upd.data.data.isApproved, false);
  });

  await test('Historical application resume snapshot survives student re-upload', async () => {
    const newPdfBytes = '%PDF-1.4\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n%%EOF\n';
    const fd = new FormData();
    fd.append('resume', new Blob([newPdfBytes], { type: 'application/pdf' }), 'resume_v2.pdf');
    const up = await req('POST', '/students/me/resume', { token: newStudentToken, formData: fd });
    assert.strictEqual(up.status, 200);

    const oldDl = await req('GET', `/applications/${createdAppId}/resume`, { token: companyToken });
    assert.strictEqual(oldDl.status, 200);
    assert.ok(oldDl.headers.get('content-type').includes('application/pdf'));
  });

  await test('GET /jobs?eligibleOnly=true returns accurate pagination metadata', async () => {
    const r = await req('GET', '/jobs?eligibleOnly=true&page=1&limit=1', { token: newStudentToken });
    assert.strictEqual(r.status, 200);
    assert.ok(r.data.data.length <= 1);
    assert.strictEqual(r.data.meta.page, 1);
  });

  // 9. Update password & logout revocation last (after officer/student checks finish)
  await test('POST /auth/change-password rotates JWT and invalidates old token', async () => {
    const oldToken = newStudentToken;
    const ch = await req('POST', '/auth/change-password', {
      token: oldToken,
      body: { currentPassword: 'Password@123', newPassword: 'NewPassword@456' },
    });
    assert.strictEqual(ch.status, 200);
    assert.ok(ch.data.data.token);

    const afterOld = await req('GET', '/auth/me', { token: oldToken });
    assert.strictEqual(afterOld.status, 401);

    const afterNew = await req('GET', '/auth/me', { token: ch.data.data.token });
    assert.strictEqual(afterNew.status, 200);

    const lo = await req('POST', '/auth/logout', { token: ch.data.data.token });
    assert.strictEqual(lo.status, 200);
    const afterLogout = await req('GET', '/auth/me', { token: ch.data.data.token });
    assert.strictEqual(afterLogout.status, 401);
  });

  await test('Student can withdraw an applied application', async () => {
    const rohanLogin = await req('POST', '/auth/login', { body: { email: 'rohan.ece@student.edu', password: 'Student@123' } });
    const rohanToken = rohanLogin.data.data.token;
    const myApps = await req('GET', '/applications/my', { token: rohanToken });
    const applied = (myApps.data.data || []).find((a) => a.status === 'applied');
    assert.ok(applied, 'Expected seeded applied application for Rohan');
    const wd = await req('PATCH', `/applications/${applied._id}/withdraw`, { token: rohanToken });
    assert.strictEqual(wd.status, 200);
  });

  console.log(`\nALL ${passed} SMOKE TESTS PASSED!\n`);
}

if (require.main === module) {
  runTests().catch((err) => {
    console.error('\nTEST FAILED:', err);
    process.exit(1);
  });
}

module.exports = { runTests };
