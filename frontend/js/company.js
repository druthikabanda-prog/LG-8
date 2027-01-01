(async function initCompanyDashboard() {
  window.UI.initStaticIcons();
  window.Auth.setupDashboardShell();
  const session = await window.Auth.requireRole('company');
  if (!session) return;

  const content = document.getElementById('content-area');
  const pageTitle = document.getElementById('page-title');
  const approvalPill = document.getElementById('company-approval-pill');
  const navButtons = document.querySelectorAll('.nav-item[data-section]');

  const BRANCHES = ['CSE', 'IT', 'ECE', 'EEE', 'MECH', 'CIVIL', 'AIML', 'DS', 'CHEM', 'OTHER'];

  const demoMode = session.demoMode !== false;

  function companyStatusBadge(c) {
    if (!demoMode) {
      const label = c.approvalStatus === 'approved' ? 'Verified' : c.approvalStatus === 'rejected' ? 'Rejected' : 'Pending';
      return window.UI.statusBadge(c.approvalStatus, label);
    }
    return c.profileComplete
      ? window.UI.statusBadge('active', 'Active · Profile Complete')
      : window.UI.statusBadge('pending', 'Active · Profile Incomplete');
  }

  let companyProfile = null;
  async function refreshCompany() {
    const res = await window.API.request('/companies/me');
    companyProfile = res.data;
    if (approvalPill) {
      approvalPill.innerHTML = companyStatusBadge(companyProfile);
    }
    return companyProfile;
  }

  const titles = {
    overview: 'Recruiter Overview',
    'post-job': 'Post Job Opening',
    jobs: 'My Job Postings',
    applicants: 'Applicants & Resumes',
    offers: 'Placement Offers',
    profile: 'Company Profile',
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
    else if (valid === 'post-job') renderPostJob();
    else if (valid === 'jobs') renderJobs();
    else if (valid === 'applicants') renderApplicants();
    else if (valid === 'offers') renderOffers();
    else if (valid === 'profile') renderProfile();
  }

  navButtons.forEach((btn) => btn.addEventListener('click', () => setSection(btn.dataset.section)));

  async function renderOverview() {
    content.innerHTML = window.UI.loadingHtml();
    try {
      const c = await refreshCompany();
      const s = c.stats || {};
      content.innerHTML = `
        ${!demoMode && !c.isApproved
          ? `<div class="alert alert-warning"><strong>Approval ${window.UI.esc(c.approvalStatus)}:</strong> Your company account must be approved by a Placement Officer before posting job openings. ${window.UI.esc(c.approvalNotes || '')}</div>`
          : !c.profileComplete
            ? `<div class="alert alert-info"><strong>Profile Incomplete:</strong> Add your company description, contact details, and logo in Company Profile so students can recognize your brand.</div>`
            : `<div class="alert alert-success"><strong>Active Recruiter:</strong> ${window.UI.esc(c.companyName)} is ready to publish openings, schedule interviews, and issue placement offers.</div>`}
        <div class="kpi-grid">
          <div class="kpi-card">
            <div class="kpi-label">Jobs Posted</div>
            <div class="kpi-value">${s.jobCount || 0}</div>
            <div class="kpi-sub">${s.approvedJobCount || 0} live approved</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Total Applicants</div>
            <div class="kpi-value">${s.applicationCount || 0}</div>
            <div class="kpi-sub">Scoped to your roles</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Selected Candidates</div>
            <div class="kpi-value text-positive">${s.selectedCount || 0}</div>
            <div class="kpi-sub">Confirmed offers</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Account Status</div>
            <div style="margin-top:0.35rem;">${companyStatusBadge(c)}</div>
            <div class="kpi-sub">${window.UI.esc(c.location)}</div>
          </div>
        </div>
        <section class="panel">
          <div class="panel-header"><h2>Quick Actions</h2></div>
          <div class="panel-body" style="display:flex;gap:0.75rem;flex-wrap:wrap;">
            <button type="button" class="btn btn-primary btn-sm" id="qa-post">Post a Job</button>
            <button type="button" class="btn btn-outline btn-sm" id="qa-apps">Review Applicants</button>
            <button type="button" class="btn btn-outline btn-sm" id="qa-prof">Update Company Profile</button>
          </div>
        </section>
      `;
      document.getElementById('qa-post').addEventListener('click', () => setSection('post-job'));
      document.getElementById('qa-apps').addEventListener('click', () => setSection('applicants'));
      document.getElementById('qa-prof').addEventListener('click', () => setSection('profile'));
    } catch (err) {
      content.innerHTML = `<div class="alert alert-danger">${window.UI.esc(err.message)}</div>`;
    }
  }

  function buildJobFormHtml(job = null) {
    const defaultDeadline = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
    const selectedBranches = job?.eligibility?.eligibleBranches || ['CSE', 'IT', 'AIML'];
    const deadlineVal = job?.deadline ? new Date(job.deadline).toISOString().slice(0, 10) : defaultDeadline;

    return `
      <div class="form-grid">
        <div class="form-group"><label>Job Title *</label><input name="title" class="form-control" required value="${window.UI.esc(job?.title || '')}" placeholder="e.g., Backend Engineer" /></div>
        <div class="form-group"><label>Location *</label><input name="location" class="form-control" required value="${window.UI.esc(job?.location || companyProfile?.location || '')}" /></div>
        <div class="form-group"><label>Package (LPA) *</label><input name="packageLpa" type="number" step="0.1" min="0" class="form-control" required value="${job?.packageLpa ?? ''}" placeholder="0.0" /></div>
        <div class="form-group"><label>Openings</label><input name="openings" type="number" min="1" class="form-control" value="${job?.openings ?? 1}" /></div>
        <div class="form-group"><label>Work Mode</label><select name="workMode" class="form-control">
          <option value="on-site" ${job?.workMode === 'on-site' ? 'selected' : ''}>On-site</option>
          <option value="hybrid" ${!job || job?.workMode === 'hybrid' ? 'selected' : ''}>Hybrid</option>
          <option value="remote" ${job?.workMode === 'remote' ? 'selected' : ''}>Remote</option>
        </select></div>
        <div class="form-group"><label>Job Type</label><select name="jobType" class="form-control">
          <option value="full-time" ${job?.jobType === 'full-time' ? 'selected' : ''}>Full-time</option>
          <option value="internship" ${job?.jobType === 'internship' ? 'selected' : ''}>Internship</option>
          <option value="internship-ppo" ${job?.jobType === 'internship-ppo' ? 'selected' : ''}>Internship + PPO</option>
        </select></div>
        <div class="form-group"><label>Application Deadline *</label><input name="deadline" type="date" class="form-control" required value="${deadlineVal}" /></div>
        <div class="form-group"><label>Required Technical Skills (comma separated)</label><input name="skillsRequired" class="form-control" value="${window.UI.esc((job?.skillsRequired || []).join(', '))}" placeholder="Node.js, SQL, Git" /></div>
        <div class="form-group"><label>Required Soft Skills &amp; Qualities</label><input name="softSkillsRequired" class="form-control" value="${window.UI.esc((job?.softSkillsRequired || []).join(', '))}" placeholder="Communication, Teamwork, Problem Solving" /></div>
        <div class="form-group"><label>Required Qualifications</label><input name="requiredQualifications" class="form-control" value="${window.UI.esc(job?.requiredQualifications || '')}" placeholder="e.g., B.Tech / B.E. with strong DSA fundamentals" /></div>
        <div class="form-group full"><label>Selection Rounds</label><input name="selectionRounds" class="form-control" value="${window.UI.esc(job?.selectionRounds || '')}" placeholder="e.g., Online Assessment → Technical Interview → HR Round" /></div>
        <div class="form-group full"><label>Job Description *</label><textarea name="description" class="form-control" required placeholder="Responsibilities, technical stack, and selection stages...">${window.UI.esc(job?.description || '')}</textarea></div>
        <div class="form-group"><label>Minimum CGPA (0&ndash;10)</label><input name="minCgpa" type="number" step="0.1" min="0" max="10" class="form-control" value="${job?.eligibility?.minCgpa ?? 7.0}" /></div>
        <div class="form-group"><label>Max Active Backlogs</label><input name="maxActiveBacklogs" type="number" min="0" max="20" class="form-control" value="${job?.eligibility?.maxActiveBacklogs ?? 0}" /></div>
        <div class="form-group"><label>Eligible Passing Years (comma separated)</label><input name="passingYears" class="form-control" value="${window.UI.esc((job?.eligibility?.passingYears || [2027]).join(', '))}" /></div>
        <div class="form-group" style="justify-content:center;gap:0.4rem;">
          <label class="check-pill" style="width:fit-content;">
            <input type="checkbox" name="requireSkillsMatch" ${job?.eligibility?.requireSkillsMatch ? 'checked' : ''} /> Make Technical Skills Mandatory
          </label>
          ${!demoMode ? `<label class="check-pill" style="width:fit-content;">
            <input type="checkbox" name="requireVerifiedProfile" ${job?.eligibility?.requireVerifiedProfile !== false ? 'checked' : ''} /> Require Verified Profile
          </label>` : ''}
        </div>
        <div class="form-group full">
          <label>Eligible Branches *</label>
          <div class="branch-checks">
            ${BRANCHES.map((b) => `<label class="check-pill"><input type="checkbox" name="branches" value="${b}" ${selectedBranches.includes(b) ? 'checked' : ''} /> ${b}</label>`).join('')}
          </div>
        </div>
      </div>
    `;
  }

  function extractJobPayload(form) {
    const fd = new FormData(form);
    const selectedBranches = Array.from(form.querySelectorAll('input[name="branches"]:checked')).map((el) => el.value);
    if (!selectedBranches.length) {
      throw new Error('Select at least one eligible branch.');
    }
    const passingYears = String(fd.get('passingYears') || '')
      .split(',')
      .map((y) => Number.parseInt(y.trim(), 10))
      .filter((y) => y >= 2000 && y <= 2050);

    return {
      title: fd.get('title').trim(),
      location: fd.get('location').trim(),
      packageLpa: Number(fd.get('packageLpa')),
      openings: Number(fd.get('openings')) || 1,
      workMode: fd.get('workMode'),
      jobType: fd.get('jobType'),
      deadline: fd.get('deadline'),
      description: fd.get('description').trim(),
      skillsRequired: String(fd.get('skillsRequired') || '').split(',').map((s) => s.trim()).filter(Boolean),
      softSkillsRequired: String(fd.get('softSkillsRequired') || '').split(',').map((s) => s.trim()).filter(Boolean),
      requiredQualifications: String(fd.get('requiredQualifications') || '').trim(),
      selectionRounds: String(fd.get('selectionRounds') || '').trim(),
      eligibility: {
        minCgpa: Number(fd.get('minCgpa')) || 0,
        maxActiveBacklogs: Number(fd.get('maxActiveBacklogs')) || 0,
        eligibleBranches: selectedBranches,
        passingYears,
        requireVerifiedProfile: Boolean(form.querySelector('input[name="requireVerifiedProfile"]')?.checked),
        requireSkillsMatch: Boolean(form.querySelector('input[name="requireSkillsMatch"]')?.checked),
      },
    };
  }

  async function renderPostJob() {
    await refreshCompany().catch(() => {});
    if (!demoMode && (!companyProfile || !companyProfile.isApproved)) {
      content.innerHTML = `<div class="alert alert-warning"><strong>Action Locked:</strong> Your company registration status is <strong>${window.UI.esc(companyProfile?.approvalStatus || 'pending')}</strong>. Job creation becomes available after Placement Officer approval.</div>`;
      return;
    }

    content.innerHTML = `
      <section class="panel">
        <div class="panel-header"><h2>Post a Job Opening</h2><span class="badge ${demoMode ? 'badge-positive' : 'badge-pending'}">${demoMode ? 'Publishes Immediately' : 'Requires Officer Approval'}</span></div>
        <div class="panel-body">
          <form id="post-job-form">
            ${buildJobFormHtml(null)}
            <button type="submit" class="btn btn-primary" style="margin-top:0.5rem;">${demoMode ? 'Publish Job Opening' : 'Submit Opening for Review'}</button>
          </form>
        </div>
      </section>
    `;

    document.getElementById('post-job-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const payload = extractJobPayload(e.target);
        const resp = await window.API.request('/jobs', { method: 'POST', body: payload });
        window.UI.toast(resp.message || 'Job opening published.', 'success');
        setSection('jobs');
      } catch (err) {
        window.UI.toast(err.message, 'error');
      }
    });
  }

  function openEditJobModal(job, onSaved) {
    window.UI.openModal({
      title: `Edit Opening — ${job.title}`,
      bodyHtml: `
        ${!demoMode ? `<div class="alert alert-info" style="font-size:0.82rem;">Editing an approved or rejected job resets its status to <strong>pending</strong> for Placement Officer re-approval.</div>` : `<div class="alert alert-info" style="font-size:0.82rem;">Changes to salary package, eligibility, or job details update immediately in the student portal.</div>`}
        <form id="edit-job-form">
          ${buildJobFormHtml(job)}
          <div style="display:flex;justify-content:flex-end;gap:0.6rem;margin-top:0.75rem;">
            <button type="button" class="btn btn-outline btn-sm" id="edit-job-cancel">Cancel</button>
            <button type="submit" class="btn btn-primary btn-sm">Save Changes</button>
          </div>
        </form>
      `,
      onMount(backdrop) {
        backdrop.querySelector('#edit-job-cancel').addEventListener('click', window.UI.closeModal);
        backdrop.querySelector('#edit-job-form').addEventListener('submit', async (e) => {
          e.preventDefault();
          try {
            const payload = extractJobPayload(e.target);
            await window.API.request(`/jobs/${job._id}`, { method: 'PUT', body: payload });
            window.UI.closeModal();
            window.UI.toast('Job updated successfully.', 'success');
            onSaved();
          } catch (err) {
            window.UI.toast(err.message, 'error');
          }
        });
      },
    });
  }

  async function renderJobs(page = 1, status = '') {
    content.innerHTML = `
      <section class="panel">
        <div class="panel-header">
          <h2>My Job Postings</h2>
          <button type="button" class="btn btn-primary btn-sm" id="co-new-job">Post a Job</button>
        </div>
        <div class="panel-body">
          <div class="filter-bar">
            <select id="co-job-status" class="form-control" aria-label="Filter jobs by status">
              <option value="">All Statuses</option>
              <option value="pending" ${status === 'pending' ? 'selected' : ''}>Pending</option>
              <option value="approved" ${status === 'approved' ? 'selected' : ''}>Approved</option>
              <option value="rejected" ${status === 'rejected' ? 'selected' : ''}>Rejected</option>
              <option value="closed" ${status === 'closed' ? 'selected' : ''}>Closed</option>
            </select>
            <button type="button" class="btn btn-outline btn-sm" id="co-job-apply">Filter</button>
          </div>
          <div id="co-jobs-wrap">${window.UI.loadingHtml()}</div>
        </div>
        <div class="pagination" id="co-jobs-pagination"></div>
      </section>
    `;
    document.getElementById('co-new-job').addEventListener('click', () => setSection('post-job'));
    document.getElementById('co-job-apply').addEventListener('click', () => {
      renderJobs(1, document.getElementById('co-job-status').value);
    });

    try {
      const qs = new URLSearchParams({ page, limit: 15 });
      if (status) qs.set('status', status);
      const res = await window.API.request(`/jobs?${qs}`);
      const jobs = res.data || [];
      const wrap = document.getElementById('co-jobs-wrap');
      const pager = document.getElementById('co-jobs-pagination');

      if (!jobs.length) {
        wrap.innerHTML = window.UI.emptyHtml('No job postings found', 'Create a job opening to start receiving applications.');
        window.UI.clearPagination(pager);
        return;
      }

      wrap.innerHTML = `<div class="table-wrap"><table>
        <thead><tr><th>Title</th><th>Location</th><th class="text-right">Package</th><th>Deadline</th><th>Eligibility</th><th class="text-right">Applicants</th><th>Status</th><th>Actions</th></tr></thead>
        <tbody>${jobs
          .map(
            (j) => `<tr>
              <td class="cell-strong">${window.UI.esc(j.title)}</td>
              <td>${window.UI.esc(j.location)}</td>
              <td class="text-right tabular cell-strong">${Number(j.packageLpa).toFixed(1)} LPA</td>
              <td class="tabular nowrap">${window.UI.formatDate(j.deadline)}</td>
              <td style="font-size:0.78rem;">CGPA &ge; ${j.eligibility?.minCgpa ?? 0}<div class="cell-sub">${window.UI.esc((j.eligibility?.eligibleBranches || []).join(', '))}</div></td>
              <td class="text-right tabular">${j.applicantCount ?? 0}</td>
              <td>${window.UI.statusBadge(j.status)}</td>
              <td>
                <div class="table-actions">
                  <button type="button" class="btn btn-sm btn-outline" data-edit-job="${j._id}">Edit</button>
                  ${demoMode && j.status !== 'approved' ? `<button type="button" class="btn btn-sm btn-success" data-publish-job="${j._id}">Publish</button>` : ''}
                  ${j.status !== 'closed' ? `<button type="button" class="btn btn-sm btn-outline" data-close-job="${j._id}">Close</button>` : ''}
                  <button type="button" class="btn btn-sm btn-danger" data-del-job="${j._id}" data-title="${window.UI.esc(j.title)}">Delete</button>
                </div>
              </td>
            </tr>`
          )
          .join('')}</tbody>
      </table></div>`;

      wrap.querySelectorAll('button[data-edit-job]').forEach((b) => {
        b.addEventListener('click', () => {
          const found = jobs.find((x) => x._id === b.dataset.editJob);
          if (found) openEditJobModal(found, () => renderJobs(page, status));
        });
      });
      wrap.querySelectorAll('button[data-publish-job]').forEach((b) =>
        b.addEventListener('click', async () => {
          try {
            await window.API.request(`/jobs/${b.dataset.publishJob}`, { method: 'PUT', body: { status: 'approved' } });
            window.UI.toast('Job published and visible in student portal.', 'success');
            renderJobs(page, status);
          } catch (err) {
            window.UI.toast(err.message, 'error');
          }
        })
      );
      wrap.querySelectorAll('button[data-close-job]').forEach((b) =>
        b.addEventListener('click', () => {
          window.UI.confirmModal({
            title: 'Close Job Posting',
            message: 'Closing stops new student applications while keeping existing records intact.',
            confirmLabel: 'Close Opening',
            onConfirm: async () => {
              await window.API.request(`/jobs/${b.dataset.closeJob}`, { method: 'PUT', body: { status: 'closed' } });
              window.UI.toast('Job posting closed.', 'success');
              renderJobs(page, status);
            },
          });
        })
      );
      wrap.querySelectorAll('button[data-del-job]').forEach((b) =>
        b.addEventListener('click', () => {
          window.UI.confirmModal({
            title: 'Delete Job Posting',
            message: `Remove "${b.dataset.title}"? If students have already applied, it will be safely closed to preserve application history.`,
            confirmLabel: 'Confirm Delete',
            danger: true,
            onConfirm: async () => {
              const resp = await window.API.request(`/jobs/${b.dataset.delJob}`, { method: 'DELETE' });
              window.UI.toast(resp.message, 'success');
              renderJobs(page, status);
            },
          });
        })
      );

      window.UI.renderPagination(pager, res.meta, (p) => renderJobs(p, status));
    } catch (err) {
      document.getElementById('co-jobs-wrap').innerHTML = `<div class="alert alert-danger">${window.UI.esc(err.message)}</div>`;
    }
  }

  function openCandidateModal(app) {
    const s = app.student || {};
    const u = s.user || {};
    window.UI.openModal({
      title: u.name || 'Candidate Dossier',
      bodyHtml: `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:0.75rem;margin-bottom:1rem;flex-wrap:wrap;">
          <div>
            <div class="cell-strong tabular">${window.UI.esc(s.rollNumber || '')} &middot; ${window.UI.esc(s.branch || '')} &middot; Batch ${s.passingYear || ''}</div>
            <div class="cell-sub">${window.UI.esc(u.email || '')} ${s.phone ? `&middot; ${window.UI.esc(s.phone)}` : ''}</div>
          </div>
          ${window.UI.statusBadge(app.status)}
        </div>
        <div class="kpi-grid" style="grid-template-columns:repeat(3,1fr);margin-bottom:1rem;">
          <div class="kpi-card" style="padding:0.9rem;"><div class="kpi-label">CGPA</div><div class="kpi-value" style="font-size:1.45rem;">${Number(s.cgpa || 0).toFixed(2)}</div></div>
          <div class="kpi-card" style="padding:0.9rem;"><div class="kpi-label">Backlogs</div><div class="kpi-value" style="font-size:1.45rem;">${s.activeBacklogs ?? 0}</div></div>
          <div class="kpi-card" style="padding:0.9rem;"><div class="kpi-label">Verified</div><div style="margin-top:0.25rem;">${window.UI.statusBadge(s.isVerified ? 'verified' : 'unverified')}</div></div>
        </div>
        ${s.bio ? `<p style="font-size:0.88rem;color:var(--text-secondary);margin-top:0;">${window.UI.esc(s.bio)}</p>` : ''}
        ${(s.skills || []).length ? `<div class="chip-list" style="margin-bottom:0.65rem;">${s.skills.map((sk) => `<span class="chip">${window.UI.esc(sk)}</span>`).join('')}</div>` : ''}
        ${(s.softSkills || []).length ? `<p style="font-size:0.82rem;margin:0 0 0.75rem;"><strong>Soft Skills:</strong> ${window.UI.esc(s.softSkills.join(', '))}</p>` : ''}
        ${(s.projects || []).length ? `<div style="margin-bottom:0.85rem;"><div class="kpi-label" style="margin-bottom:0.3rem;">Projects</div>${s.projects.map((p) => `<div class="cell-sub" style="margin-bottom:0.25rem;"><strong>${window.UI.esc(p.title || 'Project')}</strong> ${p.techStack ? `(${window.UI.esc(p.techStack)})` : ''} ${p.description ? `— ${window.UI.esc(p.description)}` : ''}</div>`).join('')}</div>` : ''}
        ${app.coverNote ? `<div class="alert alert-info" style="font-size:0.84rem;"><strong>Cover Note:</strong> ${window.UI.esc(app.coverNote)}</div>` : ''}
        ${s.linkedinUrl || s.githubUrl ? `<div style="display:flex;gap:1rem;font-size:0.82rem;margin-bottom:1rem;">
          ${s.linkedinUrl ? `<a class="btn-link" href="${window.UI.esc(s.linkedinUrl)}" target="_blank" rel="noopener noreferrer">LinkedIn</a>` : ''}
          ${s.githubUrl ? `<a class="btn-link" href="${window.UI.esc(s.githubUrl)}" target="_blank" rel="noopener noreferrer">GitHub</a>` : ''}
        </div>` : ''}
        <div class="cell-strong" style="font-size:0.78rem;text-transform:uppercase;letter-spacing:0.08em;">Status Timeline</div>
        <div class="timeline">
          ${(app.statusHistory || [])
            .map(
              (h) => `<div class="timeline-item">
                <div><strong>${window.UI.esc(h.status.toUpperCase())}</strong> <span class="cell-sub">&middot; ${window.UI.formatDateTime(h.changedAt)} (${window.UI.esc(h.changedByRole)})</span></div>
                ${h.note ? `<div class="cell-sub">${window.UI.esc(h.note)}</div>` : ''}
              </div>`
            )
            .join('')}
        </div>
      `,
      footerHtml: `
        <button type="button" class="btn btn-outline btn-sm" id="cand-close">Close</button>
        ${app.hasResume || s.hasResume ? `<button type="button" class="btn btn-primary btn-sm" id="cand-dl">Download Resume PDF</button>` : ''}
      `,
      onMount(bd) {
        bd.querySelector('#cand-close').addEventListener('click', window.UI.closeModal);
        const dl = bd.querySelector('#cand-dl');
        if (dl) {
          dl.addEventListener('click', () =>
            window.API.downloadFile(`/applications/${app._id}/resume`, `${s.rollNumber || 'candidate'}_resume.pdf`).catch((e) => window.UI.toast(e.message, 'error'))
          );
        }
      },
    });
  }

  function openInterviewModal(app, onDone) {
    const iv = app.interview || {};
    const dtVal = iv.scheduledAt ? new Date(iv.scheduledAt).toISOString().slice(0, 16) : '';
    window.UI.openModal({
      title: `Interview — ${app.student?.user?.name || 'Candidate'}`,
      bodyHtml: `
        <form id="iv-form">
          <div class="form-grid">
            <div class="form-group"><label>Interview Round</label><input name="round" class="form-control" value="${window.UI.esc(iv.round || 'Technical Interview')}" required /></div>
            <div class="form-group"><label>Mode</label>
              <select name="mode" class="form-control">
                ${['virtual', 'on-campus', 'hybrid'].map((m) => `<option value="${m}" ${(iv.mode || 'virtual') === m ? 'selected' : ''}>${m}</option>`).join('')}
              </select>
            </div>
            <div class="form-group"><label>Date &amp; Time</label><input name="scheduledAt" type="datetime-local" class="form-control" value="${window.UI.esc(dtVal)}" /></div>
            <div class="form-group"><label>Interviewer Name</label><input name="interviewer" class="form-control" value="${window.UI.esc(iv.interviewer || '')}" placeholder="e.g., Senior Engineering Lead" /></div>
            <div class="form-group full"><label>Meeting Link / Campus Room</label><input name="locationOrLink" class="form-control" value="${window.UI.esc(iv.locationOrLink || '')}" placeholder="https://meet.google.com/... or Seminar Hall B" /></div>
            <div class="form-group full"><label>Interview Instructions</label><textarea name="notes" class="form-control" rows="2" placeholder="Join 10 minutes early, keep ID &amp; resume ready...">${window.UI.esc(iv.notes || '')}</textarea></div>
            <div class="form-group"><label>Interview Result</label>
              <select name="result" class="form-control">
                ${['pending', 'passed', 'failed', 'rescheduled', 'no-show'].map((r) => `<option value="${r}" ${(iv.result || 'pending') === r ? 'selected' : ''}>${r}</option>`).join('')}
              </select>
            </div>
            <div class="form-group"><label>Feedback / Notes</label><input name="feedback" class="form-control" value="${window.UI.esc(iv.feedback || '')}" placeholder="Summary of performance..." /></div>
          </div>
          <div style="display:flex;justify-content:flex-end;gap:0.6rem;">
            <button type="button" class="btn btn-outline btn-sm" id="iv-cancel">Cancel</button>
            <button type="submit" class="btn btn-primary btn-sm">Save Interview</button>
          </div>
        </form>
      `,
      onMount(bd) {
        bd.querySelector('#iv-cancel').addEventListener('click', window.UI.closeModal);
        bd.querySelector('#iv-form').addEventListener('submit', async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          const payload = {
            round: fd.get('round').trim(),
            mode: fd.get('mode'),
            interviewer: fd.get('interviewer').trim(),
            locationOrLink: fd.get('locationOrLink').trim(),
            notes: fd.get('notes').trim(),
            result: fd.get('result'),
            feedback: fd.get('feedback').trim(),
          };
          const dtRaw = fd.get('scheduledAt');
          if (dtRaw) payload.scheduledAt = new Date(dtRaw).toISOString();
          try {
            await window.API.request(`/applications/${app._id}/interview`, { method: 'PATCH', body: payload });
            window.UI.closeModal();
            window.UI.toast('Interview details saved and student notified.', 'success');
            if (onDone) onDone();
          } catch (err) {
            window.UI.toast(err.message, 'error');
          }
        });
      },
    });
  }

  function openIssueOfferModal(app, onDone) {
    const s = app.student || {};
    const u = s.user || {};
    const j = app.job || {};
    const defaultJoin = new Date(Date.now() + 86400000 * 30).toISOString().slice(0, 10);
    const defaultDeadline = new Date(Date.now() + 86400000 * 7).toISOString().slice(0, 10);

    window.UI.openModal({
      title: 'Issue Placement Offer',
      bodyHtml: `
        <form id="offer-issue-form">
          <div class="form-grid">
            <div class="form-group"><label>Student Name *</label><input name="studentName" class="form-control" required value="${window.UI.esc(u.name || '')}" /></div>
            <div class="form-group"><label>Job Designation *</label><input name="designation" class="form-control" required value="${window.UI.esc(j.title || '')}" /></div>
            <div class="form-group"><label>Annual Salary Package (LPA) *</label><input name="packageLpa" type="number" step="0.1" min="0" max="500" class="form-control" required value="${Number(j.packageLpa || 0)}" /></div>
            <div class="form-group"><label>Job Location *</label><input name="location" class="form-control" required value="${window.UI.esc(j.location || companyProfile?.location || '')}" /></div>
            <div class="form-group"><label>Employment Type *</label>
              <select name="jobType" class="form-control">
                ${['full-time', 'internship', 'internship-ppo'].map((t) => `<option value="${t}" ${(j.jobType || 'full-time') === t ? 'selected' : ''}>${t}</option>`).join('')}
              </select>
            </div>
            <div class="form-group"><label>Joining Date *</label><input name="joiningDate" type="date" class="form-control" required value="${defaultJoin}" /></div>
            <div class="form-group"><label>Offer Acceptance Deadline *</label><input name="acceptanceDeadline" type="date" class="form-control" required value="${defaultDeadline}" /></div>
            <div class="form-group"><label>Offer Letter PDF (Optional, Max 2 MB)</label><input name="offerLetter" type="file" accept="application/pdf,.pdf" class="form-control" /></div>
            <div class="form-group full"><label>Additional Instructions</label><textarea name="instructions" class="form-control" placeholder="Onboarding steps, documents required, reporting contact..."></textarea></div>
            <div class="form-group full" style="margin-bottom:0.5rem;">
              <label class="check-pill"><input type="checkbox" name="isTestOffer" value="true" /><span>Mark as Test Offer (clearly labeled separately from real offers)</span></label>
            </div>
          </div>
          <div style="display:flex;justify-content:flex-end;gap:0.6rem;">
            <button type="button" class="btn btn-outline btn-sm" id="of-cancel">Cancel</button>
            <button type="submit" class="btn btn-primary btn-sm" id="of-submit">Issue Offer</button>
          </div>
        </form>
      `,
      onMount(bd) {
        bd.querySelector('#of-cancel').addEventListener('click', window.UI.closeModal);
        bd.querySelector('#offer-issue-form').addEventListener('submit', async (e) => {
          e.preventDefault();
          const btn = bd.querySelector('#of-submit');
          btn.disabled = true;
          btn.textContent = 'Issuing...';
          try {
            const fd = new FormData(e.target);
            fd.append('applicationId', app._id);
            const dlVal = fd.get('acceptanceDeadline');
            if (dlVal) fd.set('acceptanceDeadline', new Date(`${dlVal}T23:59:59`).toISOString());
            const file = fd.get('offerLetter');
            if (!file || (typeof file === 'object' && file.size === 0)) fd.delete('offerLetter');
            await window.API.request('/offers', { method: 'POST', body: fd, isFormData: true });
            window.UI.closeModal();
            window.UI.toast('Placement offer issued and student notified.', 'success');
            if (onDone) onDone();
          } catch (err) {
            btn.disabled = false;
            btn.textContent = 'Issue Offer';
            window.UI.toast(err.message, 'error');
          }
        });
      },
    });
  }

  async function renderApplicants(page = 1, status = '', search = '', eligibleOnly = false) {
    content.innerHTML = `
      <section class="panel">
        <div class="panel-header"><h2>Applicants for Your Openings</h2></div>
        <div class="panel-body">
          <div class="filter-bar">
            <input id="co-app-search" class="form-control search-input" placeholder="Search candidate name, email, roll no..." value="${window.UI.esc(search)}" />
            <select id="co-app-status" class="form-control" aria-label="Filter applicants by status">
              <option value="">All Statuses</option>
              ${['applied', 'shortlisted', 'selected', 'rejected']
                .map((s) => `<option value="${s}" ${status === s ? 'selected' : ''}>${s}</option>`)
                .join('')}
            </select>
            <label class="check-pill"><input type="checkbox" id="co-app-elig" ${eligibleOnly ? 'checked' : ''} /><span>Eligible Only</span></label>
            <button type="button" class="btn btn-outline btn-sm" id="co-app-btn">Filter</button>
          </div>
          <div id="co-apps-wrap">${window.UI.loadingHtml()}</div>
        </div>
        <div class="pagination" id="co-apps-pagination"></div>
      </section>
    `;

    document.getElementById('co-app-btn').addEventListener('click', () => {
      renderApplicants(1, document.getElementById('co-app-status').value, document.getElementById('co-app-search').value.trim(), document.getElementById('co-app-elig').checked);
    });

    try {
      const qs = new URLSearchParams({ page, limit: 20 });
      if (status) qs.set('status', status);
      if (search) qs.set('search', search);
      if (eligibleOnly) qs.set('eligibleOnly', 'true');
      const res = await window.API.request(`/applications?${qs}`);
      const apps = res.data || [];
      const wrap = document.getElementById('co-apps-wrap');
      const pager = document.getElementById('co-apps-pagination');

      if (!apps.length) {
        wrap.innerHTML = window.UI.emptyHtml('No applications received', 'Students may apply once your job postings are approved.');
        window.UI.clearPagination(pager);
        return;
      }

      wrap.innerHTML = `<div class="table-wrap"><table>
        <thead><tr><th>Candidate</th><th>Academics</th><th>Job Role</th><th>Interview</th><th>Resume</th><th>Status</th><th>Action</th></tr></thead>
        <tbody>${apps
          .map(
            (a) => `<tr>
              <td><div class="cell-strong">${window.UI.esc(a.student?.user?.name || '—')}</div><div class="cell-sub">${window.UI.esc(a.student?.user?.email || '')}</div></td>
              <td style="font-size:0.8rem;" class="tabular">${window.UI.esc(a.student?.rollNumber || '')} &middot; ${window.UI.esc(a.student?.branch || '')}<div class="cell-sub">CGPA ${Number(a.student?.cgpa || 0).toFixed(2)} &middot; BL: ${a.student?.activeBacklogs ?? 0}</div></td>
              <td class="cell-strong">${window.UI.esc(a.job?.title || '—')}</td>
              <td style="font-size:0.78rem;">${a.interview?.isScheduled ? `${window.UI.statusBadge(a.interview.result || 'pending')}<div class="cell-sub">${a.interview.scheduledAt ? window.UI.formatDate(a.interview.scheduledAt) : ''}</div>` : '<span class="cell-sub">Not scheduled</span>'}</td>
              <td>${a.hasResume || a.student?.hasResume ? `<button type="button" class="btn btn-sm btn-outline" data-co-dl="${a._id}" data-roll="${window.UI.esc(a.student?.rollNumber || 'candidate')}">PDF</button>` : '<span class="cell-sub">None</span>'}</td>
              <td>${window.UI.statusBadge(a.status)}${a.offer ? `<div style="margin-top:0.25rem;">${window.UI.statusBadge(a.offer.status, `Offer: ${a.offer.status}`)}</div>` : ''}</td>
              <td>
                <div class="table-actions">
                  <button type="button" class="btn btn-sm btn-outline" data-co-view="${a._id}">Dossier</button>
                  <button type="button" class="btn btn-sm btn-outline" data-co-iv="${a._id}">Interview</button>
                  ${a.status === 'selected' && !a.offer ? `<button type="button" class="btn btn-sm btn-primary" data-co-offer="${a._id}">Issue Offer</button>` : ''}
                  ${['applied', 'shortlisted'].includes(a.status) ? `<select class="form-control inline-select" aria-label="Update candidate status" data-co-status="${a._id}">
                    ${['applied', 'shortlisted', 'selected', 'rejected']
                      .map((st) => `<option value="${st}" ${a.status === st ? 'selected' : ''}>${st}</option>`)
                      .join('')}
                  </select>` : ''}
                </div>
              </td>
            </tr>`
          )
          .join('')}</tbody>
      </table></div>`;

      wrap.querySelectorAll('button[data-co-view]').forEach((b) => {
        b.addEventListener('click', () => {
          const found = apps.find((x) => x._id === b.dataset.coView);
          if (found) openCandidateModal(found);
        });
      });
      wrap.querySelectorAll('button[data-co-iv]').forEach((b) => {
        b.addEventListener('click', () => {
          const found = apps.find((x) => x._id === b.dataset.coIv);
          if (found) openInterviewModal(found, () => renderApplicants(page, status, search, eligibleOnly));
        });
      });
      wrap.querySelectorAll('button[data-co-offer]').forEach((b) => {
        b.addEventListener('click', () => {
          const found = apps.find((x) => x._id === b.dataset.coOffer);
          if (found) openIssueOfferModal(found, () => renderApplicants(page, status, search, eligibleOnly));
        });
      });
      wrap.querySelectorAll('button[data-co-dl]').forEach((b) =>
        b.addEventListener('click', () =>
          window.API.downloadFile(`/applications/${b.dataset.coDl}/resume`, `${b.dataset.roll}_resume.pdf`).catch((e) => window.UI.toast(e.message, 'error'))
        )
      );
      wrap.querySelectorAll('select[data-co-status]').forEach((sel) =>
        sel.addEventListener('change', () => {
          const next = sel.value;
          window.UI.openModal({
            title: `Update Status to ${next}`,
            size: 'sm',
            bodyHtml: `
              <form id="co-note-form">
                <div class="form-group">
                  <label for="co-st-note">Recruiter Note (optional)</label>
                  <textarea id="co-st-note" class="form-control" placeholder="e.g., Shortlisted for technical interview round..."></textarea>
                </div>
                <div style="display:flex;justify-content:flex-end;gap:0.6rem;">
                  <button type="button" class="btn btn-outline btn-sm" id="co-note-cancel">Cancel</button>
                  <button type="submit" class="btn btn-primary btn-sm">Confirm Update</button>
                </div>
              </form>
            `,
            onMount(bd) {
              bd.querySelector('#co-note-cancel').addEventListener('click', () => {
                window.UI.closeModal();
                renderApplicants(page, status, search, eligibleOnly);
              });
              bd.querySelector('#co-note-form').addEventListener('submit', async (e) => {
                e.preventDefault();
                try {
                  const note = bd.querySelector('#co-st-note').value.trim();
                  await window.API.request(`/applications/${sel.dataset.coStatus}/status`, {
                    method: 'PATCH',
                    body: { status: next, note: note || `Updated to ${next} by recruiter.` },
                  });
                  window.UI.closeModal();
                  window.UI.toast(`Candidate status updated to ${next}.`, 'success');
                  renderApplicants(page, status, search, eligibleOnly);
                } catch (err) {
                  window.UI.closeModal();
                  window.UI.toast(err.message, 'error');
                  renderApplicants(page, status, search, eligibleOnly);
                }
              });
            },
          });
        })
      );

      window.UI.renderPagination(pager, res.meta, (p) => renderApplicants(p, status, search, eligibleOnly));
    } catch (err) {
      document.getElementById('co-apps-wrap').innerHTML = `<div class="alert alert-danger">${window.UI.esc(err.message)}</div>`;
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
          <div class="panel-header"><h2>Issued Placement Offers</h2></div>
          <div class="panel-body">
            <div class="filter-bar">
              <select id="co-offer-status" class="form-control">
                <option value="">All Offer Statuses</option>
                ${['sent', 'accepted', 'declined', 'expired', 'withdrawn'].map((st) => `<option value="${st}" ${statusFilter === st ? 'selected' : ''}>${st}</option>`).join('')}
              </select>
              <button type="button" class="btn btn-outline btn-sm" id="co-offer-filter">Filter</button>
            </div>
            ${offers.length ? `<div class="table-wrap"><table>
              <thead><tr><th>Student</th><th>Designation</th><th class="text-right">Package</th><th>Joining</th><th>Deadline</th><th>Letter</th><th>Status</th><th>Action</th></tr></thead>
              <tbody>${offers.map((o) => `<tr>
                <td><div class="cell-strong">${window.UI.esc(o.studentName)}</div><div class="cell-sub">${window.UI.esc(o.student?.rollNumber || '')}</div></td>
                <td>${window.UI.esc(o.designation)}${o.isTestOffer ? ` <span class="badge badge-gold">TEST</span>` : ''}<div class="cell-sub">${window.UI.esc(o.location)} &middot; ${window.UI.esc(o.jobType)}</div></td>
                <td class="text-right tabular cell-strong">${Number(o.packageLpa).toFixed(1)} LPA</td>
                <td class="tabular nowrap">${window.UI.formatDate(o.joiningDate)}</td>
                <td class="tabular nowrap">${window.UI.formatDate(o.acceptanceDeadline)}</td>
                <td>${o.hasOfferLetter ? `<button type="button" class="btn btn-sm btn-outline" data-dl-letter="${o._id}">PDF</button>` : '<span class="cell-sub">None</span>'}</td>
                <td>${window.UI.statusBadge(o.status)}</td>
                <td>${['sent', 'expired'].includes(o.status) ? `<button type="button" class="btn btn-sm btn-danger" data-withdraw-offer="${o._id}">Withdraw</button>` : '<span class="cell-sub">—</span>'}</td>
              </tr>`).join('')}</tbody>
            </table></div>` : window.UI.emptyHtml('No offers issued yet', 'Mark an applicant as "selected" in Applicants & Resumes, then click Issue Offer.')}
          </div>
        </section>
      `;

      document.getElementById('co-offer-filter').addEventListener('click', () => renderOffers(document.getElementById('co-offer-status').value));
      content.querySelectorAll('button[data-dl-letter]').forEach((b) =>
        b.addEventListener('click', () => window.API.downloadFile(`/offers/${b.dataset.dlLetter}/letter`, 'offer_letter.pdf').catch((e) => window.UI.toast(e.message, 'error')))
      );
      content.querySelectorAll('button[data-withdraw-offer]').forEach((b) =>
        b.addEventListener('click', () => {
          window.UI.confirmModal({
            title: 'Withdraw Offer',
            message: 'Are you sure you want to withdraw this placement offer? The student will be notified.',
            confirmLabel: 'Withdraw Offer',
            danger: true,
            onConfirm: async () => {
              await window.API.request(`/offers/${b.dataset.withdrawOffer}/withdraw`, { method: 'PATCH', body: { reason: 'Withdrawn by recruiter.' } });
              window.UI.toast('Offer withdrawn.', 'success');
              renderOffers(statusFilter);
            },
          });
        })
      );
    } catch (err) {
      content.innerHTML = `<div class="alert alert-danger">${window.UI.esc(err.message)}</div>`;
    }
  }

  async function renderProfile() {
    content.innerHTML = window.UI.loadingHtml();
    try {
      const c = await refreshCompany();
      content.innerHTML = `
        <section class="panel">
          <div class="panel-header"><h2>Company Profile</h2>${companyStatusBadge(c)}</div>
          <div class="panel-body">
            <form id="co-profile-form">
              <div class="form-grid">
                <div class="form-group"><label>Company Name *</label><input name="companyName" class="form-control" required value="${window.UI.esc(c.companyName)}" /></div>
                <div class="form-group"><label>Industry *</label><input name="industry" class="form-control" required value="${window.UI.esc(c.industry)}" /></div>
                <div class="form-group"><label>Office Location *</label><input name="location" class="form-control" required value="${window.UI.esc(c.location)}" /></div>
                <div class="form-group"><label>Website URL (https://...)</label><input name="website" type="url" class="form-control" value="${window.UI.esc(c.website || '')}" /></div>
                <div class="form-group"><label>HR Representative Name</label><input name="hrName" class="form-control" value="${window.UI.esc(c.hrName || '')}" /></div>
                <div class="form-group"><label>Contact Number</label><input name="hrPhone" class="form-control" value="${window.UI.esc(c.hrPhone || '')}" /></div>
                <div class="form-group"><label>Contact Email</label><input name="contactEmail" type="email" class="form-control" value="${window.UI.esc(c.contactEmail || c.user?.email || '')}" placeholder="hr@company.com" /></div>
                <div class="form-group">
                  <label>Company Logo (PNG/JPG/WebP/SVG, Max 200 KB)</label>
                  <input id="co-logo-file" type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" class="form-control" />
                  <input name="logoUrl" id="co-logo-url" type="hidden" value="${window.UI.esc(c.logoUrl || '')}" />
                  ${c.logoUrl ? `<img src="${window.UI.esc(c.logoUrl)}" alt="Company logo preview" style="margin-top:0.5rem;max-height:48px;object-fit:contain;border:1px solid var(--border-subtle);padding:0.2rem;background:#fff;" />` : ''}
                </div>
                <div class="form-group full"><label>Company Description</label><textarea name="description" class="form-control" placeholder="About your company, engineering culture, and products...">${window.UI.esc(c.description || '')}</textarea></div>
              </div>
              <button type="submit" class="btn btn-primary">Save Company Profile</button>
            </form>
          </div>
        </section>
      `;
      document.getElementById('co-logo-file').addEventListener('change', (ev) => {
        const file = ev.target.files[0];
        if (!file) return;
        if (file.size > 200 * 1024) {
          window.UI.toast('Logo image must be under 200 KB.', 'error');
          ev.target.value = '';
          return;
        }
        const reader = new FileReader();
        reader.onload = () => { document.getElementById('co-logo-url').value = String(reader.result || ''); };
        reader.readAsDataURL(file);
      });
      document.getElementById('co-profile-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        try {
          await window.API.request('/companies/me', {
            method: 'PUT',
            body: Object.fromEntries(fd.entries()),
          });
          window.UI.toast('Company profile updated.', 'success');
          renderProfile();
        } catch (err) {
          window.UI.toast(err.message, 'error');
        }
      });
    } catch (err) {
      content.innerHTML = `<div class="alert alert-danger">${window.UI.esc(err.message)}</div>`;
    }
  }

  await refreshCompany().catch(() => {});
  setSection(window.location.hash.replace('#', '') || 'overview');
})();
