(async function initStudentDashboard() {
  window.UI.initStaticIcons();
  window.Auth.setupDashboardShell();
  const session = await window.Auth.requireRole('student');
  if (!session) return;

  const content = document.getElementById('content-area');
  const pageTitle = document.getElementById('page-title');
  const verifyPill = document.getElementById('student-verify-pill');
  const navButtons = document.querySelectorAll('.nav-item[data-section]');

  const demoMode = session.demoMode !== false;

  let studentProfile = null;
  async function refreshStudent() {
    const res = await window.API.request('/students/me');
    studentProfile = res.data;
    if (verifyPill) {
      if (demoMode) {
        const complete = (studentProfile.profileCompletion || 0) >= 80;
        verifyPill.innerHTML = window.UI.statusBadge(
          complete ? 'active' : 'pending',
          complete ? 'Active · Profile Complete' : 'Active · Profile Incomplete'
        );
      } else {
        const vs = studentProfile.verificationStatus || (studentProfile.isVerified ? 'verified' : 'pending');
        verifyPill.innerHTML = window.UI.statusBadge(
          vs,
          vs === 'verified' ? 'VERIFIED' : vs === 'rejected' ? 'REJECTED' : 'PENDING VERIFICATION'
        );
      }
    }
    if (studentProfile.user) {
      window.Auth.populateSidebarUser(studentProfile.user);
      window.API.updateStoredUser(studentProfile.user);
    }
    return studentProfile;
  }

  async function refreshUnreadBadge() {
    try {
      const badge = document.getElementById('notif-unread-badge');
      if (!badge) return;
      const res = await window.API.request('/notifications/my?limit=1');
      const count = res.data?.unreadCount || 0;
      if (count > 0) {
        badge.textContent = count > 99 ? '99+' : String(count);
        badge.classList.remove('hidden');
      } else {
        badge.classList.add('hidden');
      }
    } catch {
      // Non-blocking badge update
    }
  }

  const titles = {
    overview: 'Student Overview',
    jobs: 'Job Opportunities',
    applications: 'My Applications',
    offers: 'My Placement Offers',
    notifications: 'Notifications',
    drives: 'Placement Drives Schedule',
    profile: 'Profile & Resume',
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
    else if (valid === 'jobs') renderJobs();
    else if (valid === 'applications') renderApplications();
    else if (valid === 'offers') renderOffers();
    else if (valid === 'notifications') renderNotifications();
    else if (valid === 'drives') renderDrives();
    else if (valid === 'profile') renderProfile();
    refreshUnreadBadge();
  }

  navButtons.forEach((btn) => btn.addEventListener('click', () => setSection(btn.dataset.section)));

  async function renderOverview() {
    content.innerHTML = window.UI.loadingHtml();
    try {
      const [s, jobsRes, appsRes] = await Promise.all([
        refreshStudent(),
        window.API.request('/jobs?limit=6'),
        window.API.request('/applications/my?limit=5'),
      ]);
      const jobs = jobsRes.data || [];
      const apps = appsRes.data || [];
      const eligibleJobs = jobs.filter((j) => j.eligibilityCheck?.eligible);
      const selectedCount = apps.filter((a) => a.status === 'selected').length;

      content.innerHTML = `
        ${!demoMode && !s.isVerified
          ? s.verificationStatus === 'rejected'
            ? `<div class="alert alert-danger"><strong>Verification Rejected:</strong> Your academic profile verification was rejected.${s.verificationNotes ? ` Reason: ${window.UI.esc(s.verificationNotes)}` : ' Update your details in Profile &amp; Resume for re-review.'}</div>`
            : `<div class="alert alert-warning"><strong>Verification Pending:</strong> Your academic profile awaits verification by the Placement Officer before you can apply to openings requiring verified profiles.</div>`
          : (s.missingProfileFields || []).length > 0
            ? `<div class="alert alert-info"><strong>Profile ${s.profileCompletion ?? 0}% Complete:</strong> Add missing details to strengthen your applications: ${window.UI.esc(s.missingProfileFields.join(', '))}.</div>`
            : ''}
        <div class="kpi-grid">
          <div class="kpi-card">
            <div class="kpi-label">Current CGPA</div>
            <div class="kpi-value">${Number(s.cgpa).toFixed(2)}</div>
            <div class="kpi-sub">${window.UI.esc(s.branch)} &middot; Batch ${s.passingYear}</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Eligible Openings</div>
            <div class="kpi-value">${eligibleJobs.length}</div>
            <div class="kpi-sub">of ${jobs.length} latest postings</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Applications Sent</div>
            <div class="kpi-value">${appsRes.meta?.total ?? apps.length}</div>
            <div class="kpi-sub">${selectedCount} selected offer(s)</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Profile Readiness</div>
            <div class="kpi-value">${s.profileCompletion || 0}%</div>
            <div class="kpi-sub">${s.hasResume ? 'PDF resume on file' : 'Resume not uploaded'}</div>
          </div>
        </div>

        <section class="panel">
          <div class="panel-header">
            <h2>Academic Readiness</h2>
            <button type="button" class="btn btn-outline btn-sm" id="go-prof">Edit Profile &amp; Resume</button>
          </div>
          <div class="panel-body">
            <div style="display:flex;justify-content:space-between;font-size:0.84rem;gap:1rem;flex-wrap:wrap;">
              <span class="tabular"><strong class="cell-strong">Roll No:</strong> ${window.UI.esc(s.rollNumber)} &middot; <strong class="cell-strong">Active Backlogs:</strong> ${s.activeBacklogs}</span>
              <span class="tabular text-gold" style="font-weight:600;">${s.profileCompletion || 0}% Complete</span>
            </div>
            <div class="progress-track"><div class="progress-fill" style="width:${s.profileCompletion || 0}%"></div></div>
            <div class="chip-list" style="margin-top:0.8rem;">
              ${(s.skills || []).length ? s.skills.map((sk) => `<span class="chip">${window.UI.esc(sk)}</span>`).join('') : '<span class="cell-sub">Add technical skills in Profile &amp; Resume.</span>'}
            </div>
          </div>
        </section>

        <div class="chart-grid">
          <section class="panel">
            <div class="panel-header">
              <h2>Eligible Opportunities</h2>
              <button type="button" class="btn btn-primary btn-sm" id="go-jobs">Browse All</button>
            </div>
            <div class="panel-body">
              ${eligibleJobs.length
                ? eligibleJobs.slice(0, 4).map((j) => `
                  <div class="ledger-row">
                    <div>
                      <div class="cell-strong">${window.UI.esc(j.title)}</div>
                      <div class="cell-sub tabular">${window.UI.esc(j.company?.companyName || '')} &middot; ${Number(j.packageLpa).toFixed(1)} LPA &middot; Due ${window.UI.formatDate(j.deadline)}</div>
                    </div>
                    ${j.hasApplied
                      ? window.UI.statusBadge(j.myApplication?.status || 'applied')
                      : `<button type="button" class="btn btn-sm btn-outline" data-quick-job="${j._id}">Details</button>`}
                  </div>`).join('')
                : window.UI.emptyHtml('No eligible roles matched yet', 'Open Job Opportunities to inspect specific eligibility requirements.')}
            </div>
          </section>

          <section class="panel">
            <div class="panel-header">
              <h2>Recent Applications</h2>
              <button type="button" class="btn btn-outline btn-sm" id="go-apps">View All</button>
            </div>
            <div class="panel-body">
              ${apps.length
                ? apps.map((a) => `
                  <div class="ledger-row">
                    <div>
                      <div class="cell-strong">${window.UI.esc(a.job?.title || 'Job')}</div>
                      <div class="cell-sub tabular">${window.UI.esc(a.company?.companyName || '')} &middot; ${window.UI.formatDate(a.appliedAt)}</div>
                    </div>
                    ${window.UI.statusBadge(a.status)}
                  </div>`).join('')
                : window.UI.emptyHtml('No applications submitted', 'Apply to an eligible opening to begin tracking outcomes.')}
            </div>
          </section>
        </div>
      `;

      document.getElementById('go-prof').addEventListener('click', () => setSection('profile'));
      document.getElementById('go-jobs').addEventListener('click', () => setSection('jobs'));
      document.getElementById('go-apps').addEventListener('click', () => setSection('applications'));
      content.querySelectorAll('button[data-quick-job]').forEach((b) =>
        b.addEventListener('click', () => {
          const found = eligibleJobs.find((j) => j._id === b.dataset.quickJob);
          if (found) openJobDetailModal(found, () => renderOverview());
        })
      );
    } catch (err) {
      content.innerHTML = `<div class="alert alert-danger">${window.UI.esc(err.message)}</div>`;
    }
  }

  async function renderJobs(filters = {}) {
    const { page = 1, search = '', workMode = '', branch = '', minPackage = '', sort = '-packageLpa', eligibleOnly = false } = filters;
    content.innerHTML = `
      <section class="panel">
        <div class="panel-header"><h2>Approved Job Opportunities</h2></div>
        <div class="panel-body">
          <div class="filter-bar">
            <input id="j-search" class="form-control search-input" placeholder="Search title, company, skills, location..." value="${window.UI.esc(search)}" />
            <select id="j-branch" class="form-control" aria-label="Filter by eligible branch">
              <option value="">All Branches</option>
              ${['CSE', 'IT', 'ECE', 'EEE', 'MECH', 'CIVIL', 'AIML', 'DS', 'CHEM', 'OTHER']
                .map((b) => `<option value="${b}" ${branch === b ? 'selected' : ''}>${b}</option>`)
                .join('')}
            </select>
            <select id="j-mode" class="form-control" aria-label="Filter by work mode">
              <option value="">All Modes</option>
              <option value="on-site" ${workMode === 'on-site' ? 'selected' : ''}>On-site</option>
              <option value="hybrid" ${workMode === 'hybrid' ? 'selected' : ''}>Hybrid</option>
              <option value="remote" ${workMode === 'remote' ? 'selected' : ''}>Remote</option>
            </select>
            <input id="j-pkg" type="number" step="0.5" min="0" class="form-control" style="max-width:130px;min-width:110px;" placeholder="Min LPA" value="${window.UI.esc(minPackage)}" aria-label="Minimum package in LPA" />
            <select id="j-sort" class="form-control" aria-label="Sort jobs">
              <option value="-packageLpa" ${sort === '-packageLpa' ? 'selected' : ''}>Highest Package</option>
              <option value="deadline" ${sort === 'deadline' ? 'selected' : ''}>Earliest Deadline</option>
              <option value="-createdAt" ${sort === '-createdAt' ? 'selected' : ''}>Newest First</option>
            </select>
            <label class="check-pill"><input type="checkbox" id="j-elig" ${eligibleOnly ? 'checked' : ''} /> Eligible Only</label>
            <button type="button" class="btn btn-primary btn-sm" id="j-apply-btn">Filter</button>
          </div>
          <div id="jobs-grid-wrap">${window.UI.loadingHtml('Evaluating eligibility criteria...')}</div>
        </div>
        <div class="pagination" id="jobs-pagination"></div>
      </section>
    `;

    document.getElementById('j-apply-btn').addEventListener('click', () => {
      renderJobs({
        page: 1,
        search: document.getElementById('j-search').value.trim(),
        branch: document.getElementById('j-branch').value,
        workMode: document.getElementById('j-mode').value,
        minPackage: document.getElementById('j-pkg').value.trim(),
        sort: document.getElementById('j-sort').value,
        eligibleOnly: document.getElementById('j-elig').checked,
      });
    });

    try {
      const qs = new URLSearchParams({ page, limit: 12, sort });
      if (search) qs.set('search', search);
      if (branch) qs.set('branch', branch);
      if (workMode) qs.set('workMode', workMode);
      if (minPackage) qs.set('minPackage', minPackage);
      if (eligibleOnly) qs.set('eligibleOnly', 'true');

      const res = await window.API.request(`/jobs?${qs}`);
      const jobs = res.data || [];
      const wrap = document.getElementById('jobs-grid-wrap');
      const pager = document.getElementById('jobs-pagination');

      if (!jobs.length) {
        wrap.innerHTML = window.UI.emptyHtml('No matching opportunities', 'Adjust your filters or uncheck "Eligible Only" to inspect all open roles.');
        window.UI.clearPagination(pager);
        return;
      }

      wrap.innerHTML = `<div class="jobs-grid">${jobs
        .map((j) => {
          const elig = j.eligibilityCheck || { eligible: false, reasons: [], checks: [] };
          return `
          <article class="job-card">
            <div class="job-card-head">
              <div style="display:flex;align-items:center;gap:0.65rem;">
                ${j.company?.logoUrl ? `<img src="${window.UI.esc(j.company.logoUrl)}" alt="${window.UI.esc(j.company.companyName)} logo" style="width:36px;height:36px;object-fit:contain;border:1px solid var(--border-subtle);padding:2px;background:#fff;flex-shrink:0;" />` : ''}
                <div>
                  <h4>${window.UI.esc(j.title)}</h4>
                  <div class="dossier-company">${window.UI.esc(j.company?.companyName || 'Recruiting Partner')}</div>
                </div>
              </div>
              <span class="job-package">${Number(j.packageLpa).toFixed(1)} LPA</span>
            </div>
            <div class="job-meta tabular">
              <span>${window.UI.esc(j.location)}</span>
              <span>${window.UI.esc(j.workMode)}</span>
              <span>${window.UI.esc(j.jobType)}</span>
              <span>Due ${window.UI.formatDate(j.deadline)}</span>
            </div>
            <div class="job-criteria">
              Min CGPA <strong>${j.eligibility?.minCgpa ?? 0}</strong> &middot; Max Backlogs <strong>${j.eligibility?.maxActiveBacklogs ?? 0}</strong>
              <div class="cell-sub">Branches: ${window.UI.esc((j.eligibility?.eligibleBranches || []).join(', '))}</div>
              ${(elig.matchingSkills || []).length || (elig.missingSkills || []).length
                ? `<div class="cell-sub" style="margin-top:0.25rem;">
                    ${(elig.matchingSkills || []).length ? `<span class="text-positive">Matched: ${window.UI.esc(elig.matchingSkills.join(', '))}</span>` : ''}
                    ${(elig.matchingSkills || []).length && (elig.missingSkills || []).length ? ' &middot; ' : ''}
                    ${(elig.missingSkills || []).length ? `<span class="text-negative">Missing: ${window.UI.esc(elig.missingSkills.join(', '))}</span>` : ''}
                  </div>`
                : ''}
            </div>
            ${(j.skillsRequired || []).length ? `<div class="chip-list">${j.skillsRequired.map((sk) => `<span class="chip">${window.UI.esc(sk)}</span>`).join('')}</div>` : ''}
            <div class="job-card-foot">
              ${j.hasApplied
                ? window.UI.statusBadge(j.myApplication?.status || 'applied')
                : elig.eligible
                  ? window.UI.statusBadge('eligible', 'Eligible')
                  : window.UI.statusBadge('rejected', `Not Eligible (${elig.reasons.length})`)}
              <div class="table-actions">
                <button type="button" class="btn btn-sm btn-outline" data-inspect="${j._id}">View Details</button>
                ${!j.hasApplied && elig.eligible ? `<button type="button" class="btn btn-sm btn-primary" data-apply-job="${j._id}">Apply Now</button>` : ''}
              </div>
            </div>
          </article>`;
        })
        .join('')}</div>`;

      wrap.querySelectorAll('button[data-inspect], button[data-apply-job]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.dataset.inspect || btn.dataset.applyJob;
          const job = jobs.find((x) => x._id === id);
          if (job) openJobDetailModal(job, () => renderJobs(filters));
        });
      });

      window.UI.renderPagination(pager, res.meta, (p) => renderJobs({ ...filters, page: p }));
    } catch (err) {
      document.getElementById('jobs-grid-wrap').innerHTML = `<div class="alert alert-danger">${window.UI.esc(err.message)}</div>`;
    }
  }

  function openJobDetailModal(job, onApplied) {
    const elig = job.eligibilityCheck || { eligible: false, reasons: [], checks: [] };
    window.UI.openModal({
      title: job.title,
      bodyHtml: `
        <div class="dossier-company" style="margin-bottom:0.75rem;">
          ${window.UI.esc(job.company?.companyName || '')}
          ${job.company?.website ? ` &middot; <a href="${window.UI.esc(job.company.website)}" target="_blank" rel="noopener noreferrer" class="btn-link" style="font-size:0.7rem;">Website</a>` : ''}
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:0.45rem;margin-bottom:1rem;">
          <span class="badge badge-gold">${Number(job.packageLpa).toFixed(1)} LPA</span>
          <span class="badge badge-neutral">${window.UI.esc(job.location)} (${window.UI.esc(job.workMode)})</span>
          <span class="badge badge-neutral">${window.UI.esc(job.jobType)}</span>
          <span class="badge badge-neutral">${job.openings || 1} Opening(s)</span>
          <span class="badge badge-info">Deadline: ${window.UI.formatDate(job.deadline)}</span>
        </div>
        <p style="font-size:0.9rem;color:var(--text-secondary);margin-top:0;line-height:1.68;">${window.UI.esc(job.description)}</p>
        ${job.requiredQualifications ? `<p style="font-size:0.84rem;margin:0 0 0.5rem;"><strong>Qualifications:</strong> ${window.UI.esc(job.requiredQualifications)}</p>` : ''}
        ${job.selectionRounds ? `<p style="font-size:0.84rem;margin:0 0 0.65rem;"><strong>Selection Rounds:</strong> ${window.UI.esc(job.selectionRounds)}</p>` : ''}
        ${(job.softSkillsRequired || []).length ? `<p style="font-size:0.84rem;margin:0 0 0.65rem;"><strong>Soft Skills:</strong> ${window.UI.esc(job.softSkillsRequired.join(', '))}</p>` : ''}
        ${(job.skillsRequired || []).length ? `<div class="chip-list" style="margin-bottom:1.1rem;">${job.skillsRequired.map((sk) => `<span class="chip">${window.UI.esc(sk)}</span>`).join('')}</div>` : ''}
        <div class="cell-strong" style="font-size:0.74rem;text-transform:uppercase;letter-spacing:0.1em;margin-bottom:0.65rem;">Automatic Eligibility Check</div>
        <div class="eligibility-list">
          ${(elig.checks || [])
            .map(
              (ch) => `
            <div class="elig-item ${ch.passed ? 'pass' : 'fail'}">
              <span class="elig-mark ${ch.passed ? 'text-positive' : 'text-negative'}">${ch.passed ? 'PASS' : 'FAIL'}</span>
              <div>
                <strong class="cell-strong">${window.UI.esc(ch.label)}</strong>
                <div class="cell-sub">${window.UI.esc(ch.message)}</div>
              </div>
            </div>`
            )
            .join('')}
        </div>
        ${!job.hasApplied && elig.eligible
          ? `<div class="form-group" style="margin-top:1.15rem;margin-bottom:0;">
              <label for="modal-cover-note">Cover Note (optional)</label>
              <textarea id="modal-cover-note" class="form-control" placeholder="Highlight relevant coursework, projects, or experience..."></textarea>
             </div>`
          : !elig.eligible && elig.reasons.length
            ? `<div class="alert alert-danger" style="margin-top:1.15rem;margin-bottom:0;"><strong>Not eligible:</strong> ${elig.reasons.map((r) => window.UI.esc(r)).join(' ')}</div>`
            : ''}
      `,
      footerHtml: `
        <button type="button" class="btn btn-outline btn-sm" id="m-close-btn">Close</button>
        ${job.hasApplied
          ? window.UI.statusBadge(job.myApplication?.status || 'applied', `Already ${job.myApplication?.status || 'applied'}`)
          : elig.eligible
            ? `<button type="button" class="btn btn-primary btn-sm" id="m-apply-btn">Submit Application</button>`
            : ''}
      `,
      onMount(backdrop) {
        backdrop.querySelector('#m-close-btn').addEventListener('click', window.UI.closeModal);
        const applyBtn = backdrop.querySelector('#m-apply-btn');
        if (applyBtn) {
          applyBtn.addEventListener('click', async () => {
            applyBtn.disabled = true;
            applyBtn.textContent = 'Submitting...';
            try {
              const coverNote = backdrop.querySelector('#modal-cover-note')?.value.trim() || '';
              await window.API.request(`/jobs/${job._id}/apply`, { method: 'POST', body: { coverNote } });
              window.UI.closeModal();
              window.UI.toast('Application submitted successfully.', 'success');
              onApplied();
            } catch (err) {
              window.UI.toast(err.message, 'error');
              applyBtn.disabled = false;
              applyBtn.textContent = 'Submit Application';
            }
          });
        }
      },
    });
  }

  async function renderApplications(page = 1, status = '') {
    content.innerHTML = `
      <section class="panel">
        <div class="panel-header"><h2>My Applications &amp; Results</h2></div>
        <div class="panel-body">
          <div class="filter-bar">
            <select id="st-app-status" class="form-control" aria-label="Filter applications by status">
              <option value="">All Statuses</option>
              ${['applied', 'shortlisted', 'selected', 'rejected']
                .map((s) => `<option value="${s}" ${status === s ? 'selected' : ''}>${s}</option>`)
                .join('')}
            </select>
            <button type="button" class="btn btn-outline btn-sm" id="st-app-btn">Filter</button>
          </div>
          <div id="st-apps-wrap">${window.UI.loadingHtml()}</div>
        </div>
        <div class="pagination" id="st-apps-pagination"></div>
      </section>
    `;

    document.getElementById('st-app-btn').addEventListener('click', () => {
      renderApplications(1, document.getElementById('st-app-status').value);
    });

    try {
      const qs = new URLSearchParams({ page, limit: 15 });
      if (status) qs.set('status', status);
      const res = await window.API.request(`/applications/my?${qs}`);
      const apps = res.data || [];
      const wrap = document.getElementById('st-apps-wrap');
      const pager = document.getElementById('st-apps-pagination');

      if (!apps.length) {
        wrap.innerHTML = window.UI.emptyHtml('No applications found', 'Browse open opportunities to submit an application.');
        window.UI.clearPagination(pager);
        return;
      }

      wrap.innerHTML = apps
        .map(
          (a) => `
        <article class="dossier-card" style="margin-bottom:1.1rem;">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:0.75rem;">
            <div>
              <h3>${window.UI.esc(a.job?.title || 'Job Posting')}</h3>
              <div class="dossier-company" style="margin-top:0.2rem;">${window.UI.esc(a.company?.companyName || '')} &middot; ${Number(a.job?.packageLpa || 0).toFixed(1)} LPA &middot; ${window.UI.esc(a.job?.location || '')}</div>
              <div class="cell-sub tabular">Applied ${window.UI.formatDateTime(a.appliedAt)}</div>
            </div>
            <div style="display:flex;align-items:center;gap:0.65rem;">
              ${window.UI.statusBadge(a.status)}
              ${a.status === 'applied' ? `<button type="button" class="btn btn-sm btn-danger" data-withdraw="${a._id}" data-title="${window.UI.esc(a.job?.title || 'this job')}">Withdraw</button>` : ''}
            </div>
          </div>
          ${a.coverNote ? `<div class="cell-sub" style="padding:0.6rem 0.85rem;background:var(--bg-ivory);border-left:2px solid var(--gold);color:var(--text-secondary);"><strong>Cover Note:</strong> ${window.UI.esc(a.coverNote)}</div>` : ''}
          ${a.interview?.isScheduled ? `<div class="alert alert-info" style="font-size:0.84rem;margin:0.65rem 0 0;">
            <strong>Interview:</strong> ${window.UI.esc(a.interview.round || 'Interview')} (${window.UI.esc(a.interview.mode || 'virtual')})
            ${a.interview.scheduledAt ? ` &middot; ${window.UI.formatDateTime(a.interview.scheduledAt)}` : ''}
            &middot; Result: ${window.UI.statusBadge(a.interview.result || 'pending')}
            ${a.interview.locationOrLink ? `<div class="cell-sub"><strong>Venue / Link:</strong> ${window.UI.esc(a.interview.locationOrLink)}</div>` : ''}
            ${a.interview.interviewer ? `<div class="cell-sub"><strong>Interviewer:</strong> ${window.UI.esc(a.interview.interviewer)}</div>` : ''}
            ${a.interview.feedback ? `<div class="cell-sub"><strong>Feedback:</strong> ${window.UI.esc(a.interview.feedback)}</div>` : ''}
          </div>` : ''}
          <div class="timeline">
            ${(a.statusHistory || [])
              .map(
                (h) => `
              <div class="timeline-item">
                <div><strong class="cell-strong">${window.UI.esc(h.status.toUpperCase())}</strong> <span class="cell-sub tabular">&middot; ${window.UI.formatDateTime(h.changedAt)} (${window.UI.esc(h.changedByRole)})</span></div>
                ${h.note ? `<div class="cell-sub">${window.UI.esc(h.note)}</div>` : ''}
              </div>`
              )
              .join('')}
          </div>
        </article>`
        )
        .join('');

      wrap.querySelectorAll('button[data-withdraw]').forEach((btn) => {
        btn.addEventListener('click', () => {
          window.UI.confirmModal({
            title: 'Withdraw Application',
            message: `Withdraw your submitted application for "${btn.dataset.title}"?`,
            confirmLabel: 'Withdraw',
            danger: true,
            onConfirm: async () => {
              await window.API.request(`/applications/${btn.dataset.withdraw}/withdraw`, { method: 'PATCH' });
              window.UI.toast('Application withdrawn.', 'success');
              renderApplications(page, status);
            },
          });
        });
      });

      window.UI.renderPagination(pager, res.meta, (p) => renderApplications(p, status));
    } catch (err) {
      document.getElementById('st-apps-wrap').innerHTML = `<div class="alert alert-danger">${window.UI.esc(err.message)}</div>`;
    }
  }

  async function renderProfile() {
    content.innerHTML = window.UI.loadingHtml();
    try {
      const s = await refreshStudent();
      content.innerHTML = `
        <div class="chart-grid" style="grid-template-columns:1.35fr 0.85fr;">
          <section class="panel">
        <div class="panel-header"><h2>Academic &amp; Personal Profile</h2>${demoMode ? window.UI.statusBadge((s.profileCompletion || 0) >= 80 ? 'active' : 'pending', `${s.profileCompletion ?? 0}% Complete`) : window.UI.statusBadge(s.verificationStatus || (s.isVerified ? 'verified' : 'pending'))}</div>
            <div class="panel-body">
              <div class="progress-track" style="margin:0 0 0.75rem;"><div class="progress-fill" style="width:${s.profileCompletion ?? 0}%"></div></div>
              ${(s.missingProfileFields || []).length ? `<div class="alert alert-info" style="font-size:0.82rem;"><strong>Missing Details:</strong> ${window.UI.esc(s.missingProfileFields.join(', '))}</div>` : `<div class="alert alert-success" style="font-size:0.82rem;"><strong>Profile Complete:</strong> All key academic and resume details are filled in.</div>`}
              <form id="st-profile-form">
                <div class="form-grid">
                  <div class="form-group"><label>Full Name *</label><input name="name" class="form-control" required value="${window.UI.esc(s.user?.name || '')}" /></div>
                  <div class="form-group"><label>Roll Number *</label><input name="rollNumber" class="form-control" required value="${window.UI.esc(s.rollNumber)}" /></div>
                  <div class="form-group"><label>Branch *</label>
                    <select name="branch" class="form-control">
                      ${['CSE', 'IT', 'ECE', 'EEE', 'MECH', 'CIVIL', 'AIML', 'DS', 'CHEM', 'OTHER']
                        .map((b) => `<option value="${b}" ${s.branch === b ? 'selected' : ''}>${b}</option>`)
                        .join('')}
                    </select>
                  </div>
                  <div class="form-group"><label>Specialization</label><input name="specialization" class="form-control" maxlength="100" value="${window.UI.esc(s.specialization || '')}" placeholder="e.g., AI &amp; Cloud Systems" /></div>
                  <div class="form-group"><label>CGPA (0&ndash;10) *</label><input name="cgpa" type="number" step="0.01" min="0" max="10" class="form-control" required value="${s.cgpa}" /></div>
                  <div class="form-group"><label>Passing Year *</label><input name="passingYear" type="number" min="2000" max="2050" class="form-control" required value="${s.passingYear}" /></div>
                  <div class="form-group"><label>Active Backlogs</label><input name="activeBacklogs" type="number" min="0" max="50" class="form-control" value="${s.activeBacklogs}" /></div>
                  <div class="form-group"><label>Phone</label><input name="phone" class="form-control" value="${window.UI.esc(s.phone || '')}" /></div>
                  <div class="form-group full"><label>Technical Skills (comma separated)</label><input name="skills" class="form-control" value="${window.UI.esc((s.skills || []).join(', '))}" placeholder="Java, Node.js, MongoDB, React" /></div>
                  <div class="form-group full"><label>Soft Skills (comma separated)</label><input name="softSkills" class="form-control" value="${window.UI.esc((s.softSkills || []).join(', '))}" placeholder="Communication, Leadership, Teamwork" /></div>
                  <div class="form-group full"><label>Certifications (comma separated)</label><input name="certifications" class="form-control" value="${window.UI.esc((s.certifications || []).join(', '))}" placeholder="AWS Cloud Practitioner, MongoDB Developer" /></div>
                  <div class="form-group"><label>LinkedIn URL (https://...)</label><input name="linkedinUrl" type="url" class="form-control" value="${window.UI.esc(s.linkedinUrl || '')}" placeholder="https://linkedin.com/in/..." /></div>
                  <div class="form-group"><label>GitHub URL (https://...)</label><input name="githubUrl" type="url" class="form-control" value="${window.UI.esc(s.githubUrl || '')}" placeholder="https://github.com/..." /></div>
                  <div class="form-group full"><label>Summary / Bio</label><textarea name="bio" class="form-control">${window.UI.esc(s.bio || '')}</textarea></div>
                </div>

                <div class="profile-subsection">
                  <h3 class="profile-subsection-title">Education Details (Used in Resume Format)</h3>
                </div>
                <div class="form-grid">
                  <div class="form-group full">
                    <label>College / University Name</label>
                    <input name="collegeName" class="form-control" maxlength="150" value="${window.UI.esc(s.collegeName || '')}" placeholder="e.g., Your College / University Name" />
                  </div>
                  <div class="form-group">
                    <label>Class XII / Intermediate School Name</label>
                    <input name="class12School" class="form-control" maxlength="150" value="${window.UI.esc(s.class12School || '')}" placeholder="e.g., Narayana Junior College" />
                  </div>
                  <div class="form-group">
                    <label>Class XII Board</label>
                    <input name="class12Board" class="form-control" maxlength="80" value="${window.UI.esc(s.class12Board || '')}" placeholder="e.g., CBSE / State Board" />
                  </div>
                  <div class="form-group">
                    <label>Class XII Passing Year</label>
                    <input name="class12Year" class="form-control" maxlength="10" value="${window.UI.esc(s.class12Year || '')}" placeholder="e.g., 2023" />
                  </div>
                  <div class="form-group">
                    <label>Class XII Percentage / CGPA</label>
                    <input name="class12Score" class="form-control" maxlength="30" value="${window.UI.esc(s.class12Score || '')}" placeholder="e.g., 94.5% or 9.6 CGPA" />
                  </div>
                  <div class="form-group">
                    <label>Class X / School Name</label>
                    <input name="class10School" class="form-control" maxlength="150" value="${window.UI.esc(s.class10School || '')}" placeholder="e.g., Delhi Public School" />
                  </div>
                  <div class="form-group">
                    <label>Class X Board</label>
                    <input name="class10Board" class="form-control" maxlength="80" value="${window.UI.esc(s.class10Board || '')}" placeholder="e.g., CBSE / ICSE / SSC" />
                  </div>
                  <div class="form-group">
                    <label>Class X Passing Year</label>
                    <input name="class10Year" class="form-control" maxlength="10" value="${window.UI.esc(s.class10Year || '')}" placeholder="e.g., 2021" />
                  </div>
                  <div class="form-group">
                    <label>Class X Percentage / CGPA</label>
                    <input name="class10Score" class="form-control" maxlength="30" value="${window.UI.esc(s.class10Score || '')}" placeholder="e.g., 95.2% or 9.8 CGPA" />
                  </div>
                </div>

                <div class="profile-subsection">
                  <h3 class="profile-subsection-title">Projects</h3>
                  <button type="button" class="btn btn-outline btn-sm" id="add-project-btn">+ Add Project</button>
                </div>
                <div id="projects-list"></div>

                <div class="profile-subsection">
                  <h3 class="profile-subsection-title">Internship Details</h3>
                  <button type="button" class="btn btn-outline btn-sm" id="add-internship-btn">+ Add Internship</button>
                </div>
                <div id="internships-list"></div>

                <button type="submit" class="btn btn-primary" style="margin-top:0.5rem;">Save Academic Profile</button>
              </form>
            </div>
          </section>

          <section class="panel">
            <div class="panel-header"><h2>Curriculum Vitae (PDF)</h2></div>
            <div class="panel-body">
              <div style="margin-bottom:1.15rem;">
                <div class="kpi-label" style="margin-bottom:0.5rem;">Current Document</div>
                ${s.hasResume && s.resume
                  ? `<div class="alert alert-success">
                      <strong>${window.UI.esc(s.resume.originalFilename)}</strong><br/>
                      <span class="tabular" style="font-size:0.78rem;">${(s.resume.sizeBytes / 1024).toFixed(1)} KB &middot; Uploaded ${window.UI.formatDateTime(s.resume.uploadedAt)}</span>
                    </div>
                    <button type="button" class="btn btn-outline btn-sm" id="dl-my-resume">Download Current PDF</button>`
                  : `<div class="alert alert-warning">No resume uploaded yet. Please upload a valid PDF under 2 MB.</div>`}
              </div>
              <form id="resume-upload-form">
                <div class="form-group">
                  <label for="resume-file">Upload PDF Resume (Max 2 MB)</label>
                  <input type="file" id="resume-file" name="resume" accept="application/pdf,.pdf" class="form-control" required />
                  <span class="form-hint">Validated via Multer and server-side %PDF- magic-byte signature verification. Stored privately outside public web assets.</span>
                </div>
                <button type="submit" id="resume-submit-btn" class="btn btn-primary" style="width:100%;">Upload PDF Resume</button>
              </form>

              <div class="resume-format-box">
                <div class="kpi-label">Recommended Resume Format</div>
                <ul class="resume-checklist">
                  <li><strong>File type &amp; size:</strong> Single-column, ATS-friendly A4 <strong>PDF</strong> (&le; 2 MB).</li>
                  <li><strong>Naming:</strong> <code>${window.UI.esc(s.rollNumber)}_FullName_Resume.pdf</code></li>
                  <li><strong>Sections:</strong> Header, Summary, Education, Skills, Projects, Experience, Certifications.</li>
                </ul>
                <div style="display:flex;gap:0.5rem;flex-wrap:wrap;">
                  <button type="button" class="btn btn-outline btn-sm" id="open-resume-format-btn" style="flex:1;">View &amp; Edit Resume Format</button>
                  <button type="button" class="btn btn-outline btn-sm" id="open-resume-guide-btn">Blank Guide</button>
                </div>
              </div>
            </div>
          </section>
        </div>
      `;

      document.getElementById('open-resume-format-btn').addEventListener('click', () => openResumeFormatModal(s, 'prefilled'));
      document.getElementById('open-resume-guide-btn').addEventListener('click', () => openResumeFormatModal(s, 'blank'));

      const projectsListEl = document.getElementById('projects-list');
      const addProjectRow = (item = {}) => {
        const currentCount = projectsListEl.querySelectorAll('.project-entry').length;
        if (currentCount >= 15) {
          window.UI.toast('You can add up to 15 projects.', 'warning');
          return;
        }
        const row = document.createElement('div');
        row.className = 'internship-entry project-entry';
        row.innerHTML = `
          <div class="internship-entry-head">
            <span class="proj-label">Project #${currentCount + 1}</span>
            <button type="button" class="btn-link remove-project-btn" style="color:var(--status-negative);font-size:0.76rem;">Remove</button>
          </div>
          <div class="form-grid" style="margin-bottom:0;">
            <div class="form-group"><label>Project Title</label><input data-pfield="title" class="form-control" maxlength="120" value="${window.UI.esc(item.title || '')}" placeholder="e.g., Campus Placement Portal" /></div>
            <div class="form-group"><label>Tech Stack</label><input data-pfield="techStack" class="form-control" maxlength="200" value="${window.UI.esc(item.techStack || '')}" placeholder="Node.js, Express, MongoDB" /></div>
            <div class="form-group full"><label>Project Link (optional)</label><input data-pfield="link" class="form-control" maxlength="200" value="${window.UI.esc(item.link || '')}" placeholder="https://github.com/..." /></div>
            <div class="form-group full" style="margin-bottom:0;"><label>Description</label><textarea data-pfield="description" class="form-control" maxlength="600" rows="2" placeholder="What you built and key outcomes...">${window.UI.esc(item.description || '')}</textarea></div>
          </div>
        `;
        row.querySelector('.remove-project-btn').addEventListener('click', () => {
          row.remove();
          projectsListEl.querySelectorAll('.proj-label').forEach((lbl, idx) => {
            lbl.textContent = `Project #${idx + 1}`;
          });
        });
        projectsListEl.appendChild(row);
      };
      (Array.isArray(s.projects) ? s.projects : []).forEach((item) => addProjectRow(item));
      document.getElementById('add-project-btn').addEventListener('click', () => addProjectRow({}));

      const internshipsListEl = document.getElementById('internships-list');
      const addInternshipRow = (item = {}) => {
        const currentCount = internshipsListEl.querySelectorAll('.internship-entry').length;
        if (currentCount >= 10) {
          window.UI.toast('You can add up to 10 internship entries.', 'warning');
          return;
        }
        const row = document.createElement('div');
        row.className = 'internship-entry';
        row.innerHTML = `
          <div class="internship-entry-head">
            <span class="intern-label">Internship #${currentCount + 1}</span>
            <button type="button" class="btn-link remove-internship-btn" style="color:var(--status-negative);font-size:0.76rem;">Remove</button>
          </div>
          <div class="form-grid" style="margin-bottom:0;">
            <div class="form-group"><label>Role / Position</label><input data-field="role" class="form-control" maxlength="100" value="${window.UI.esc(item.role || '')}" placeholder="e.g., Backend Developer Intern" /></div>
            <div class="form-group"><label>Company / Organization</label><input data-field="company" class="form-control" maxlength="120" value="${window.UI.esc(item.company || '')}" placeholder="e.g., Acme Software Pvt. Ltd." /></div>
            <div class="form-group full"><label>Duration / Dates</label><input data-field="duration" class="form-control" maxlength="60" value="${window.UI.esc(item.duration || '')}" placeholder="e.g., May 2026 - Jul 2026 (2 Months)" /></div>
            <div class="form-group full" style="margin-bottom:0;"><label>Key Highlights (one bullet per line)</label><textarea data-field="description" class="form-control" maxlength="600" rows="2" placeholder="Built REST APIs using Node.js and MongoDB&#10;Improved query latency by 30%">${window.UI.esc(item.description || '')}</textarea></div>
          </div>
        `;
        row.querySelector('.remove-internship-btn').addEventListener('click', () => {
          row.remove();
          internshipsListEl.querySelectorAll('.intern-label').forEach((lbl, idx) => {
            lbl.textContent = `Internship #${idx + 1}`;
          });
        });
        internshipsListEl.appendChild(row);
      };

      const existingInternships = Array.isArray(s.internships) ? s.internships : [];
      existingInternships.forEach((item) => addInternshipRow(item));
      document.getElementById('add-internship-btn').addEventListener('click', () => addInternshipRow({}));

      document.getElementById('st-profile-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const projects = Array.from(projectsListEl.querySelectorAll('.project-entry'))
          .map((row) => ({
            title: row.querySelector('[data-pfield="title"]').value.trim(),
            techStack: row.querySelector('[data-pfield="techStack"]').value.trim(),
            link: row.querySelector('[data-pfield="link"]').value.trim(),
            description: row.querySelector('[data-pfield="description"]').value.trim(),
          }))
          .filter((item) => item.title || item.techStack || item.description || item.link);
        const internships = Array.from(internshipsListEl.querySelectorAll('.internship-entry'))
          .map((row) => ({
            role: row.querySelector('[data-field="role"]').value.trim(),
            company: row.querySelector('[data-field="company"]').value.trim(),
            duration: row.querySelector('[data-field="duration"]').value.trim(),
            description: row.querySelector('[data-field="description"]').value.trim(),
          }))
          .filter((item) => item.role || item.company || item.duration || item.description);
        try {
          const resp = await window.API.request('/students/me', {
            method: 'PUT',
            body: {
              name: fd.get('name').trim(),
              rollNumber: fd.get('rollNumber').trim(),
              branch: fd.get('branch'),
              cgpa: Number(fd.get('cgpa')),
              passingYear: Number(fd.get('passingYear')),
              activeBacklogs: Number(fd.get('activeBacklogs')) || 0,
              skills: String(fd.get('skills') || '').split(',').map((sk) => sk.trim()).filter(Boolean),
              specialization: fd.get('specialization').trim(),
              softSkills: String(fd.get('softSkills') || '').split(',').map((sk) => sk.trim()).filter(Boolean),
              certifications: String(fd.get('certifications') || '').split(',').map((sk) => sk.trim()).filter(Boolean),
              projects,
              phone: fd.get('phone').trim(),
              linkedinUrl: fd.get('linkedinUrl').trim(),
              githubUrl: fd.get('githubUrl').trim(),
              bio: fd.get('bio').trim(),
              collegeName: fd.get('collegeName').trim(),
              class12School: fd.get('class12School').trim(),
              class12Board: fd.get('class12Board').trim(),
              class12Year: fd.get('class12Year').trim(),
              class12Score: fd.get('class12Score').trim(),
              class10School: fd.get('class10School').trim(),
              class10Board: fd.get('class10Board').trim(),
              class10Year: fd.get('class10Year').trim(),
              class10Score: fd.get('class10Score').trim(),
              internships,
            },
          });
          window.UI.toast(resp.message, 'success');
          renderProfile();
        } catch (err) {
          window.UI.toast(err.message, 'error');
        }
      });

      const dlBtn = document.getElementById('dl-my-resume');
      if (dlBtn) {
        dlBtn.addEventListener('click', () =>
          window.API.downloadFile('/students/me/resume', `${s.rollNumber}_resume.pdf`).catch((err) => window.UI.toast(err.message, 'error'))
        );
      }

      document.getElementById('resume-upload-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const file = document.getElementById('resume-file').files[0];
        if (!file) return;
        if (file.size > 2 * 1024 * 1024) {
          window.UI.toast('File exceeds the 2 MB limit.', 'error');
          return;
        }
        const btn = document.getElementById('resume-submit-btn');
        btn.disabled = true;
        btn.textContent = 'Validating & Uploading...';
        try {
          const fd = new FormData();
          fd.append('resume', file);
          await window.API.request('/students/me/resume', { method: 'POST', body: fd, isFormData: true });
          window.UI.toast('Resume uploaded and verified.', 'success');
          renderProfile();
        } catch (err) {
          window.UI.toast(err.message, 'error');
          btn.disabled = false;
          btn.textContent = 'Upload PDF Resume';
        }
      });
    } catch (err) {
      content.innerHTML = `<div class="alert alert-danger">${window.UI.esc(err.message)}</div>`;
    }
  }

  async function renderOffers() {
    content.innerHTML = window.UI.loadingHtml('Loading your placement offers...');
    try {
      const res = await window.API.request('/offers/my');
      const offers = res.data || [];

      if (!offers.length) {
        content.innerHTML = `<section class="panel"><div class="panel-header"><h2>My Placement Offers</h2></div><div class="panel-body">${window.UI.emptyHtml('No placement offers yet', 'Offers issued by verified companies will appear here once you are selected.')}</div></section>`;
        return;
      }

      content.innerHTML = offers
        .map(
          (o) => `
        <article class="dossier-card" style="margin-bottom:1.15rem;">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:0.75rem;">
            <div>
              <h3>${window.UI.esc(o.designation)} ${o.isTestOffer ? `<span class="badge badge-gold">TEST OFFER</span>` : ''}</h3>
              <div class="dossier-company">${window.UI.esc(o.company?.companyName || 'Company')} &middot; ${Number(o.packageLpa).toFixed(1)} LPA &middot; ${window.UI.esc(o.location)}</div>
              <div class="cell-sub tabular">Employment: ${window.UI.esc(o.jobType)} &middot; Joining: ${window.UI.formatDate(o.joiningDate)} &middot; Respond by: ${window.UI.formatDate(o.acceptanceDeadline)}</div>
            </div>
            <div style="display:flex;align-items:center;gap:0.6rem;flex-wrap:wrap;">
              ${window.UI.statusBadge(o.status)}
              ${o.hasOfferLetter ? `<button type="button" class="btn btn-sm btn-outline" data-st-dl-offer="${o._id}">Download Offer Letter PDF</button>` : ''}
            </div>
          </div>
          ${o.instructions ? `<div class="alert alert-info" style="font-size:0.85rem;margin-top:0.8rem;"><strong>Instructions:</strong> ${window.UI.esc(o.instructions)}</div>` : ''}
          ${o.studentResponseNote ? `<div class="cell-sub" style="margin-top:0.5rem;"><strong>Your response note:</strong> ${window.UI.esc(o.studentResponseNote)}</div>` : ''}
          ${o.withdrawnReason ? `<div class="alert alert-warning" style="font-size:0.84rem;margin-top:0.65rem;"><strong>Withdrawn:</strong> ${window.UI.esc(o.withdrawnReason)}</div>` : ''}
          ${o.status === 'sent' ? `<div style="display:flex;gap:0.65rem;margin-top:0.9rem;flex-wrap:wrap;">
            <button type="button" class="btn btn-primary btn-sm" data-offer-accept="${o._id}">Accept Offer</button>
            <button type="button" class="btn btn-danger btn-sm" data-offer-decline="${o._id}">Decline Offer</button>
          </div>` : ''}
        </article>`
        )
        .join('');

      content.querySelectorAll('button[data-st-dl-offer]').forEach((b) =>
        b.addEventListener('click', () => window.API.downloadFile(`/offers/${b.dataset.stDlOffer}/letter`, 'offer_letter.pdf').catch((e) => window.UI.toast(e.message, 'error')))
      );

      const handleDecision = (offerId, decision) => {
        window.UI.confirmModal({
          title: decision === 'accept' ? 'Accept Placement Offer' : 'Decline Placement Offer',
          message: decision === 'accept'
            ? 'Confirm accepting this placement offer? The recruiter will be notified immediately.'
            : 'Are you sure you want to decline this placement offer? This action cannot be undone.',
          confirmLabel: decision === 'accept' ? 'Accept Offer' : 'Decline Offer',
          danger: decision === 'decline',
          onConfirm: async () => {
            await window.API.request(`/offers/${offerId}/respond`, { method: 'PATCH', body: { decision } });
            window.UI.toast(`Offer ${decision === 'accept' ? 'accepted' : 'declined'}.`, 'success');
            renderOffers();
          },
        });
      };

      content.querySelectorAll('button[data-offer-accept]').forEach((b) =>
        b.addEventListener('click', () => handleDecision(b.dataset.offerAccept, 'accept'))
      );
      content.querySelectorAll('button[data-offer-decline]').forEach((b) =>
        b.addEventListener('click', () => handleDecision(b.dataset.offerDecline, 'decline'))
      );
    } catch (err) {
      content.innerHTML = `<div class="alert alert-danger">${window.UI.esc(err.message)}</div>`;
    }
  }

  async function renderNotifications() {
    content.innerHTML = window.UI.loadingHtml('Loading notifications...');
    try {
      const res = await window.API.request('/notifications/my?limit=60');
      const { items = [], unreadCount = 0 } = res.data || {};
      content.innerHTML = `
        <section class="panel">
          <div class="panel-header">
            <h2>Notifications (${unreadCount} unread)</h2>
            ${unreadCount > 0 ? `<button type="button" class="btn btn-outline btn-sm" id="notif-read-all">Mark All Read</button>` : ''}
          </div>
          <div class="panel-body">
            ${items.length ? items.map((n) => `
              <div class="ledger-row" style="${n.isRead ? 'opacity:0.75;' : 'border-left:3px solid var(--gold);padding-left:0.85rem;'}">
                <div>
                  <div class="cell-strong">${window.UI.esc(n.title)} ${!n.isRead ? '<span class="badge badge-gold">NEW</span>' : ''}</div>
                  <div class="cell-sub" style="margin-top:0.2rem;color:var(--text-secondary);">${window.UI.esc(n.message)}</div>
                  <div class="cell-sub tabular" style="margin-top:0.2rem;">${window.UI.formatDateTime(n.createdAt)}</div>
                </div>
                ${!n.isRead ? `<button type="button" class="btn btn-sm btn-outline" data-mark-read="${n._id}">Mark Read</button>` : ''}
              </div>
            `).join('') : window.UI.emptyHtml('No notifications yet', 'Updates about verification, interviews, and offers will appear here.')}
          </div>
        </section>
      `;

      const readAllBtn = document.getElementById('notif-read-all');
      if (readAllBtn) {
        readAllBtn.addEventListener('click', async () => {
          await window.API.request('/notifications/read-all', { method: 'PATCH' });
          renderNotifications();
          refreshUnreadBadge();
        });
      }
      content.querySelectorAll('button[data-mark-read]').forEach((b) =>
        b.addEventListener('click', async () => {
          await window.API.request(`/notifications/${b.dataset.markRead}/read`, { method: 'PATCH' });
          renderNotifications();
          refreshUnreadBadge();
        })
      );
    } catch (err) {
      content.innerHTML = `<div class="alert alert-danger">${window.UI.esc(err.message)}</div>`;
    }
  }

  async function renderDrives() {
    content.innerHTML = `
      <section class="panel">
        <div class="panel-header"><h2>Scheduled Campus Placement Drives</h2></div>
        <div class="panel-body" id="st-drives-wrap">${window.UI.loadingHtml()}</div>
      </section>
    `;
    try {
      const res = await window.API.request('/drives');
      const drives = res.data || [];
      document.getElementById('st-drives-wrap').innerHTML = drives.length
        ? `<div class="table-wrap"><table>
            <thead><tr><th>Drive Title</th><th>Company</th><th>Date</th><th>Venue</th><th>Mode</th><th class="text-right">Package</th><th class="text-right">Min CGPA</th><th>Branches</th><th>Status</th></tr></thead>
            <tbody>${drives
              .map(
                (d) => `<tr>
                  <td class="cell-strong">${window.UI.esc(d.drive_title)}</td>
                  <td>${window.UI.esc(d.company_name)}</td>
                  <td class="tabular nowrap">${window.UI.formatDate(d.drive_date)}</td>
                  <td>${window.UI.esc(d.location)}</td>
                  <td><span class="badge badge-gold">${window.UI.esc(d.mode)}</span></td>
                  <td class="text-right tabular cell-strong">${Number(d.package_lpa || 0).toFixed(1)} LPA</td>
                  <td class="text-right tabular">${Number(d.min_cgpa || 0).toFixed(1)}</td>
                  <td>${window.UI.esc(d.eligible_branches)}</td>
                  <td>${window.UI.statusBadge(d.status)}</td>
                </tr>`
              )
              .join('')}</tbody>
          </table></div>`
        : window.UI.emptyHtml('No placement drives scheduled');
    } catch (err) {
      document.getElementById('st-drives-wrap').innerHTML = `<div class="alert alert-danger">${window.UI.esc(err.message)}</div>`;
    }
  }

  function buildResumeSheetHtml(s, mode) {
    const esc = window.UI.esc;
    const isBlank = mode === 'blank';
    const fullName = isBlank ? '[FULL NAME]' : (s.user?.name || 'Your Full Name');
    const roll = isBlank ? '[ROLL NUMBER]' : (s.rollNumber || 'BT24CSE001');
    const branch = isBlank ? '[BRANCH]' : (s.branch || 'CSE');
    const year = isBlank ? '[YEAR]' : (s.passingYear || '2027');
    const cgpa = isBlank ? '[X.XX]' : Number(s.cgpa || 0).toFixed(2);
    const backlogs = isBlank ? '[0]' : String(s.activeBacklogs ?? 0);
    const email = isBlank ? 'you@university.edu' : (s.user?.email || 'you@university.edu');
    const phone = isBlank ? '+91-XXXXXXXXXX' : (s.phone || '+91-XXXXXXXXXX');
    const linkedin = isBlank ? 'linkedin.com/in/your-handle' : (s.linkedinUrl ? s.linkedinUrl.replace(/^https?:\/\//i, '') : 'linkedin.com/in/your-handle');
    const github = isBlank ? 'github.com/your-handle' : (s.githubUrl ? s.githubUrl.replace(/^https?:\/\//i, '') : 'github.com/your-handle');
    const skillsList = !isBlank && Array.isArray(s.skills) && s.skills.length
      ? s.skills.join(', ')
      : '[e.g., Java, Python, JavaScript, React, Node.js, Express, MongoDB, SQL, Git]';
    const summaryText = !isBlank && s.bio && s.bio.trim()
      ? s.bio.trim()
      : '[2–3 concise lines summarizing your B.Tech specialization, strongest technical skills, notable project impact, and target placement role.]';

    const collegeName = !isBlank && s.collegeName ? s.collegeName : '[College / University Name]';
    const c12School = !isBlank && s.class12School ? s.class12School : '';
    const c12Board = !isBlank && s.class12Board ? s.class12Board : '';
    const c12Year = !isBlank && s.class12Year ? s.class12Year : '';
    const c12Score = !isBlank && s.class12Score ? s.class12Score : '';
    const c12Sub = [c12Board, c12Score].filter(Boolean).join(' • ');

    const c10School = !isBlank && s.class10School ? s.class10School : '';
    const c10Board = !isBlank && s.class10Board ? s.class10Board : '';
    const c10Year = !isBlank && s.class10Year ? s.class10Year : '';
    const c10Score = !isBlank && s.class10Score ? s.class10Score : '';
    const c10Sub = [c10Board, c10Score].filter(Boolean).join(' • ');

    const internshipsArr = !isBlank && Array.isArray(s.internships) ? s.internships : [];
    const internshipsHtml = internshipsArr.length
      ? internshipsArr
          .map((item) => {
            const titleLine = [item.role || 'Intern', item.company || 'Organization'].join(' — ');
            const bullets = String(item.description || '')
              .split(/\r?\n/)
              .map((line) => line.replace(/^[-•*]\s*/, '').trim())
              .filter(Boolean);
            return `
              <div class="rs-item">
                <div class="rs-row"><strong>${esc(titleLine)}</strong><span class="rs-muted">${esc(item.duration || '')}</span></div>
                ${bullets.length ? `<ul class="rs-list">${bullets.map((b) => `<li>${esc(b)}</li>`).join('')}</ul>` : ''}
              </div>`;
          })
          .join('')
      : `<div class="rs-item">
          <div class="rs-row"><strong>[Role Title &mdash; Organization Name]</strong><span class="rs-muted">[Start &ndash; End Date]</span></div>
          <ul class="rs-list">
            <li class="rs-placeholder">[1–2 bullets describing deliverables, team collaboration, and measurable outcomes. Add internships in your Profile to auto-fill.]</li>
          </ul>
        </div>`;

    const contactParts = [phone, email, linkedin, github].map((p) => esc(p)).join(' &bull; ');

    return `
      <div class="resume-sheet" id="editable-resume-sheet" contenteditable="true" spellcheck="true">
        <div class="rs-header">
          <h1 class="rs-name">${esc(fullName)}</h1>
          <div class="rs-subtitle">B.Tech ${esc(branch)} &bull; Roll No: ${esc(roll)} &bull; Class of ${esc(year)}</div>
          <div class="rs-contact">${contactParts}</div>
        </div>

        <div class="rs-section">
          <h2 class="rs-section-title">Career Summary</h2>
          <p style="margin:0;font-size:0.79rem;">${esc(summaryText)}</p>
        </div>

        <div class="rs-section">
          <h2 class="rs-section-title">Education</h2>
          <div class="rs-item">
            <div class="rs-row"><strong>${esc(collegeName)} &mdash; B.Tech in ${esc(branch)}</strong><span>${isBlank ? '20XX &ndash; 20XX' : `${Number(year) - 4} &ndash; ${esc(year)}`}</span></div>
            <div class="rs-muted">CGPA: ${esc(cgpa)} / 10.0 &bull; Active Backlogs: ${esc(backlogs)}</div>
          </div>
          <div class="rs-item">
            <div class="rs-row"><strong>${c12School ? `Senior Secondary (Class XII) &mdash; ${esc(c12School)}` : '[Senior Secondary / Class XII &mdash; School Name]'}</strong><span>${c12Year ? esc(c12Year) : '[Year]'}</span></div>
            <div class="rs-muted ${c12Sub ? '' : 'rs-placeholder'}">${c12Sub ? esc(c12Sub) : '[Board Name &bull; Percentage / CGPA]'}</div>
          </div>
          <div class="rs-item">
            <div class="rs-row"><strong>${c10School ? `Secondary (Class X) &mdash; ${esc(c10School)}` : '[Secondary / Class X &mdash; School Name]'}</strong><span>${c10Year ? esc(c10Year) : '[Year]'}</span></div>
            <div class="rs-muted ${c10Sub ? '' : 'rs-placeholder'}">${c10Sub ? esc(c10Sub) : '[Board Name &bull; Percentage / CGPA]'}</div>
          </div>
        </div>

        <div class="rs-section">
          <h2 class="rs-section-title">Technical Skills</h2>
          <p style="margin:0;font-size:0.79rem;"><strong>Core Skills &amp; Tools:</strong> ${esc(skillsList)}</p>
          <p style="margin:0.18rem 0 0;font-size:0.79rem;"><strong>Coursework:</strong> <span class="rs-placeholder">[Data Structures &amp; Algorithms, DBMS, Operating Systems, Computer Networks, OOP]</span></p>
        </div>

        <div class="rs-section">
          <h2 class="rs-section-title">Projects</h2>
          <div class="rs-item">
            <div class="rs-row"><strong>[Project Title 1 &mdash; Tech Stack Used]</strong><span class="rs-muted">[Month Year]</span></div>
            <ul class="rs-list">
              <li class="rs-placeholder">[Action verb + what you built + technical stack (e.g., Built a REST API with Node.js, Express, and MongoDB serving 5+ roles with JWT auth).]</li>
              <li class="rs-placeholder">[Measurable impact or key engineering challenge solved (e.g., Reduced query latency by 40% using compound indexes).]</li>
            </ul>
          </div>
          <div class="rs-item">
            <div class="rs-row"><strong>[Project Title 2 &mdash; Tech Stack Used]</strong><span class="rs-muted">[Month Year]</span></div>
            <ul class="rs-list">
              <li class="rs-placeholder">[Describe core functionality, database/architecture choices, and deployment or GitHub link.]</li>
              <li class="rs-placeholder">[Highlight testing, security, or user-facing result with concrete numbers.]</li>
            </ul>
          </div>
        </div>

        <div class="rs-section">
          <h2 class="rs-section-title">Internships &amp; Experience</h2>
          ${internshipsHtml}
        </div>

        <div class="rs-section" style="margin-bottom:0;">
          <h2 class="rs-section-title">Certifications &amp; Achievements</h2>
          <ul class="rs-list">
            <li class="rs-placeholder">[Certification Name &mdash; Issuing Platform / Year (e.g., AWS Cloud Practitioner, 2026)]</li>
            <li class="rs-placeholder">[Hackathon, coding contest rank, scholarship, or student club leadership role]</li>
          </ul>
        </div>
      </div>
    `;
  }

  function printResumeSheet(sheetEl, docTitle) {
    const printWin = window.open('', '_blank', 'width=900,height=750');
    if (!printWin) {
      window.UI.toast('Popup blocked. Please allow popups for this site to print/save as PDF.', 'warning');
      return;
    }

    const safeTitle = window.UI.esc(docTitle || 'Campus_Resume');
    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${safeTitle}</title>
  <style>
    @page { size: A4; margin: 12mm 14mm; }
    * { box-sizing: border-box; }
    body { margin: 0; padding: 0; background: #fff; color: #14181f; font-family: Arial, Helvetica, sans-serif; }
    .resume-sheet { width: 100%; max-width: 100%; padding: 0; box-shadow: none; font-size: 9.8pt; line-height: 1.42; }
    .rs-header { text-align: center; border-bottom: 1.8pt solid #0b1f3a; padding-bottom: 7pt; margin-bottom: 10pt; }
    .rs-name { margin: 0; font-family: Georgia, serif; font-size: 19pt; font-weight: 700; color: #0b1f3a; }
    .rs-subtitle { margin: 3pt 0 3pt; font-size: 9.2pt; font-weight: 600; color: #374151; }
    .rs-contact { font-size: 8.8pt; color: #374151; }
    .rs-section { margin-bottom: 9pt; page-break-inside: avoid; }
    .rs-section-title { margin: 0 0 4pt; font-size: 9pt; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: #0b1f3a; border-bottom: 0.8pt solid #cbd5e1; padding-bottom: 1.8pt; }
    .rs-row { display: flex; justify-content: space-between; align-items: baseline; gap: 8pt; font-size: 9.3pt; }
    .rs-item { margin-bottom: 5pt; }
    .rs-muted { color: #4b5563; font-size: 8.6pt; }
    .rs-list { margin: 2pt 0 0; padding-left: 14pt; font-size: 9pt; }
    .rs-list li { margin-bottom: 2pt; }
    .rs-placeholder { color: #4b5563; font-style: italic; }
    p { margin: 0; font-size: 9.1pt; }
  </style>
</head>
<body>${sheetEl.outerHTML.replace(/\s+contenteditable="true"/gi, '')}</body>
</html>`;

    printWin.document.open();
    printWin.document.write(html);
    printWin.document.close();
    printWin.focus();
    setTimeout(() => {
      printWin.print();
    }, 250);
  }

  function openResumeFormatModal(student, initialMode = 'prefilled') {
    let mode = initialMode;
    const fileLabel = `${student.rollNumber || 'Student'}_${String(student.user?.name || 'Resume').trim().replace(/\s+/g, '_')}_Resume`;

    window.UI.openModal({
      title: 'Campus Placement Resume Format (A4 PDF)',
      size: 'lg',
      bodyHtml: `
        <div class="resume-toolbar">
          <div class="resume-mode-tabs" role="tablist" aria-label="Resume template mode">
            <button type="button" class="resume-mode-btn ${mode === 'prefilled' ? 'active' : ''}" data-mode="prefilled">Pre-filled with My Profile</button>
            <button type="button" class="resume-mode-btn ${mode === 'blank' ? 'active' : ''}" data-mode="blank">Blank Guide Template</button>
          </div>
          <span class="form-hint" style="margin:0;">Click any text below to edit before saving as PDF.</span>
        </div>
        <div class="resume-sheet-wrap" id="resume-sheet-container">
          ${buildResumeSheetHtml(student, mode)}
        </div>
      `,
      footerHtml: `
        <button type="button" class="btn btn-outline btn-sm" id="rf-close-btn">Close</button>
        <button type="button" class="btn btn-primary btn-sm" id="rf-print-btn">Print / Save as PDF</button>
      `,
      onMount(backdrop) {
        const container = backdrop.querySelector('#resume-sheet-container');
        backdrop.querySelectorAll('.resume-mode-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            mode = btn.dataset.mode;
            backdrop.querySelectorAll('.resume-mode-btn').forEach((b) => b.classList.toggle('active', b === btn));
            container.innerHTML = buildResumeSheetHtml(student, mode);
          });
        });
        backdrop.querySelector('#rf-close-btn').addEventListener('click', window.UI.closeModal);
        backdrop.querySelector('#rf-print-btn').addEventListener('click', () => {
          const sheet = backdrop.querySelector('#editable-resume-sheet');
          if (sheet) printResumeSheet(sheet, fileLabel);
        });
      },
    });
  }

  await refreshStudent().catch(() => {});
  setSection(window.location.hash.replace('#', '') || 'overview');
})();
