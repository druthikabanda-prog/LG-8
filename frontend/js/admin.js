(async function initAdminDashboard() {
  window.UI.initStaticIcons();
  window.Auth.setupDashboardShell();
  const session = await window.Auth.requireRole('admin');
  if (!session) return;

  const content = document.getElementById('content-area');
  const pageTitle = document.getElementById('page-title');
  const navButtons = document.querySelectorAll('.nav-item[data-section]');

  document.getElementById('export-csv-btn').addEventListener('click', async () => {
    try {
      await window.API.downloadFile('/reports/export?status=selected', 'placement_selected_candidates.csv');
      window.UI.toast('Selected candidates CSV exported.', 'success');
    } catch (err) {
      window.UI.toast(err.message, 'error');
    }
  });

  const titles = {
    overview: 'Executive Overview',
    users: 'Users & Officer Provisioning',
    students: 'Students Directory',
    companies: 'Companies Directory',
    jobs: 'Job Postings Governance',
    offers: 'Placement Offers Monitor',
    drives: 'Drives & Audit Trail',
    reports: 'Placement Analytics & Reports',
  };

  function setSection(section) {
    const valid = titles[section] ? section : 'overview';
    if (window.location.hash !== `#${valid}`) {
      history.replaceState(null, '', `#${valid}`);
    }
    navButtons.forEach((b) => b.classList.toggle('active', b.dataset.section === valid));
    pageTitle.textContent = titles[valid];
    document.getElementById('sidebar').classList.remove('open');
    document.getElementById('sidebar-backdrop').classList.remove('open');

    if (valid === 'overview') renderOverview();
    else if (valid === 'users') renderUsers();
    else if (valid === 'students') renderStudents();
    else if (valid === 'companies') renderCompanies();
    else if (valid === 'jobs') renderJobs();
    else if (valid === 'offers') renderOffers();
    else if (valid === 'drives') renderDrives();
    else if (valid === 'reports') renderReports();
  }

  navButtons.forEach((btn) => btn.addEventListener('click', () => setSection(btn.dataset.section)));

  async function renderOverview() {
    content.innerHTML = window.UI.loadingHtml('Loading system statistics...');
    try {
      const res = await window.API.request('/admin/stats');
      const { overview, statusBreakdown, branchWise, companyWise, roleBreakdown } = res.data;

      const pendingStudents = Math.max(0, (overview.totalStudents || 0) - (overview.verifiedStudents || 0));
      content.innerHTML = `
        ${pendingStudents > 0 || (overview.pendingCompanies || 0) > 0
          ? `<div class="alert alert-warning" style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:0.75rem;">
              <div><strong>Pending Verification Requests:</strong> ${pendingStudents} unverified student(s) &middot; ${overview.pendingCompanies || 0} pending company registration(s).</div>
              <div style="display:flex;gap:0.5rem;">
                ${pendingStudents > 0 ? `<button type="button" class="btn btn-outline btn-sm" id="ad-jump-st">Review Students</button>` : ''}
                ${(overview.pendingCompanies || 0) > 0 ? `<button type="button" class="btn btn-outline btn-sm" id="ad-jump-co">Review Companies</button>` : ''}
              </div>
            </div>`
          : ''}
        <div class="kpi-grid">
          <div class="kpi-card">
            <div class="kpi-label">Registered Students</div>
            <div class="kpi-value">${overview.totalStudents}</div>
            <div class="kpi-sub">${overview.verifiedStudents} verified records</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Recruiting Companies</div>
            <div class="kpi-value">${overview.totalCompanies}</div>
            <div class="kpi-sub">${overview.approvedCompanies} approved &middot; ${overview.pendingCompanies} pending</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Approved Job Roles</div>
            <div class="kpi-value">${overview.approvedJobs}</div>
            <div class="kpi-sub">${overview.pendingJobs} awaiting approval</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Placed Students</div>
            <div class="kpi-value">${overview.selectedStudents}</div>
            <div class="kpi-sub">${overview.placementRate}% rate &middot; High ${overview.highestPackageLpa} LPA</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Interviews Scheduled</div>
            <div class="kpi-value">${overview.interviewsScheduled || 0}</div>
            <div class="kpi-sub">${overview.interviewsPassed || 0} passed</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Offers Issued</div>
            <div class="kpi-value">${overview.totalOffersIssued || 0}</div>
            <div class="kpi-sub">${overview.offersSent || 0} sent &middot; awaiting reply</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Offers Accepted</div>
            <div class="kpi-value text-positive">${overview.offersAccepted || 0}</div>
            <div class="kpi-sub">confirmed acceptances</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Total Applications</div>
            <div class="kpi-value">${overview.totalApplications || 0}</div>
            <div class="kpi-sub">${overview.totalDrives || 0} scheduled drives</div>
          </div>
        </div>

        <div class="chart-grid">
          <section class="panel">
            <div class="panel-header"><h2>Branch Placement Rate</h2></div>
            <div class="panel-body" id="admin-branch-chart"></div>
          </section>
          <section class="panel">
            <div class="panel-header"><h2>Application Distribution</h2></div>
            <div class="panel-body" id="admin-donut-chart"></div>
          </section>
        </div>

        <section class="panel">
          <div class="panel-header"><h2>Account Role Breakdown</h2></div>
          <div class="panel-body">
            <div class="role-grid">
              ${['admin', 'officer', 'company', 'student']
                .map((r) => {
                  const info = roleBreakdown?.[r] || { total: 0, active: 0 };
                  return `<div class="role-stat-box">
                    ${window.UI.statusBadge(r)}
                    <div class="role-stat-num">${info.total}</div>
                    <div class="cell-sub">${info.active} active account(s)</div>
                  </div>`;
                })
                .join('')}
            </div>
          </div>
        </section>

        <section class="panel">
          <div class="panel-header"><h2>Company Recruitment Ledger</h2></div>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Company</th>
                  <th>Industry</th>
                  <th>Status</th>
                  <th class="text-right">Jobs</th>
                  <th class="text-right">Applications</th>
                  <th class="text-right">Selected</th>
                  <th class="text-right">Max Package</th>
                </tr>
              </thead>
              <tbody>
                ${(companyWise || []).length
                  ? companyWise
                      .map(
                        (c) => `<tr>
                          <td class="cell-strong">${window.UI.esc(c.companyName)}</td>
                          <td>${window.UI.esc(c.industry)}</td>
                          <td>${window.UI.statusBadge(c.approvalStatus)}</td>
                          <td class="text-right tabular">${c.approvedJobs}/${c.totalJobs}</td>
                          <td class="text-right tabular">${c.totalApplications}</td>
                          <td class="text-right tabular cell-strong text-positive">${c.selectedCount}</td>
                          <td class="text-right tabular">${c.maxPackageLpa ? `${c.maxPackageLpa} LPA` : '&mdash;'}</td>
                        </tr>`
                      )
                      .join('')
                  : `<tr><td colspan="7">${window.UI.emptyHtml('No companies registered')}</td></tr>`}
              </tbody>
            </table>
          </div>
        </section>
      `;

      window.UI.renderBranchBarChart(document.getElementById('admin-branch-chart'), branchWise);
      window.UI.renderStatusDonut(document.getElementById('admin-donut-chart'), statusBreakdown);
      const jumpSt = document.getElementById('ad-jump-st');
      if (jumpSt) jumpSt.addEventListener('click', () => { navButtons.forEach((b) => b.classList.toggle('active', b.dataset.section === 'students')); pageTitle.textContent = titles.students; renderStudents(1, '', '', 'pending'); });
      const jumpCo = document.getElementById('ad-jump-co');
      if (jumpCo) jumpCo.addEventListener('click', () => { navButtons.forEach((b) => b.classList.toggle('active', b.dataset.section === 'companies')); pageTitle.textContent = titles.companies; renderCompanies(1, '', 'pending'); });
    } catch (err) {
      content.innerHTML = `<div class="alert alert-danger">${window.UI.esc(err.message)}</div>`;
    }
  }

  async function renderUsers(page = 1, role = '', search = '', isActive = '') {
    content.innerHTML = `
      <section class="panel">
        <div class="panel-header">
          <h2>User &amp; Role Management</h2>
          <button type="button" class="btn btn-primary btn-sm" id="add-officer-btn">Provision Officer</button>
        </div>
        <div class="panel-body">
          <div class="filter-bar">
            <input id="user-search" class="form-control search-input" placeholder="Search by name or email..." value="${window.UI.esc(search)}" />
            <select id="user-role" class="form-control" aria-label="Filter by role">
              <option value="">All Roles</option>
              <option value="admin" ${role === 'admin' ? 'selected' : ''}>Admin</option>
              <option value="officer" ${role === 'officer' ? 'selected' : ''}>Officer</option>
              <option value="company" ${role === 'company' ? 'selected' : ''}>Company</option>
              <option value="student" ${role === 'student' ? 'selected' : ''}>Student</option>
            </select>
            <select id="user-active" class="form-control" aria-label="Filter by account status">
              <option value="">All Statuses</option>
              <option value="true" ${isActive === 'true' ? 'selected' : ''}>Active</option>
              <option value="false" ${isActive === 'false' ? 'selected' : ''}>Inactive</option>
            </select>
            <button type="button" class="btn btn-outline btn-sm" id="user-filter-btn">Apply</button>
          </div>
          <div id="users-table-wrap">${window.UI.loadingHtml('Fetching accounts...')}</div>
        </div>
        <div class="pagination" id="users-pagination"></div>
      </section>
    `;

    document.getElementById('add-officer-btn').addEventListener('click', openCreateOfficerModal);
    document.getElementById('user-filter-btn').addEventListener('click', () => {
      renderUsers(
        1,
        document.getElementById('user-role').value,
        document.getElementById('user-search').value.trim(),
        document.getElementById('user-active').value
      );
    });

    try {
      const qs = new URLSearchParams({ page, limit: 15 });
      if (role) qs.set('role', role);
      if (search) qs.set('search', search);
      if (isActive) qs.set('isActive', isActive);
      const res = await window.API.request(`/admin/users?${qs}`);
      const users = res.data || [];
      const wrap = document.getElementById('users-table-wrap');
      const pager = document.getElementById('users-pagination');

      if (!users.length) {
        wrap.innerHTML = window.UI.emptyHtml('No accounts matched', 'Adjust your search or filter selections.');
        window.UI.clearPagination(pager);
        return;
      }

      wrap.innerHTML = `
        <div class="table-wrap">
          <table>
            <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th>Last Sign-In</th><th>Action</th></tr></thead>
            <tbody>
              ${users
                .map(
                  (u) => `<tr>
                    <td class="cell-strong">${window.UI.esc(u.name)}</td>
                    <td>${window.UI.esc(u.email)}</td>
                    <td>${window.UI.statusBadge(u.role)}</td>
                    <td>${window.UI.statusBadge(u.isActive ? 'active' : 'inactive')}</td>
                    <td class="tabular nowrap">${u.lastLoginAt ? window.UI.formatDateTime(u.lastLoginAt) : 'Never'}</td>
                    <td>
                      ${u._id === session.user._id
                        ? '<span class="cell-sub">Current Account</span>'
                        : `<button type="button" class="btn btn-sm ${u.isActive ? 'btn-danger' : 'btn-success'}" data-toggle-user="${u._id}" data-name="${window.UI.esc(u.email)}" data-next="${!u.isActive}">
                            ${u.isActive ? 'Deactivate' : 'Activate'}
                          </button>`}
                    </td>
                  </tr>`
                )
                .join('')}
            </tbody>
          </table>
        </div>
      `;

      wrap.querySelectorAll('button[data-toggle-user]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const nextState = btn.dataset.next === 'true';
          window.UI.confirmModal({
            title: `${nextState ? 'Activate' : 'Deactivate'} Account`,
            message: `Confirm ${nextState ? 'reactivation' : 'deactivation'} for ${btn.dataset.name}.`,
            confirmLabel: nextState ? 'Activate' : 'Deactivate',
            danger: !nextState,
            onConfirm: async () => {
              await window.API.request(`/admin/users/${btn.dataset.toggleUser}/status`, {
                method: 'PATCH',
                body: { isActive: nextState },
              });
              window.UI.toast(`Account ${nextState ? 'activated' : 'deactivated'}.`, 'success');
              renderUsers(page, role, search, isActive);
            },
          });
        });
      });

      window.UI.renderPagination(pager, res.meta, (p) => renderUsers(p, role, search, isActive));
    } catch (err) {
      document.getElementById('users-table-wrap').innerHTML = `<div class="alert alert-danger">${window.UI.esc(err.message)}</div>`;
    }
  }

  function openCreateOfficerModal() {
    window.UI.openModal({
      title: 'Provision Placement Officer',
      size: 'sm',
      bodyHtml: `
        <form id="create-officer-form">
          <div class="form-group"><label for="of-name">Full Name *</label><input id="of-name" name="name" class="form-control" required placeholder="Official full name" /></div>
          <div class="form-group"><label for="of-email">Institutional Email *</label><input id="of-email" name="email" type="email" class="form-control" required placeholder="officer@institution.edu" /></div>
          <div class="form-group"><label for="of-pw">Initial Password *</label><input id="of-pw" name="password" type="password" class="form-control" required minlength="8" placeholder="8+ chars, letter &amp; number" /></div>
          <button type="submit" class="btn btn-primary" style="width:100%;">Create Officer Account</button>
        </form>
      `,
      onMount(backdrop) {
        backdrop.querySelector('#create-officer-form').addEventListener('submit', async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          try {
            await window.API.request('/admin/officers', {
              method: 'POST',
              body: {
                name: fd.get('name').trim(),
                email: fd.get('email').trim(),
                password: fd.get('password'),
              },
            });
            window.UI.closeModal();
            window.UI.toast('Placement Officer account created.', 'success');
            renderUsers();
          } catch (err) {
            window.UI.toast(err.message, 'error');
          }
        });
      },
    });
  }

  function companyStatusLabel(st) {
    if (st === 'approved') return 'Verified';
    if (st === 'rejected') return 'Rejected';
    return 'Pending';
  }

  function openVerifyNoteModal({ title, description, confirmLabel, danger = false, onSubmit }) {
    window.UI.openModal({
      title,
      size: 'sm',
      bodyHtml: `
        <p style="margin:0 0 1rem;color:var(--text-secondary);font-size:0.88rem;">${window.UI.esc(description)}</p>
        <form id="ad-note-form">
          <div class="form-group">
            <label for="ad-action-note">Review Note (optional)</label>
            <textarea id="ad-action-note" class="form-control" placeholder="Add context for the audit log and applicant..."></textarea>
          </div>
          <div style="display:flex;justify-content:flex-end;gap:0.6rem;">
            <button type="button" class="btn btn-outline btn-sm" id="ad-note-cancel">Cancel</button>
            <button type="submit" class="btn ${danger ? 'btn-danger-solid' : 'btn-primary'} btn-sm">${window.UI.esc(confirmLabel)}</button>
          </div>
        </form>
      `,
      onMount(bd) {
        bd.querySelector('#ad-note-cancel').addEventListener('click', window.UI.closeModal);
        bd.querySelector('#ad-note-form').addEventListener('submit', async (e) => {
          e.preventDefault();
          const btn = e.target.querySelector('button[type="submit"]');
          btn.disabled = true;
          try {
            const notes = bd.querySelector('#ad-action-note').value.trim();
            await onSubmit(notes);
            window.UI.closeModal();
          } catch (err) {
            btn.disabled = false;
            window.UI.toast(err.message, 'error');
          }
        });
      },
    });
  }

  function openStudentDetailsModal(s) {
    const interns = Array.isArray(s.internships) ? s.internships : [];
    window.UI.openModal({
      title: `${s.user?.name || 'Student'} — ${s.rollNumber}`,
      bodyHtml: `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:0.75rem;margin-bottom:1rem;flex-wrap:wrap;">
          <div>
            <div class="cell-strong">${window.UI.esc(s.branch)} &middot; Batch ${s.passingYear}</div>
            <div class="cell-sub">${window.UI.esc(s.user?.email || '')}${s.phone ? ` &middot; ${window.UI.esc(s.phone)}` : ''}</div>
          </div>
          ${window.UI.statusBadge(s.verificationStatus || (s.isVerified ? 'verified' : 'pending'))}
        </div>
        <div class="kpi-grid" style="grid-template-columns:repeat(3,1fr);margin-bottom:1rem;">
          <div class="kpi-card" style="padding:0.85rem;"><div class="kpi-label">CGPA</div><div class="kpi-value" style="font-size:1.35rem;">${Number(s.cgpa).toFixed(2)}</div></div>
          <div class="kpi-card" style="padding:0.85rem;"><div class="kpi-label">Backlogs</div><div class="kpi-value" style="font-size:1.35rem;">${s.activeBacklogs ?? 0}</div></div>
          <div class="kpi-card" style="padding:0.85rem;"><div class="kpi-label">Profile</div><div class="kpi-value" style="font-size:1.35rem;">${s.profileCompletion ?? 0}%</div></div>
        </div>
        ${s.collegeName ? `<p style="margin:0 0 0.45rem;font-size:0.86rem;"><strong>College:</strong> ${window.UI.esc(s.collegeName)}</p>` : ''}
        ${s.class12School ? `<p style="margin:0 0 0.45rem;font-size:0.86rem;"><strong>Class XII:</strong> ${window.UI.esc(s.class12School)} ${s.class12Board ? `(${window.UI.esc(s.class12Board)})` : ''} ${s.class12Score ? `&middot; ${window.UI.esc(s.class12Score)}` : ''}</p>` : ''}
        ${s.class10School ? `<p style="margin:0 0 0.45rem;font-size:0.86rem;"><strong>Class X:</strong> ${window.UI.esc(s.class10School)} ${s.class10Board ? `(${window.UI.esc(s.class10Board)})` : ''} ${s.class10Score ? `&middot; ${window.UI.esc(s.class10Score)}` : ''}</p>` : ''}
        ${(s.skills || []).length ? `<div class="chip-list" style="margin:0.75rem 0;">${s.skills.map((sk) => `<span class="chip">${window.UI.esc(sk)}</span>`).join('')}</div>` : ''}
        ${interns.length ? `<div style="margin-top:0.75rem;"><div class="kpi-label">Internships</div>${interns.map((i) => `<div class="cell-sub" style="margin-top:0.25rem;"><strong>${window.UI.esc(i.role)}</strong> — ${window.UI.esc(i.company)} ${i.duration ? `(${window.UI.esc(i.duration)})` : ''}</div>`).join('')}</div>` : ''}
        ${s.verificationNotes ? `<div class="alert alert-info" style="margin-top:0.85rem;font-size:0.83rem;"><strong>Verification Note:</strong> ${window.UI.esc(s.verificationNotes)}</div>` : ''}
      `,
      footerHtml: `<button type="button" class="btn btn-outline btn-sm" id="st-det-close">Close</button>${s.hasResume ? `<button type="button" class="btn btn-primary btn-sm" id="st-det-dl">Download Resume PDF</button>` : ''}`,
      onMount(bd) {
        bd.querySelector('#st-det-close').addEventListener('click', window.UI.closeModal);
        const dl = bd.querySelector('#st-det-dl');
        if (dl) dl.addEventListener('click', () => window.API.downloadFile(`/students/${s._id}/resume`, `${s.rollNumber}_resume.pdf`).catch((e) => window.UI.toast(e.message, 'error')));
      },
    });
  }

  function openCompanyDetailsModal(c) {
    window.UI.openModal({
      title: c.companyName,
      bodyHtml: `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:0.75rem;margin-bottom:1rem;flex-wrap:wrap;">
          <div>
            <div class="cell-strong">${window.UI.esc(c.industry)} &middot; ${window.UI.esc(c.location)}</div>
            <div class="cell-sub">${window.UI.esc(c.user?.email || '')}</div>
          </div>
          ${window.UI.statusBadge(c.approvalStatus, companyStatusLabel(c.approvalStatus))}
        </div>
        <p style="margin:0 0 0.5rem;font-size:0.86rem;"><strong>HR Contact:</strong> ${window.UI.esc(c.hrName || c.user?.name || '—')} ${c.hrPhone ? `&middot; ${window.UI.esc(c.hrPhone)}` : ''}</p>
        ${c.website ? `<p style="margin:0 0 0.5rem;font-size:0.86rem;"><strong>Website:</strong> <a class="btn-link" href="${window.UI.esc(c.website)}" target="_blank" rel="noopener noreferrer">${window.UI.esc(c.website)}</a></p>` : ''}
        ${c.description ? `<p style="margin:0.65rem 0;font-size:0.88rem;color:var(--text-secondary);line-height:1.6;">${window.UI.esc(c.description)}</p>` : ''}
        ${c.approvalNotes ? `<div class="alert alert-info" style="font-size:0.83rem;"><strong>Review Note:</strong> ${window.UI.esc(c.approvalNotes)}</div>` : ''}
      `,
      footerHtml: `<button type="button" class="btn btn-outline btn-sm" id="co-det-close">Close</button>`,
      onMount(bd) { bd.querySelector('#co-det-close').addEventListener('click', window.UI.closeModal); },
    });
  }

  async function renderStudents(page = 1, search = '', branch = '', verificationStatus = '') {
    content.innerHTML = `
      <section class="panel">
        <div class="panel-header"><h2>Registered Students</h2></div>
        <div class="panel-body">
          <div class="filter-bar">
            <input id="st-search" class="form-control search-input" placeholder="Search name, roll number, skills..." value="${window.UI.esc(search)}" />
            <select id="st-branch" class="form-control" aria-label="Filter by branch">
              <option value="">All Branches</option>
              ${['CSE', 'IT', 'ECE', 'EEE', 'MECH', 'CIVIL', 'AIML', 'DS', 'CHEM', 'OTHER']
                .map((b) => `<option value="${b}" ${branch === b ? 'selected' : ''}>${b}</option>`)
                .join('')}
            </select>
            <select id="st-ver" class="form-control" aria-label="Filter by verification">
              <option value="">All Verification States</option>
              <option value="pending" ${verificationStatus === 'pending' ? 'selected' : ''}>Pending</option>
              <option value="unverified" ${verificationStatus === 'unverified' ? 'selected' : ''}>Unverified</option>
              <option value="verified" ${verificationStatus === 'verified' ? 'selected' : ''}>Verified</option>
              <option value="rejected" ${verificationStatus === 'rejected' ? 'selected' : ''}>Rejected</option>
            </select>
            <button type="button" class="btn btn-outline btn-sm" id="st-apply">Filter</button>
          </div>
          <div id="st-wrap">${window.UI.loadingHtml()}</div>
        </div>
        <div class="pagination" id="st-pagination"></div>
      </section>
    `;

    document.getElementById('st-apply').addEventListener('click', () => {
      renderStudents(
        1,
        document.getElementById('st-search').value.trim(),
        document.getElementById('st-branch').value,
        document.getElementById('st-ver').value
      );
    });

    try {
      const qs = new URLSearchParams({ page, limit: 15, sort: 'isVerified,-cgpa' });
      if (search) qs.set('search', search);
      if (branch) qs.set('branch', branch);
      if (verificationStatus) qs.set('verificationStatus', verificationStatus);
      const res = await window.API.request(`/students?${qs}`);
      const students = res.data || [];
      const wrap = document.getElementById('st-wrap');
      const pager = document.getElementById('st-pagination');

      if (!students.length) {
        wrap.innerHTML = window.UI.emptyHtml('No students found');
        window.UI.clearPagination(pager);
        return;
      }

      wrap.innerHTML = `
        <div class="table-wrap">
          <table>
            <thead><tr><th>Roll No</th><th>Student</th><th>Branch / Year</th><th class="text-right">CGPA</th><th class="text-right">Backlogs</th><th>Verification</th><th>Resume</th><th>Action</th></tr></thead>
            <tbody>
              ${students
                .map((s) => {
                  const vs = s.verificationStatus || (s.isVerified ? 'verified' : 'pending');
                  return `<tr>
                    <td class="cell-strong tabular">${window.UI.esc(s.rollNumber)}</td>
                    <td><div class="cell-strong">${window.UI.esc(s.user?.name || '—')}</div><div class="cell-sub">${window.UI.esc(s.user?.email || '')}</div></td>
                    <td class="tabular">${window.UI.esc(s.branch)} (${s.passingYear})</td>
                    <td class="text-right tabular cell-strong">${Number(s.cgpa).toFixed(2)}</td>
                    <td class="text-right tabular">${s.activeBacklogs}</td>
                    <td>${window.UI.statusBadge(vs)}</td>
                    <td>${s.hasResume ? `<button type="button" class="btn btn-sm btn-outline" data-dl-resume="${s._id}" data-roll="${window.UI.esc(s.rollNumber)}">PDF</button>` : '<span class="cell-sub">None</span>'}</td>
                    <td>
                      <div class="table-actions">
                        <button type="button" class="btn btn-sm btn-outline" data-st-det="${s._id}">Details</button>
                        ${vs !== 'verified' ? `<button type="button" class="btn btn-sm btn-success" data-ver-id="${s._id}" data-roll="${window.UI.esc(s.rollNumber)}" data-status="verified">Verify</button>` : ''}
                        ${vs !== 'rejected' ? `<button type="button" class="btn btn-sm btn-danger" data-ver-id="${s._id}" data-roll="${window.UI.esc(s.rollNumber)}" data-status="rejected">Reject</button>` : ''}
                      </div>
                    </td>
                  </tr>`;
                })
                .join('')}
            </tbody>
          </table>
        </div>
      `;

      wrap.querySelectorAll('button[data-st-det]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const found = students.find((x) => x._id === btn.dataset.stDet);
          if (found) openStudentDetailsModal(found);
        });
      });
      wrap.querySelectorAll('button[data-dl-resume]').forEach((btn) => {
        btn.addEventListener('click', () =>
          window.API.downloadFile(`/students/${btn.dataset.dlResume}/resume`, `${btn.dataset.roll}_resume.pdf`).catch((e) => window.UI.toast(e.message, 'error'))
        );
      });
      wrap.querySelectorAll('button[data-ver-id]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const nextStatus = btn.dataset.status;
          openVerifyNoteModal({
            title: nextStatus === 'verified' ? `Verify ${btn.dataset.roll}` : `Reject ${btn.dataset.roll}`,
            description: nextStatus === 'verified'
              ? 'Confirm that this student’s academic profile is verified and eligible to apply for jobs.'
              : 'Rejecting verification prevents this student from applying to openings requiring verified profiles.',
            confirmLabel: nextStatus === 'verified' ? 'Verify Student' : 'Reject Student',
            danger: nextStatus === 'rejected',
            onSubmit: async (notes) => {
              await window.API.request(`/students/${btn.dataset.verId}/verify`, {
                method: 'PATCH',
                body: { verificationStatus: nextStatus, isVerified: nextStatus === 'verified', notes: notes || `Marked ${nextStatus} by Administrator.` },
              });
              window.UI.toast(`Student marked ${nextStatus}.`, 'success');
              renderStudents(page, search, branch, verificationStatus);
            },
          });
        });
      });

      window.UI.renderPagination(pager, res.meta, (p) => renderStudents(p, search, branch, verificationStatus));
    } catch (err) {
      document.getElementById('st-wrap').innerHTML = `<div class="alert alert-danger">${window.UI.esc(err.message)}</div>`;
    }
  }

  async function renderCompanies(page = 1, search = '', status = '') {
    content.innerHTML = `
      <section class="panel">
        <div class="panel-header"><h2>Recruiting Companies</h2></div>
        <div class="panel-body">
          <div class="filter-bar">
            <input id="co-search" class="form-control search-input" placeholder="Search company, industry, location..." value="${window.UI.esc(search)}" />
            <select id="co-status" class="form-control" aria-label="Filter by approval status">
              <option value="">All Statuses</option>
              <option value="pending" ${status === 'pending' ? 'selected' : ''}>Pending</option>
              <option value="approved" ${status === 'approved' ? 'selected' : ''}>Verified</option>
              <option value="rejected" ${status === 'rejected' ? 'selected' : ''}>Rejected</option>
            </select>
            <button type="button" class="btn btn-outline btn-sm" id="co-apply">Filter</button>
          </div>
          <div id="co-wrap">${window.UI.loadingHtml()}</div>
        </div>
        <div class="pagination" id="co-pagination"></div>
      </section>
    `;

    document.getElementById('co-apply').addEventListener('click', () => {
      renderCompanies(1, document.getElementById('co-search').value.trim(), document.getElementById('co-status').value);
    });

    try {
      const qs = new URLSearchParams({ page, limit: 15 });
      if (search) qs.set('search', search);
      if (status) qs.set('approvalStatus', status);
      const res = await window.API.request(`/companies?${qs}`);
      const companies = res.data || [];
      const wrap = document.getElementById('co-wrap');
      const pager = document.getElementById('co-pagination');

      if (!companies.length) {
        wrap.innerHTML = window.UI.emptyHtml('No companies matched');
        window.UI.clearPagination(pager);
        return;
      }

      wrap.innerHTML = `<div class="table-wrap"><table>
        <thead><tr><th>Company</th><th>Industry</th><th>Location</th><th>Contact</th><th>Status</th><th>Action</th></tr></thead>
        <tbody>${companies
          .map(
            (c) => `<tr>
              <td><div class="cell-strong">${window.UI.esc(c.companyName)}</div><div class="cell-sub">${window.UI.esc(c.website || '')}</div></td>
              <td>${window.UI.esc(c.industry)}</td>
              <td>${window.UI.esc(c.location)}</td>
              <td><div>${window.UI.esc(c.hrName || c.user?.name || '—')}</div><div class="cell-sub">${window.UI.esc(c.user?.email || '')}</div></td>
              <td>${window.UI.statusBadge(c.approvalStatus, companyStatusLabel(c.approvalStatus))}</td>
              <td><div class="table-actions">
                <button type="button" class="btn btn-sm btn-outline" data-co-det="${c._id}">Details</button>
                ${c.approvalStatus !== 'approved' ? `<button type="button" class="btn btn-sm btn-success" data-co="${c._id}" data-name="${window.UI.esc(c.companyName)}" data-st="approved">Approve</button>` : ''}
                ${c.approvalStatus !== 'rejected' ? `<button type="button" class="btn btn-sm btn-danger" data-co="${c._id}" data-name="${window.UI.esc(c.companyName)}" data-st="rejected">Reject</button>` : ''}
              </div></td>
            </tr>`
          )
          .join('')}</tbody>
      </table></div>`;

      wrap.querySelectorAll('button[data-co-det]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const found = companies.find((x) => x._id === btn.dataset.coDet);
          if (found) openCompanyDetailsModal(found);
        });
      });
      wrap.querySelectorAll('button[data-co]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const st = btn.dataset.st;
          openVerifyNoteModal({
            title: st === 'approved' ? `Approve ${btn.dataset.name}` : `Reject ${btn.dataset.name}`,
            description: st === 'approved'
              ? 'Verified companies can publish job openings, schedule interviews, and issue placement offers.'
              : 'Rejected companies are prevented from publishing openings or issuing offers.',
            confirmLabel: st === 'approved' ? 'Approve Company' : 'Reject Company',
            danger: st === 'rejected',
            onSubmit: async (notes) => {
              await window.API.request(`/companies/${btn.dataset.co}/approve`, {
                method: 'PATCH',
                body: { status: st, notes: notes || `Marked ${st} by Administrator.` },
              });
              window.UI.toast(`Company ${companyStatusLabel(st).toLowerCase()}.`, 'success');
              renderCompanies(page, search, status);
            },
          });
        });
      });

      window.UI.renderPagination(pager, res.meta, (p) => renderCompanies(p, search, status));
    } catch (err) {
      document.getElementById('co-wrap').innerHTML = `<div class="alert alert-danger">${window.UI.esc(err.message)}</div>`;
    }
  }

  async function renderJobs(page = 1, search = '', status = '') {
    content.innerHTML = `
      <section class="panel">
        <div class="panel-header"><h2>Job Postings Oversight</h2></div>
        <div class="panel-body">
          <div class="filter-bar">
            <input id="ad-job-search" class="form-control search-input" placeholder="Search job title, company, location..." value="${window.UI.esc(search)}" />
            <select id="ad-job-status" class="form-control" aria-label="Filter by job status">
              <option value="">All Statuses</option>
              <option value="pending" ${status === 'pending' ? 'selected' : ''}>Pending</option>
              <option value="approved" ${status === 'approved' ? 'selected' : ''}>Approved</option>
              <option value="rejected" ${status === 'rejected' ? 'selected' : ''}>Rejected</option>
              <option value="closed" ${status === 'closed' ? 'selected' : ''}>Closed</option>
            </select>
            <button type="button" class="btn btn-outline btn-sm" id="ad-job-apply">Filter</button>
          </div>
          <div id="ad-job-wrap">${window.UI.loadingHtml()}</div>
        </div>
        <div class="pagination" id="ad-job-pagination"></div>
      </section>
    `;

    document.getElementById('ad-job-apply').addEventListener('click', () => {
      renderJobs(1, document.getElementById('ad-job-search').value.trim(), document.getElementById('ad-job-status').value);
    });

    try {
      const qs = new URLSearchParams({ page, limit: 15 });
      if (search) qs.set('search', search);
      if (status) qs.set('status', status);
      const res = await window.API.request(`/jobs?${qs}`);
      const jobs = res.data || [];
      const wrap = document.getElementById('ad-job-wrap');
      const pager = document.getElementById('ad-job-pagination');

      if (!jobs.length) {
        wrap.innerHTML = window.UI.emptyHtml('No job postings found');
        window.UI.clearPagination(pager);
        return;
      }

      wrap.innerHTML = `<div class="table-wrap"><table>
        <thead><tr><th>Role</th><th>Company</th><th class="text-right">Package</th><th>Deadline</th><th class="text-right">Applicants</th><th>Status</th><th>Action</th></tr></thead>
        <tbody>${jobs
          .map(
            (j) => `<tr>
              <td><div class="cell-strong">${window.UI.esc(j.title)}</div><div class="cell-sub">${window.UI.esc(j.location)} &middot; ${window.UI.esc(j.workMode)}</div></td>
              <td>${window.UI.esc(j.company?.companyName || '—')}</td>
              <td class="text-right tabular cell-strong">${Number(j.packageLpa).toFixed(1)} LPA</td>
              <td class="tabular nowrap">${window.UI.formatDate(j.deadline)}</td>
              <td class="text-right tabular">${j.applicantCount ?? 0}</td>
              <td>${window.UI.statusBadge(j.status)}</td>
              <td><div class="table-actions">
                ${j.status !== 'approved' ? `<button type="button" class="btn btn-sm btn-success" data-job="${j._id}" data-st="approved">Approve</button>` : ''}
                ${j.status === 'pending' ? `<button type="button" class="btn btn-sm btn-danger" data-job="${j._id}" data-st="rejected">Reject</button>` : ''}
                ${j.status === 'approved' ? `<button type="button" class="btn btn-sm btn-outline" data-job="${j._id}" data-st="closed">Close</button>` : ''}
              </div></td>
            </tr>`
          )
          .join('')}</tbody>
      </table></div>`;

      wrap.querySelectorAll('button[data-job]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          try {
            await window.API.request(`/jobs/${btn.dataset.job}/approve`, {
              method: 'PATCH',
              body: { status: btn.dataset.st, notes: `Updated to ${btn.dataset.st} by Administrator.` },
            });
            window.UI.toast(`Job posting ${btn.dataset.st}.`, 'success');
            renderJobs(page, search, status);
          } catch (err) {
            window.UI.toast(err.message, 'error');
          }
        });
      });

      window.UI.renderPagination(pager, res.meta, (p) => renderJobs(p, search, status));
    } catch (err) {
      document.getElementById('ad-job-wrap').innerHTML = `<div class="alert alert-danger">${window.UI.esc(err.message)}</div>`;
    }
  }

  async function renderDrives(roleFilter = '', actionFilter = '') {
    content.innerHTML = `
      <section class="panel">
        <div class="panel-header"><h2>SQLite Placement Drive Register</h2></div>
        <div class="panel-body" id="dr-wrap">${window.UI.loadingHtml()}</div>
      </section>
      <section class="panel">
        <div class="panel-header"><h2>SQLite Activity Audit Trail</h2></div>
        <div class="panel-body">
          <div class="filter-bar">
            <input id="log-action" class="form-control search-input" placeholder="Filter action (e.g., LOGIN, JOB, DRIVE)..." value="${window.UI.esc(actionFilter)}" />
            <select id="log-role" class="form-control" aria-label="Filter logs by actor role">
              <option value="">All Roles</option>
              <option value="admin" ${roleFilter === 'admin' ? 'selected' : ''}>Admin</option>
              <option value="officer" ${roleFilter === 'officer' ? 'selected' : ''}>Officer</option>
              <option value="company" ${roleFilter === 'company' ? 'selected' : ''}>Company</option>
              <option value="student" ${roleFilter === 'student' ? 'selected' : ''}>Student</option>
            </select>
            <button type="button" class="btn btn-outline btn-sm" id="log-apply">Filter Logs</button>
          </div>
          <div id="act-wrap">${window.UI.loadingHtml()}</div>
        </div>
      </section>
    `;

    document.getElementById('log-apply').addEventListener('click', () => {
      renderDrives(document.getElementById('log-role').value, document.getElementById('log-action').value.trim());
    });

    try {
      const logQs = new URLSearchParams({ limit: 60 });
      if (roleFilter) logQs.set('role', roleFilter);
      if (actionFilter) logQs.set('actionType', actionFilter);

      const [drivesRes, logsRes] = await Promise.all([
        window.API.request('/drives'),
        window.API.request(`/drives/activity/logs?${logQs}`),
      ]);
      const drives = drivesRes.data || [];
      const logs = logsRes.data || [];

      document.getElementById('dr-wrap').innerHTML = drives.length
        ? `<div class="table-wrap"><table>
            <thead><tr><th>ID</th><th>Drive Title</th><th>Company</th><th>Date</th><th>Mode</th><th class="text-right">Package</th><th>Branches</th><th class="text-right">Logs</th><th>Status</th></tr></thead>
            <tbody>${drives
              .map(
                (d) => `<tr>
                  <td class="tabular">#${d.id}</td>
                  <td class="cell-strong">${window.UI.esc(d.drive_title)}</td>
                  <td>${window.UI.esc(d.company_name)}</td>
                  <td class="tabular nowrap">${window.UI.formatDate(d.drive_date)}</td>
                  <td><span class="badge badge-gold">${window.UI.esc(d.mode)}</span></td>
                  <td class="text-right tabular">${Number(d.package_lpa || 0).toFixed(1)} LPA</td>
                  <td>${window.UI.esc(d.eligible_branches)}</td>
                  <td class="text-right tabular">${d.activity_count}</td>
                  <td>${window.UI.statusBadge(d.status)}</td>
                </tr>`
              )
              .join('')}</tbody>
          </table></div>`
        : window.UI.emptyHtml('No drives registered');

      document.getElementById('act-wrap').innerHTML = logs.length
        ? `<div class="table-wrap"><table>
            <thead><tr><th>Timestamp</th><th>Actor</th><th>Action</th><th>Linked Drive</th><th>Description</th></tr></thead>
            <tbody>${logs
              .map(
                (l) => `<tr>
                  <td class="tabular nowrap">${window.UI.formatDateTime(l.created_at)}</td>
                  <td>${window.UI.statusBadge(l.actor_role)}<div class="cell-sub">${window.UI.esc(l.actor_email || '')}</div></td>
                  <td><span class="badge badge-neutral">${window.UI.esc(l.action_type)}</span></td>
                  <td>${l.drive_title ? window.UI.esc(l.drive_title) : '&mdash;'}</td>
                  <td>${window.UI.esc(l.description)}</td>
                </tr>`
              )
              .join('')}</tbody>
          </table></div>`
        : window.UI.emptyHtml('No activity logs match this filter');
    } catch (err) {
      document.getElementById('dr-wrap').innerHTML = `<div class="alert alert-danger">${window.UI.esc(err.message)}</div>`;
    }
  }

  async function renderOffers(statusFilter = '') {
    content.innerHTML = window.UI.loadingHtml('Loading placement offers...');
    try {
      const qs = new URLSearchParams({ limit: 50 });
      if (statusFilter) qs.set('status', statusFilter);
      const res = await window.API.request(`/offers?${qs}`);
      const offers = res.data || [];
      const counts = res.meta?.statusCounts || {};
      content.innerHTML = `
        <div class="kpi-grid" style="grid-template-columns:repeat(5,minmax(0,1fr));">
          <div class="kpi-card"><div class="kpi-label">Sent</div><div class="kpi-value">${counts.sent || 0}</div></div>
          <div class="kpi-card"><div class="kpi-label">Accepted</div><div class="kpi-value text-positive">${counts.accepted || 0}</div></div>
          <div class="kpi-card"><div class="kpi-label">Declined</div><div class="kpi-value">${counts.declined || 0}</div></div>
          <div class="kpi-card"><div class="kpi-label">Expired</div><div class="kpi-value">${counts.expired || 0}</div></div>
          <div class="kpi-card"><div class="kpi-label">Withdrawn</div><div class="kpi-value">${counts.withdrawn || 0}</div></div>
        </div>
        <section class="panel">
          <div class="panel-header"><h2>All Issued Placement Offers</h2></div>
          <div class="panel-body">
            <div class="filter-bar">
              <select id="ad-offer-status" class="form-control">
                <option value="">All Statuses</option>
                ${['sent', 'accepted', 'declined', 'expired', 'withdrawn'].map((st) => `<option value="${st}" ${statusFilter === st ? 'selected' : ''}>${st}</option>`).join('')}
              </select>
              <button type="button" class="btn btn-outline btn-sm" id="ad-offer-filter">Filter</button>
            </div>
            ${offers.length ? `<div class="table-wrap"><table>
              <thead><tr><th>Student</th><th>Company</th><th>Designation</th><th class="text-right">Package</th><th>Joining</th><th>Deadline</th><th>Letter</th><th>Status</th></tr></thead>
              <tbody>${offers.map((o) => `<tr>
                <td><div class="cell-strong">${window.UI.esc(o.studentName)}</div><div class="cell-sub">${window.UI.esc(o.student?.rollNumber || '')}</div></td>
                <td>${window.UI.esc(o.company?.companyName || '—')}</td>
                <td>${window.UI.esc(o.designation)}${o.isTestOffer ? ` <span class="badge badge-gold">TEST</span>` : ''}</td>
                <td class="text-right tabular cell-strong">${Number(o.packageLpa).toFixed(1)} LPA</td>
                <td class="tabular nowrap">${window.UI.formatDate(o.joiningDate)}</td>
                <td class="tabular nowrap">${window.UI.formatDate(o.acceptanceDeadline)}</td>
                <td>${o.hasOfferLetter ? `<button type="button" class="btn btn-sm btn-outline" data-ad-dl-letter="${o._id}">PDF</button>` : '<span class="cell-sub">None</span>'}</td>
                <td>${window.UI.statusBadge(o.status)}</td>
              </tr>`).join('')}</tbody>
            </table></div>` : window.UI.emptyHtml('No placement offers issued yet')}
          </div>
        </section>
      `;
      document.getElementById('ad-offer-filter').addEventListener('click', () => renderOffers(document.getElementById('ad-offer-status').value));
      content.querySelectorAll('button[data-ad-dl-letter]').forEach((b) =>
        b.addEventListener('click', () => window.API.downloadFile(`/offers/${b.dataset.adDlLetter}/letter`, 'offer_letter.pdf').catch((e) => window.UI.toast(e.message, 'error')))
      );
    } catch (err) {
      content.innerHTML = `<div class="alert alert-danger">${window.UI.esc(err.message)}</div>`;
    }
  }

  async function renderReports() {
    content.innerHTML = window.UI.loadingHtml('Generating placement report...');
    try {
      const res = await window.API.request('/reports/summary');
      const { overview, branchWise, companyWise } = res.data;
      content.innerHTML = `
        <section class="panel">
          <div class="panel-header">
            <h2>Streamed CSV Exports</h2>
            <div class="table-actions">
              <button type="button" class="btn btn-primary btn-sm" data-export="selected">Selected CSV</button>
              <button type="button" class="btn btn-outline btn-sm" data-export="shortlisted">Shortlisted CSV</button>
              <button type="button" class="btn btn-outline btn-sm" data-export="rejected">Rejected CSV</button>
              <button type="button" class="btn btn-outline btn-sm" data-export="all">All Applications CSV</button>
            </div>
          </div>
          <div class="panel-body">
            <div class="kpi-grid" style="margin-bottom:0;">
              <div class="kpi-card"><div class="kpi-label">Total Applications</div><div class="kpi-value">${overview.totalApplications}</div></div>
              <div class="kpi-card"><div class="kpi-label">Selected Offers</div><div class="kpi-value text-positive">${overview.selectedOffers}</div></div>
              <div class="kpi-card"><div class="kpi-label">Rejected</div><div class="kpi-value text-negative">${overview.rejectedApplications}</div></div>
              <div class="kpi-card"><div class="kpi-label">Average Package</div><div class="kpi-value">${overview.averagePackageLpa} LPA</div></div>
            </div>
          </div>
        </section>

        <section class="panel">
          <div class="panel-header"><h2>Branch-wise Placement Summary</h2></div>
          <div class="table-wrap"><table>
            <thead><tr><th>Branch</th><th class="text-right">Students</th><th class="text-right">Verified</th><th class="text-right">Placed</th><th class="text-right">Offers</th><th class="text-right">Avg CGPA</th><th class="text-right">Rate</th></tr></thead>
            <tbody>${(branchWise || [])
              .map(
                (b) => `<tr>
                  <td class="cell-strong">${window.UI.esc(b.branch)}</td>
                  <td class="text-right tabular">${b.totalStudents}</td>
                  <td class="text-right tabular">${b.verifiedStudents}</td>
                  <td class="text-right tabular text-positive cell-strong">${b.placedStudents}</td>
                  <td class="text-right tabular">${b.totalOffers}</td>
                  <td class="text-right tabular">${b.avgCgpa}</td>
                  <td class="text-right tabular">${b.placementRate}%</td>
                </tr>`
              )
              .join('')}</tbody>
          </table></div>
        </section>

        <section class="panel">
          <div class="panel-header"><h2>Company-wise Outcomes</h2></div>
          <div class="table-wrap"><table>
            <thead><tr><th>Company</th><th>Industry</th><th class="text-right">Approved Jobs</th><th class="text-right">Applications</th><th class="text-right">Shortlisted</th><th class="text-right">Selected</th><th class="text-right">Rejected</th></tr></thead>
            <tbody>${(companyWise || [])
              .map(
                (c) => `<tr>
                  <td class="cell-strong">${window.UI.esc(c.companyName)}</td>
                  <td>${window.UI.esc(c.industry)}</td>
                  <td class="text-right tabular">${c.approvedJobs}</td>
                  <td class="text-right tabular">${c.totalApplications}</td>
                  <td class="text-right tabular">${c.shortlistedCount}</td>
                  <td class="text-right tabular text-positive cell-strong">${c.selectedCount}</td>
                  <td class="text-right tabular">${c.rejectedCount}</td>
                </tr>`
              )
              .join('')}</tbody>
          </table></div>
        </section>
      `;

      content.querySelectorAll('button[data-export]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const st = btn.dataset.export;
          try {
            await window.API.downloadFile(`/reports/export?status=${st}`, `placement_${st}_report.csv`);
            window.UI.toast(`Downloaded ${st} CSV report.`, 'success');
          } catch (err) {
            window.UI.toast(err.message, 'error');
          }
        });
      });
    } catch (err) {
      content.innerHTML = `<div class="alert alert-danger">${window.UI.esc(err.message)}</div>`;
    }
  }

  setSection(window.location.hash.replace('#', '') || 'overview');
})();
