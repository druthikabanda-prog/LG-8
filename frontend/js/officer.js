(async function initOfficerDashboard() {
  window.UI.initStaticIcons();
  window.Auth.setupDashboardShell();
  const session = await window.Auth.requireRole('officer');
  if (!session) return;

  const content = document.getElementById('content-area');
  const pageTitle = document.getElementById('page-title');
  const navButtons = document.querySelectorAll('.nav-item[data-section]');

  document.getElementById('officer-export-btn').addEventListener('click', async () => {
    try {
      await window.API.downloadFile('/reports/export?status=selected', 'placement_selected_candidates.csv');
      window.UI.toast('Selected candidates CSV exported.', 'success');
    } catch (err) {
      window.UI.toast(err.message, 'error');
    }
  });

  const titles = {
    overview: 'Placement Operations',
    students: 'Student Eligibility & Verification',
    companies: 'Company Approvals',
    jobs: 'Job Posting Approvals',
    applications: 'Applications & Selections',
    offers: 'Placement Offers Monitor',
    drives: 'SQLite Placement Drives',
    reports: 'Analytics & CSV Exports',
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
    else if (valid === 'students') renderStudents();
    else if (valid === 'companies') renderCompanies();
    else if (valid === 'jobs') renderJobs();
    else if (valid === 'applications') renderApplications();
    else if (valid === 'offers') renderOffers();
    else if (valid === 'drives') renderDrives();
    else if (valid === 'reports') renderReports();
  }

  navButtons.forEach((btn) => btn.addEventListener('click', () => setSection(btn.dataset.section)));

  function openNoteModal({ title, description, confirmLabel, danger = false, onSubmit }) {
    window.UI.openModal({
      title,
      size: 'sm',
      bodyHtml: `
        <p style="margin:0 0 1rem;color:var(--text-secondary);font-size:0.88rem;">${window.UI.esc(description)}</p>
        <form id="note-action-form">
          <div class="form-group">
            <label for="action-note">Review Note (optional)</label>
            <textarea id="action-note" name="note" class="form-control" placeholder="Add context for the audit trail and recipient..."></textarea>
          </div>
          <div style="display:flex;justify-content:flex-end;gap:0.6rem;">
            <button type="button" class="btn btn-outline btn-sm" id="note-cancel-btn">Cancel</button>
            <button type="submit" class="btn ${danger ? 'btn-danger-solid' : 'btn-primary'} btn-sm">${window.UI.esc(confirmLabel)}</button>
          </div>
        </form>
      `,
      onMount(backdrop) {
        backdrop.querySelector('#note-cancel-btn').addEventListener('click', window.UI.closeModal);
        backdrop.querySelector('#note-action-form').addEventListener('submit', async (e) => {
          e.preventDefault();
          const btn = e.target.querySelector('button[type="submit"]');
          btn.disabled = true;
          try {
            const note = backdrop.querySelector('#action-note').value.trim();
            await onSubmit(note);
            window.UI.closeModal();
          } catch (err) {
            btn.disabled = false;
            window.UI.toast(err.message, 'error');
          }
        });
      },
    });
  }

  async function renderOverview() {
    content.innerHTML = window.UI.loadingHtml();
    try {
      const res = await window.API.request('/reports/summary');
      const { overview, statusBreakdown, branchWise } = res.data;
      const pendingStudents = Math.max(0, (overview.totalStudents || 0) - (overview.verifiedStudents || 0));
      content.innerHTML = `
        ${pendingStudents > 0 || (overview.pendingCompanies || 0) > 0
          ? `<div class="alert alert-warning" style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:0.75rem;">
              <div><strong>Pending Verification Requests:</strong> ${pendingStudents} unverified student(s) &middot; ${overview.pendingCompanies || 0} pending company registration(s).</div>
              <div style="display:flex;gap:0.5rem;">
                ${pendingStudents > 0 ? `<button type="button" class="btn btn-outline btn-sm" id="of-jump-st">Review Students</button>` : ''}
                ${(overview.pendingCompanies || 0) > 0 ? `<button type="button" class="btn btn-outline btn-sm" id="of-jump-co">Review Companies</button>` : ''}
              </div>
            </div>`
          : ''}
        <div class="kpi-grid">
          <div class="kpi-card">
            <div class="kpi-label">Unverified Students</div>
            <div class="kpi-value">${overview.totalStudents - overview.verifiedStudents}</div>
            <div class="kpi-sub">of ${overview.totalStudents} registered</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Pending Companies</div>
            <div class="kpi-value">${overview.pendingCompanies}</div>
            <div class="kpi-sub">${overview.approvedCompanies} approved</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Pending Job Reviews</div>
            <div class="kpi-value">${overview.pendingJobs}</div>
            <div class="kpi-sub">${overview.approvedJobs} published openings</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Selected Students</div>
            <div class="kpi-value">${overview.selectedStudents}</div>
            <div class="kpi-sub">${overview.totalDrives} drives scheduled</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Interviews Scheduled</div>
            <div class="kpi-value">${overview.interviewsScheduled || 0}</div>
            <div class="kpi-sub">${overview.interviewsPassed || 0} passed</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Offers Issued</div>
            <div class="kpi-value">${overview.totalOffersIssued || 0}</div>
            <div class="kpi-sub">${overview.offersSent || 0} awaiting response</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Offers Accepted</div>
            <div class="kpi-value text-positive">${overview.offersAccepted || 0}</div>
            <div class="kpi-sub">confirmed placements</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Total Applications</div>
            <div class="kpi-value">${overview.totalApplications || 0}</div>
            <div class="kpi-sub">${overview.placementRate || 0}% placement rate</div>
          </div>
        </div>
        <div class="chart-grid">
          <section class="panel"><div class="panel-header"><h2>Branch Placement Progress</h2></div><div class="panel-body" id="of-branch-chart"></div></section>
          <section class="panel"><div class="panel-header"><h2>Application Funnel</h2></div><div class="panel-body" id="of-donut-chart"></div></section>
        </div>
      `;
      window.UI.renderBranchBarChart(document.getElementById('of-branch-chart'), branchWise);
      window.UI.renderStatusDonut(document.getElementById('of-donut-chart'), statusBreakdown);
      const jumpSt = document.getElementById('of-jump-st');
      if (jumpSt) jumpSt.addEventListener('click', () => { navButtons.forEach((b) => b.classList.toggle('active', b.dataset.section === 'students')); pageTitle.textContent = titles.students; renderStudents(1, '', '', 'pending'); });
      const jumpCo = document.getElementById('of-jump-co');
      if (jumpCo) jumpCo.addEventListener('click', () => { navButtons.forEach((b) => b.classList.toggle('active', b.dataset.section === 'companies')); pageTitle.textContent = titles.companies; renderCompanies(1, '', 'pending'); });
    } catch (err) {
      content.innerHTML = `<div class="alert alert-danger">${window.UI.esc(err.message)}</div>`;
    }
  }

  function companyStatusLabel(st) {
    if (st === 'approved') return 'Verified';
    if (st === 'rejected') return 'Rejected';
    return 'Pending';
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
      footerHtml: `<button type="button" class="btn btn-outline btn-sm" id="of-st-det-close">Close</button>${s.hasResume ? `<button type="button" class="btn btn-primary btn-sm" id="of-st-det-dl">Download Resume PDF</button>` : ''}`,
      onMount(bd) {
        bd.querySelector('#of-st-det-close').addEventListener('click', window.UI.closeModal);
        const dl = bd.querySelector('#of-st-det-dl');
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
      footerHtml: `<button type="button" class="btn btn-outline btn-sm" id="of-co-det-close">Close</button>`,
      onMount(bd) { bd.querySelector('#of-co-det-close').addEventListener('click', window.UI.closeModal); },
    });
  }

  async function renderStudents(page = 1, search = '', branch = '', verificationStatus = '') {
    content.innerHTML = `
      <section class="panel">
        <div class="panel-header"><h2>Student Verification Queue</h2></div>
        <div class="panel-body">
          <div class="filter-bar">
            <input id="of-st-search" class="form-control search-input" placeholder="Search name, roll number, skills..." value="${window.UI.esc(search)}" />
            <select id="of-st-branch" class="form-control" aria-label="Filter by branch">
              <option value="">All Branches</option>
              ${['CSE', 'IT', 'ECE', 'EEE', 'MECH', 'CIVIL', 'AIML', 'DS', 'CHEM', 'OTHER']
                .map((b) => `<option value="${b}" ${branch === b ? 'selected' : ''}>${b}</option>`)
                .join('')}
            </select>
            <select id="of-st-ver" class="form-control" aria-label="Filter by verification status">
              <option value="">All Students</option>
              <option value="pending" ${verificationStatus === 'pending' ? 'selected' : ''}>Pending</option>
              <option value="unverified" ${verificationStatus === 'unverified' ? 'selected' : ''}>Unverified</option>
              <option value="verified" ${verificationStatus === 'verified' ? 'selected' : ''}>Verified</option>
              <option value="rejected" ${verificationStatus === 'rejected' ? 'selected' : ''}>Rejected</option>
            </select>
            <button type="button" class="btn btn-outline btn-sm" id="of-st-btn">Filter</button>
          </div>
          <div id="of-st-wrap">${window.UI.loadingHtml()}</div>
        </div>
        <div class="pagination" id="of-st-pagination"></div>
      </section>
    `;

    document.getElementById('of-st-btn').addEventListener('click', () => {
      renderStudents(
        1,
        document.getElementById('of-st-search').value.trim(),
        document.getElementById('of-st-branch').value,
        document.getElementById('of-st-ver').value
      );
    });

    try {
      const qs = new URLSearchParams({ page, limit: 15, sort: 'isVerified,-cgpa' });
      if (search) qs.set('search', search);
      if (branch) qs.set('branch', branch);
      if (verificationStatus) qs.set('verificationStatus', verificationStatus);
      const res = await window.API.request(`/students?${qs}`);
      const students = res.data || [];
      const wrap = document.getElementById('of-st-wrap');
      const pager = document.getElementById('of-st-pagination');

      if (!students.length) {
        wrap.innerHTML = window.UI.emptyHtml('No students match this filter');
        window.UI.clearPagination(pager);
        return;
      }

      wrap.innerHTML = `<div class="table-wrap"><table>
        <thead><tr><th>Roll No</th><th>Student</th><th>Branch / Year</th><th class="text-right">CGPA</th><th class="text-right">Backlogs</th><th>Resume</th><th>Status</th><th>Action</th></tr></thead>
        <tbody>${students
          .map((s) => {
            const vs = s.verificationStatus || (s.isVerified ? 'verified' : 'pending');
            return `<tr>
              <td class="cell-strong tabular">${window.UI.esc(s.rollNumber)}</td>
              <td><div class="cell-strong">${window.UI.esc(s.user?.name || '—')}</div><div class="cell-sub">${window.UI.esc(s.user?.email || '')}</div></td>
              <td class="tabular">${window.UI.esc(s.branch)} (${s.passingYear})</td>
              <td class="text-right tabular cell-strong">${Number(s.cgpa).toFixed(2)}</td>
              <td class="text-right tabular">${s.activeBacklogs}</td>
              <td>${s.hasResume ? `<button type="button" class="btn btn-sm btn-outline" data-dl="${s._id}" data-roll="${window.UI.esc(s.rollNumber)}">PDF</button>` : '<span class="cell-sub">None</span>'}</td>
              <td>${window.UI.statusBadge(vs)}</td>
              <td>
                <div class="table-actions">
                  <button type="button" class="btn btn-sm btn-outline" data-of-st-det="${s._id}">Details</button>
                  ${vs !== 'verified' ? `<button type="button" class="btn btn-sm btn-success" data-verify="${s._id}" data-roll="${window.UI.esc(s.rollNumber)}" data-status="verified">Verify</button>` : ''}
                  ${vs !== 'rejected' ? `<button type="button" class="btn btn-sm btn-danger" data-verify="${s._id}" data-roll="${window.UI.esc(s.rollNumber)}" data-status="rejected">Reject</button>` : ''}
                </div>
              </td>
            </tr>`;
          })
          .join('')}</tbody>
      </table></div>`;

      wrap.querySelectorAll('button[data-of-st-det]').forEach((b) =>
        b.addEventListener('click', () => {
          const found = students.find((x) => x._id === b.dataset.ofStDet);
          if (found) openStudentDetailsModal(found);
        })
      );
      wrap.querySelectorAll('button[data-dl]').forEach((b) =>
        b.addEventListener('click', () =>
          window.API.downloadFile(`/students/${b.dataset.dl}/resume`, `${b.dataset.roll}_resume.pdf`).catch((e) => window.UI.toast(e.message, 'error'))
        )
      );
      wrap.querySelectorAll('button[data-verify]').forEach((b) =>
        b.addEventListener('click', () => {
          const nextStatus = b.dataset.status;
          openNoteModal({
            title: nextStatus === 'verified' ? `Verify ${b.dataset.roll}` : `Reject ${b.dataset.roll}`,
            description: nextStatus === 'verified'
              ? 'Confirm that transcripts and academic details match university records.'
              : 'Rejecting verification prevents applications to jobs requiring verified profiles.',
            confirmLabel: nextStatus === 'verified' ? 'Verify Student' : 'Reject Student',
            danger: nextStatus === 'rejected',
            onSubmit: async (notes) => {
              await window.API.request(`/students/${b.dataset.verify}/verify`, {
                method: 'PATCH',
                body: { verificationStatus: nextStatus, isVerified: nextStatus === 'verified', notes: notes || `Marked ${nextStatus} by Placement Officer.` },
              });
              window.UI.toast(`Student marked ${nextStatus}.`, 'success');
              renderStudents(page, search, branch, verificationStatus);
            },
          });
        })
      );

      window.UI.renderPagination(pager, res.meta, (p) => renderStudents(p, search, branch, verificationStatus));
    } catch (err) {
      document.getElementById('of-st-wrap').innerHTML = `<div class="alert alert-danger">${window.UI.esc(err.message)}</div>`;
    }
  }

  async function renderCompanies(page = 1, search = '', status = '') {
    content.innerHTML = `
      <section class="panel">
        <div class="panel-header"><h2>Company Approvals</h2></div>
        <div class="panel-body">
          <div class="filter-bar">
            <input id="of-co-search" class="form-control search-input" placeholder="Search company, industry, location..." value="${window.UI.esc(search)}" />
            <select id="of-co-status" class="form-control" aria-label="Filter by company status">
              <option value="">All Statuses</option>
              <option value="pending" ${status === 'pending' ? 'selected' : ''}>Pending</option>
              <option value="approved" ${status === 'approved' ? 'selected' : ''}>Verified</option>
              <option value="rejected" ${status === 'rejected' ? 'selected' : ''}>Rejected</option>
            </select>
            <button type="button" class="btn btn-outline btn-sm" id="of-co-btn">Filter</button>
          </div>
          <div id="of-co-wrap">${window.UI.loadingHtml()}</div>
        </div>
        <div class="pagination" id="of-co-pagination"></div>
      </section>
    `;

    document.getElementById('of-co-btn').addEventListener('click', () => {
      renderCompanies(1, document.getElementById('of-co-search').value.trim(), document.getElementById('of-co-status').value);
    });

    try {
      const qs = new URLSearchParams({ page, limit: 15 });
      if (search) qs.set('search', search);
      if (status) qs.set('approvalStatus', status);
      const res = await window.API.request(`/companies?${qs}`);
      const companies = res.data || [];
      const wrap = document.getElementById('of-co-wrap');
      const pager = document.getElementById('of-co-pagination');

      if (!companies.length) {
        wrap.innerHTML = window.UI.emptyHtml('No companies found');
        window.UI.clearPagination(pager);
        return;
      }

      wrap.innerHTML = `<div class="table-wrap"><table>
        <thead><tr><th>Company</th><th>Industry</th><th>Location</th><th>HR Contact</th><th>Status</th><th>Action</th></tr></thead>
        <tbody>${companies
          .map(
            (c) => `<tr>
              <td><div class="cell-strong">${window.UI.esc(c.companyName)}</div><div class="cell-sub">${window.UI.esc(c.website || '')}</div></td>
              <td>${window.UI.esc(c.industry)}</td>
              <td>${window.UI.esc(c.location)}</td>
              <td><div>${window.UI.esc(c.hrName || '—')}</div><div class="cell-sub">${window.UI.esc(c.user?.email || '')}</div></td>
              <td>${window.UI.statusBadge(c.approvalStatus, companyStatusLabel(c.approvalStatus))}</td>
              <td>
                <div class="table-actions">
                  <button type="button" class="btn btn-sm btn-outline" data-of-co-det="${c._id}">Details</button>
                  ${c.approvalStatus !== 'approved' ? `<button type="button" class="btn btn-sm btn-success" data-co="${c._id}" data-name="${window.UI.esc(c.companyName)}" data-st="approved">Approve</button>` : ''}
                  ${c.approvalStatus !== 'rejected' ? `<button type="button" class="btn btn-sm btn-danger" data-co="${c._id}" data-name="${window.UI.esc(c.companyName)}" data-st="rejected">Reject</button>` : ''}
                </div>
              </td>
            </tr>`
          )
          .join('')}</tbody>
      </table></div>`;

      wrap.querySelectorAll('button[data-of-co-det]').forEach((b) =>
        b.addEventListener('click', () => {
          const found = companies.find((x) => x._id === b.dataset.ofCoDet);
          if (found) openCompanyDetailsModal(found);
        })
      );
      wrap.querySelectorAll('button[data-co]').forEach((b) =>
        b.addEventListener('click', () => {
          const st = b.dataset.st;
          openNoteModal({
            title: `${st === 'approved' ? 'Approve' : 'Reject'} ${b.dataset.name}`,
            description: st === 'approved'
              ? 'Verified companies may publish job openings, schedule interviews, and issue placement offers.'
              : 'Rejected companies are prevented from submitting new job postings or issuing offers.',
            confirmLabel: st === 'approved' ? 'Approve Company' : 'Reject Company',
            danger: st === 'rejected',
            onSubmit: async (notes) => {
              await window.API.request(`/companies/${b.dataset.co}/approve`, {
                method: 'PATCH',
                body: { status: st, notes: notes || `Marked ${st} by Placement Officer.` },
              });
              window.UI.toast(`Company ${companyStatusLabel(st).toLowerCase()}.`, 'success');
              renderCompanies(page, search, status);
            },
          });
        })
      );

      window.UI.renderPagination(pager, res.meta, (p) => renderCompanies(p, search, status));
    } catch (err) {
      document.getElementById('of-co-wrap').innerHTML = `<div class="alert alert-danger">${window.UI.esc(err.message)}</div>`;
    }
  }

  async function renderJobs(page = 1, search = '', status = '') {
    content.innerHTML = `
      <section class="panel">
        <div class="panel-header"><h2>Job Postings Review</h2></div>
        <div class="panel-body">
          <div class="filter-bar">
            <input id="of-job-search" class="form-control search-input" placeholder="Search title, company, skills..." value="${window.UI.esc(search)}" />
            <select id="of-job-status" class="form-control" aria-label="Filter by job status">
              <option value="">All Statuses</option>
              <option value="pending" ${status === 'pending' ? 'selected' : ''}>Pending</option>
              <option value="approved" ${status === 'approved' ? 'selected' : ''}>Approved</option>
              <option value="rejected" ${status === 'rejected' ? 'selected' : ''}>Rejected</option>
              <option value="closed" ${status === 'closed' ? 'selected' : ''}>Closed</option>
            </select>
            <button type="button" class="btn btn-outline btn-sm" id="of-job-btn">Filter</button>
          </div>
          <div id="of-job-wrap">${window.UI.loadingHtml()}</div>
        </div>
        <div class="pagination" id="of-job-pagination"></div>
      </section>
    `;

    document.getElementById('of-job-btn').addEventListener('click', () => {
      renderJobs(1, document.getElementById('of-job-search').value.trim(), document.getElementById('of-job-status').value);
    });

    try {
      const qs = new URLSearchParams({ page, limit: 15 });
      if (search) qs.set('search', search);
      if (status) qs.set('status', status);
      const res = await window.API.request(`/jobs?${qs}`);
      const jobs = res.data || [];
      const wrap = document.getElementById('of-job-wrap');
      const pager = document.getElementById('of-job-pagination');

      if (!jobs.length) {
        wrap.innerHTML = window.UI.emptyHtml('No job postings found');
        window.UI.clearPagination(pager);
        return;
      }

      wrap.innerHTML = `<div class="table-wrap"><table>
        <thead><tr><th>Job Title</th><th>Company</th><th class="text-right">Package</th><th>Eligibility</th><th class="text-right">Applicants</th><th>Status</th><th>Action</th></tr></thead>
        <tbody>${jobs
          .map(
            (j) => `<tr>
              <td><div class="cell-strong">${window.UI.esc(j.title)}</div><div class="cell-sub">${window.UI.esc(j.location)} &middot; Due ${window.UI.formatDate(j.deadline)}</div></td>
              <td>${window.UI.esc(j.company?.companyName || '—')}</td>
              <td class="text-right tabular cell-strong">${Number(j.packageLpa).toFixed(1)} LPA</td>
              <td style="font-size:0.78rem;">CGPA &ge; ${j.eligibility?.minCgpa ?? 0} &middot; BL &le; ${j.eligibility?.maxActiveBacklogs ?? 0}<div class="cell-sub">${window.UI.esc((j.eligibility?.eligibleBranches || []).join(', '))}</div></td>
              <td class="text-right tabular">${j.applicantCount ?? 0}</td>
              <td>${window.UI.statusBadge(j.status)}</td>
              <td>
                <div class="table-actions">
                  <button type="button" class="btn btn-sm btn-outline" data-view-job="${j._id}">Review</button>
                  ${j.status !== 'approved' ? `<button type="button" class="btn btn-sm btn-success" data-job="${j._id}" data-st="approved">Approve</button>` : ''}
                  ${j.status === 'pending' ? `<button type="button" class="btn btn-sm btn-danger" data-job="${j._id}" data-st="rejected">Reject</button>` : ''}
                  ${j.status === 'approved' ? `<button type="button" class="btn btn-sm btn-outline" data-job="${j._id}" data-st="closed">Close</button>` : ''}
                </div>
              </td>
            </tr>`
          )
          .join('')}</tbody>
      </table></div>`;

      wrap.querySelectorAll('button[data-view-job]').forEach((b) => {
        b.addEventListener('click', () => {
          const j = jobs.find((x) => x._id === b.dataset.viewJob);
          if (!j) return;
          window.UI.openModal({
            title: j.title,
            bodyHtml: `
              <div style="display:flex;flex-wrap:wrap;gap:0.45rem;margin-bottom:1rem;">
                ${window.UI.statusBadge(j.status)}
                <span class="badge badge-gold">${Number(j.packageLpa).toFixed(1)} LPA</span>
                <span class="badge badge-neutral">${window.UI.esc(j.location)} &middot; ${window.UI.esc(j.workMode)}</span>
                <span class="badge badge-neutral">${j.openings} Opening(s)</span>
              </div>
              <div class="dossier-company" style="margin-bottom:0.5rem;">${window.UI.esc(j.company?.companyName || '')}</div>
              <p style="font-size:0.9rem;color:var(--text-secondary);margin-top:0;">${window.UI.esc(j.description)}</p>
              <div class="job-criteria">
                <strong>Eligibility:</strong> CGPA &ge; ${j.eligibility?.minCgpa ?? 0}, Max Backlogs &le; ${j.eligibility?.maxActiveBacklogs ?? 0}, Branches: ${window.UI.esc((j.eligibility?.eligibleBranches || []).join(', '))}, Passing Year(s): ${window.UI.esc((j.eligibility?.passingYears || []).join(', ') || 'Any')}
              </div>
              ${j.approvalNotes ? `<div class="alert alert-info" style="margin-top:1rem;margin-bottom:0;">${window.UI.esc(j.approvalNotes)}</div>` : ''}
            `,
            footerHtml: `<button type="button" class="btn btn-outline btn-sm" id="rev-close">Close</button>`,
            onMount(bd) { bd.querySelector('#rev-close').addEventListener('click', window.UI.closeModal); },
          });
        });
      });

      wrap.querySelectorAll('button[data-job]').forEach((b) =>
        b.addEventListener('click', () => {
          const st = b.dataset.st;
          openNoteModal({
            title: `Mark Job ${st}`,
            description: `Update approval status of this job posting to "${st}".`,
            confirmLabel: `Confirm ${st}`,
            danger: st === 'rejected',
            onSubmit: async (notes) => {
              await window.API.request(`/jobs/${b.dataset.job}/approve`, {
                method: 'PATCH',
                body: { status: st, notes: notes || `Updated to ${st} by Placement Officer.` },
              });
              window.UI.toast(`Job ${st}.`, 'success');
              renderJobs(page, search, status);
            },
          });
        })
      );

      window.UI.renderPagination(pager, res.meta, (p) => renderJobs(p, search, status));
    } catch (err) {
      document.getElementById('of-job-wrap').innerHTML = `<div class="alert alert-danger">${window.UI.esc(err.message)}</div>`;
    }
  }

  async function renderApplications(page = 1, statusFilter = '', branchFilter = '', search = '') {
    content.innerHTML = `
      <section class="panel">
        <div class="panel-header"><h2>Student Applications</h2></div>
        <div class="panel-body">
          <div class="filter-bar">
            <input id="of-app-search" class="form-control search-input" placeholder="Search student name, email, roll no..." value="${window.UI.esc(search)}" />
            <select id="of-app-branch" class="form-control" aria-label="Filter by branch">
              <option value="">All Branches</option>
              ${['CSE', 'IT', 'ECE', 'EEE', 'MECH', 'CIVIL', 'AIML', 'DS', 'CHEM', 'OTHER']
                .map((b) => `<option value="${b}" ${branchFilter === b ? 'selected' : ''}>${b}</option>`)
                .join('')}
            </select>
            <select id="of-app-status" class="form-control" aria-label="Filter by status">
              <option value="">All Statuses</option>
              ${['applied', 'shortlisted', 'selected', 'rejected']
                .map((s) => `<option value="${s}" ${statusFilter === s ? 'selected' : ''}>${s}</option>`)
                .join('')}
            </select>
            <button type="button" class="btn btn-outline btn-sm" id="of-app-btn">Filter</button>
          </div>
          <div id="of-app-wrap">${window.UI.loadingHtml()}</div>
        </div>
        <div class="pagination" id="of-app-pagination"></div>
      </section>
    `;

    document.getElementById('of-app-btn').addEventListener('click', () => {
      renderApplications(
        1,
        document.getElementById('of-app-status').value,
        document.getElementById('of-app-branch').value,
        document.getElementById('of-app-search').value.trim()
      );
    });

    try {
      const qs = new URLSearchParams({ page, limit: 20 });
      if (statusFilter) qs.set('status', statusFilter);
      if (branchFilter) qs.set('branch', branchFilter);
      if (search) qs.set('search', search);
      const res = await window.API.request(`/applications?${qs}`);
      const apps = res.data || [];
      const wrap = document.getElementById('of-app-wrap');
      const pager = document.getElementById('of-app-pagination');

      if (!apps.length) {
        wrap.innerHTML = window.UI.emptyHtml('No applications found');
        window.UI.clearPagination(pager);
        return;
      }

      wrap.innerHTML = `<div class="table-wrap"><table>
        <thead><tr><th>Candidate</th><th>Role &amp; Company</th><th>Applied</th><th>Resume</th><th>Status</th><th>Update Status</th></tr></thead>
        <tbody>${apps
          .map(
            (a) => `<tr>
              <td><div class="cell-strong">${window.UI.esc(a.student?.user?.name || '—')}</div><div class="cell-sub tabular">${window.UI.esc(a.student?.rollNumber || '')} &middot; ${window.UI.esc(a.student?.branch || '')} &middot; ${Number(a.student?.cgpa || 0).toFixed(2)} CGPA</div></td>
              <td><div class="cell-strong">${window.UI.esc(a.job?.title || '—')}</div><div class="cell-sub text-gold">${window.UI.esc(a.company?.companyName || '')}</div></td>
              <td class="tabular nowrap">${window.UI.formatDate(a.appliedAt)}</td>
              <td>${a.hasResume || a.student?.hasResume ? `<button type="button" class="btn btn-sm btn-outline" data-app-dl="${a._id}">PDF</button>` : '&mdash;'}</td>
              <td>${window.UI.statusBadge(a.status)}</td>
              <td>
                <select class="form-control inline-select" aria-label="Change status" data-status-sel="${a._id}">
                  ${['applied', 'shortlisted', 'selected', 'rejected']
                    .map((st) => `<option value="${st}" ${a.status === st ? 'selected' : ''}>${st}</option>`)
                    .join('')}
                </select>
              </td>
            </tr>`
          )
          .join('')}</tbody>
      </table></div>`;

      wrap.querySelectorAll('button[data-app-dl]').forEach((b) =>
        b.addEventListener('click', () =>
          window.API.downloadFile(`/applications/${b.dataset.appDl}/resume`, 'candidate_resume.pdf').catch((e) => window.UI.toast(e.message, 'error'))
        )
      );
      wrap.querySelectorAll('select[data-status-sel]').forEach((sel) =>
        sel.addEventListener('change', () => {
          const next = sel.value;
          openNoteModal({
            title: `Update Status to ${next}`,
            description: `Record this status change in the candidate's application timeline.`,
            confirmLabel: 'Save Status',
            danger: next === 'rejected',
            onSubmit: async (note) => {
              await window.API.request(`/applications/${sel.dataset.statusSel}/status`, {
                method: 'PATCH',
                body: { status: next, note: note || `Updated to ${next} by Placement Officer.` },
              });
              window.UI.toast(`Application updated to ${next}.`, 'success');
              renderApplications(page, statusFilter, branchFilter, search);
            },
          });
        })
      );

      window.UI.renderPagination(pager, res.meta, (p) => renderApplications(p, statusFilter, branchFilter, search));
    } catch (err) {
      document.getElementById('of-app-wrap').innerHTML = `<div class="alert alert-danger">${window.UI.esc(err.message)}</div>`;
    }
  }

  async function renderDrives(search = '', status = '') {
    content.innerHTML = `
      <section class="panel">
        <div class="panel-header">
          <h2>SQLite Placement Drive Register</h2>
          <button type="button" class="btn btn-primary btn-sm" id="add-drive-btn">Schedule Drive</button>
        </div>
        <div class="panel-body">
          <div class="filter-bar">
            <input id="of-dr-search" class="form-control search-input" placeholder="Search drive title, company, venue..." value="${window.UI.esc(search)}" />
            <select id="of-dr-status" class="form-control" aria-label="Filter drives by status">
              <option value="">All Statuses</option>
              <option value="scheduled" ${status === 'scheduled' ? 'selected' : ''}>Scheduled</option>
              <option value="ongoing" ${status === 'ongoing' ? 'selected' : ''}>Ongoing</option>
              <option value="completed" ${status === 'completed' ? 'selected' : ''}>Completed</option>
              <option value="cancelled" ${status === 'cancelled' ? 'selected' : ''}>Cancelled</option>
            </select>
            <button type="button" class="btn btn-outline btn-sm" id="of-dr-btn">Filter</button>
          </div>
          <div id="of-drives-wrap">${window.UI.loadingHtml()}</div>
        </div>
      </section>
      <section class="panel">
        <div class="panel-header"><h2>Recent Activity Logs (SQLite LEFT JOIN)</h2></div>
        <div class="panel-body" id="of-logs-wrap">${window.UI.loadingHtml()}</div>
      </section>
    `;

    document.getElementById('add-drive-btn').addEventListener('click', () => openDriveModal(null));
    document.getElementById('of-dr-btn').addEventListener('click', () => {
      renderDrives(document.getElementById('of-dr-search').value.trim(), document.getElementById('of-dr-status').value);
    });

    try {
      const qs = new URLSearchParams();
      if (search) qs.set('search', search);
      if (status) qs.set('status', status);

      const [drivesRes, logsRes] = await Promise.all([
        window.API.request(`/drives${qs.toString() ? `?${qs}` : ''}`),
        window.API.request('/drives/activity/logs?limit=35'),
      ]);
      const drives = drivesRes.data || [];
      const wrap = document.getElementById('of-drives-wrap');

      wrap.innerHTML = drives.length
        ? `<div class="table-wrap"><table>
            <thead><tr><th>ID</th><th>Drive Title</th><th>Company</th><th>Date</th><th>Mode</th><th class="text-right">Package</th><th>Branches</th><th>Status</th><th>Actions</th></tr></thead>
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
                  <td>${window.UI.statusBadge(d.status)}</td>
                  <td><div class="table-actions">
                    <button type="button" class="btn btn-sm btn-outline" data-edit-drive="${d.id}">Edit</button>
                    <button type="button" class="btn btn-sm btn-danger" data-del-drive="${d.id}" data-title="${window.UI.esc(d.drive_title)}">Delete</button>
                  </div></td>
                </tr>`
              )
              .join('')}</tbody>
          </table></div>`
        : window.UI.emptyHtml('No drives match this filter');

      wrap.querySelectorAll('button[data-edit-drive]').forEach((b) => {
        b.addEventListener('click', () => {
          const found = drives.find((x) => String(x.id) === b.dataset.editDrive);
          if (found) openDriveModal(found);
        });
      });
      wrap.querySelectorAll('button[data-del-drive]').forEach((b) => {
        b.addEventListener('click', () => {
          window.UI.confirmModal({
            title: `Delete Drive #${b.dataset.delDrive}`,
            message: `Permanently delete "${b.dataset.title}" from the SQLite placement drive register? Associated activity logs will be preserved.`,
            confirmLabel: 'Delete Drive',
            danger: true,
            onConfirm: async () => {
              await window.API.request(`/drives/${b.dataset.delDrive}`, { method: 'DELETE' });
              window.UI.toast('Drive deleted from SQLite register.', 'success');
              renderDrives(search, status);
            },
          });
        });
      });

      const logs = logsRes.data || [];
      document.getElementById('of-logs-wrap').innerHTML = logs.length
        ? `<div class="table-wrap"><table>
            <thead><tr><th>Timestamp</th><th>Role</th><th>Action</th><th>Linked Drive</th><th>Description</th></tr></thead>
            <tbody>${logs
              .map(
                (l) => `<tr>
                  <td class="tabular nowrap">${window.UI.formatDateTime(l.created_at)}</td>
                  <td>${window.UI.statusBadge(l.actor_role)}</td>
                  <td><span class="badge badge-neutral">${window.UI.esc(l.action_type)}</span></td>
                  <td>${l.drive_title ? window.UI.esc(l.drive_title) : '&mdash;'}</td>
                  <td>${window.UI.esc(l.description)}</td>
                </tr>`
              )
              .join('')}</tbody>
          </table></div>`
        : window.UI.emptyHtml('No activity logs recorded');
    } catch (err) {
      document.getElementById('of-drives-wrap').innerHTML = `<div class="alert alert-danger">${window.UI.esc(err.message)}</div>`;
    }
  }

  function openDriveModal(drive) {
    const isEdit = Boolean(drive);
    window.UI.openModal({
      title: isEdit ? `Edit Drive #${drive.id}` : 'Schedule Placement Drive',
      bodyHtml: `
        <form id="drive-form">
          <div class="form-grid">
            <div class="form-group"><label>Company Name *</label><input name="company_name" class="form-control" required value="${window.UI.esc(drive?.company_name || '')}" /></div>
            <div class="form-group"><label>Drive Title *</label><input name="drive_title" class="form-control" required value="${window.UI.esc(drive?.drive_title || '')}" /></div>
            <div class="form-group"><label>Drive Date *</label><input name="drive_date" type="date" class="form-control" required value="${window.UI.esc((drive?.drive_date || '').slice(0, 10))}" /></div>
            <div class="form-group"><label>Venue / Platform *</label><input name="location" class="form-control" required value="${window.UI.esc(drive?.location || '')}" /></div>
            <div class="form-group"><label>Mode</label>
              <select name="mode" class="form-control">
                ${['on-campus', 'virtual', 'hybrid'].map((m) => `<option value="${m}" ${drive?.mode === m ? 'selected' : ''}>${m}</option>`).join('')}
              </select>
            </div>
            <div class="form-group"><label>Status</label>
              <select name="status" class="form-control">
                ${['scheduled', 'ongoing', 'completed', 'cancelled'].map((s) => `<option value="${s}" ${drive?.status === s ? 'selected' : ''}>${s}</option>`).join('')}
              </select>
            </div>
            <div class="form-group"><label>Package (LPA)</label><input name="package_lpa" type="number" step="0.1" min="0" class="form-control" value="${drive?.package_lpa ?? 0}" /></div>
            <div class="form-group"><label>Min CGPA</label><input name="min_cgpa" type="number" step="0.1" min="0" max="10" class="form-control" value="${drive?.min_cgpa ?? 0}" /></div>
            <div class="form-group full"><label>Eligible Branches *</label><input name="eligible_branches" class="form-control" required placeholder="CSE, IT, AIML, ECE" value="${window.UI.esc(drive?.eligible_branches || '')}" /></div>
            <div class="form-group full"><label>Internal Notes</label><textarea name="notes" class="form-control">${window.UI.esc(drive?.notes || '')}</textarea></div>
          </div>
          <button type="submit" class="btn btn-primary" style="width:100%;">${isEdit ? 'Save Changes' : 'Create Drive'}</button>
        </form>
      `,
      onMount(backdrop) {
        backdrop.querySelector('#drive-form').addEventListener('submit', async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          const payload = {
            company_name: fd.get('company_name').trim(),
            drive_title: fd.get('drive_title').trim(),
            drive_date: fd.get('drive_date'),
            location: fd.get('location').trim(),
            mode: fd.get('mode'),
            status: fd.get('status'),
            package_lpa: Number(fd.get('package_lpa')),
            min_cgpa: Number(fd.get('min_cgpa')),
            eligible_branches: fd.get('eligible_branches').trim(),
            notes: fd.get('notes').trim(),
          };
          try {
            if (isEdit) {
              await window.API.request(`/drives/${drive.id}`, { method: 'PUT', body: payload });
              window.UI.toast('Drive updated in SQLite.', 'success');
            } else {
              await window.API.request('/drives', { method: 'POST', body: payload });
              window.UI.toast('Placement drive created in SQLite.', 'success');
            }
            window.UI.closeModal();
            renderDrives();
          } catch (err) {
            window.UI.toast(err.message, 'error');
          }
        });
      },
    });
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
              <select id="of-offer-status" class="form-control">
                <option value="">All Statuses</option>
                ${['sent', 'accepted', 'declined', 'expired', 'withdrawn'].map((st) => `<option value="${st}" ${statusFilter === st ? 'selected' : ''}>${st}</option>`).join('')}
              </select>
              <button type="button" class="btn btn-outline btn-sm" id="of-offer-filter">Filter</button>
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
                <td>${o.hasOfferLetter ? `<button type="button" class="btn btn-sm btn-outline" data-of-dl-letter="${o._id}">PDF</button>` : '<span class="cell-sub">None</span>'}</td>
                <td>${window.UI.statusBadge(o.status)}</td>
              </tr>`).join('')}</tbody>
            </table></div>` : window.UI.emptyHtml('No placement offers issued yet')}
          </div>
        </section>
      `;
      document.getElementById('of-offer-filter').addEventListener('click', () => renderOffers(document.getElementById('of-offer-status').value));
      content.querySelectorAll('button[data-of-dl-letter]').forEach((b) =>
        b.addEventListener('click', () => window.API.downloadFile(`/offers/${b.dataset.ofDlLetter}/letter`, 'offer_letter.pdf').catch((e) => window.UI.toast(e.message, 'error')))
      );
    } catch (err) {
      content.innerHTML = `<div class="alert alert-danger">${window.UI.esc(err.message)}</div>`;
    }
  }

  async function renderReports() {
    content.innerHTML = window.UI.loadingHtml();
    try {
      const res = await window.API.request('/reports/summary');
      const { overview, branchWise, companyWise } = res.data;
      content.innerHTML = `
        <section class="panel">
          <div class="panel-header">
            <h2>Placement Summary &amp; CSV Stream Export</h2>
            <div class="table-actions">
              <button type="button" class="btn btn-primary btn-sm" data-exp="selected">Selected CSV</button>
              <button type="button" class="btn btn-outline btn-sm" data-exp="shortlisted">Shortlisted CSV</button>
              <button type="button" class="btn btn-outline btn-sm" data-exp="rejected">Rejected CSV</button>
              <button type="button" class="btn btn-outline btn-sm" data-exp="all">All CSV</button>
            </div>
          </div>
          <div class="panel-body">
            <div class="kpi-grid" style="margin-bottom:0;">
              <div class="kpi-card"><div class="kpi-label">Registered Students</div><div class="kpi-value">${overview.totalStudents}</div></div>
              <div class="kpi-card"><div class="kpi-label">Approved Jobs</div><div class="kpi-value">${overview.approvedJobs}</div></div>
              <div class="kpi-card"><div class="kpi-label">Selected Students</div><div class="kpi-value text-positive">${overview.selectedStudents}</div></div>
              <div class="kpi-card"><div class="kpi-label">Highest Package</div><div class="kpi-value">${overview.highestPackageLpa} LPA</div></div>
            </div>
          </div>
        </section>

        <section class="panel">
          <div class="panel-header"><h2>Branch-wise Placement Report</h2></div>
          <div class="table-wrap"><table>
            <thead><tr><th>Branch</th><th class="text-right">Students</th><th class="text-right">Placed</th><th class="text-right">Offers</th><th class="text-right">Avg CGPA</th><th class="text-right">Rate</th></tr></thead>
            <tbody>${(branchWise || [])
              .map(
                (b) => `<tr>
                  <td class="cell-strong">${window.UI.esc(b.branch)}</td>
                  <td class="text-right tabular">${b.totalStudents}</td>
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
          <div class="panel-header"><h2>Company-wise Report</h2></div>
          <div class="table-wrap"><table>
            <thead><tr><th>Company</th><th class="text-right">Approved Jobs</th><th class="text-right">Applications</th><th class="text-right">Shortlisted</th><th class="text-right">Selected</th><th class="text-right">Rejected</th></tr></thead>
            <tbody>${(companyWise || [])
              .map(
                (c) => `<tr>
                  <td class="cell-strong">${window.UI.esc(c.companyName)}</td>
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

      content.querySelectorAll('button[data-exp]').forEach((b) =>
        b.addEventListener('click', () => {
          const st = b.dataset.exp;
          window.API.downloadFile(`/reports/export?status=${st}`, `placement_${st}_report.csv`)
            .then(() => window.UI.toast(`Downloaded ${st} CSV report.`, 'success'))
            .catch((e) => window.UI.toast(e.message, 'error'));
        })
      );
    } catch (err) {
      content.innerHTML = `<div class="alert alert-danger">${window.UI.esc(err.message)}</div>`;
    }
  }

  setSection(window.location.hash.replace('#', '') || 'overview');
})();
