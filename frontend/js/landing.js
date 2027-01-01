(async function initLanding() {
  const user = window.API.getStoredUser();
  const token = window.API.getToken();
  const navActions = document.getElementById('nav-auth-actions');
  if (token && user && navActions) {
    navActions.innerHTML = `<a href="${window.Auth.getDashboardPath(user.role)}" class="btn btn-primary btn-sm">Open ${window.UI.esc(user.role)} Portal</a>`;
  }

  try {
    const res = await window.API.request('/reports/public-overview', { auth: false });
    const d = res.data || {};
    document.getElementById('stat-students').textContent = d.totalStudents ?? 0;
    document.getElementById('stat-companies').textContent = d.approvedCompanies ?? 0;
    document.getElementById('stat-jobs').textContent = d.approvedJobs ?? 0;
    document.getElementById('stat-highest').textContent = d.highestPackageLpa ? `${d.highestPackageLpa} LPA` : '—';
  } catch {
    // Keep neutral dashes when unavailable
  }

  const drivesWrap = document.getElementById('public-drives-list');
  try {
    const res = await window.API.request('/drives', { auth: false });
    const drives = (res.data || []).slice(0, 6);
    if (!drives.length) {
      drivesWrap.innerHTML = `<div style="grid-column:1/-1;">${window.UI.emptyHtml('No scheduled drives', 'Upcoming drives will appear here.')}</div>`;
    } else {
      drivesWrap.innerHTML = drives
        .map(
          (d) => `
        <article class="dossier-card">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;">
            <span class="badge badge-gold">${window.UI.esc(d.mode)}</span>
            ${window.UI.statusBadge(d.status)}
          </div>
          <h3>${window.UI.esc(d.drive_title)}</h3>
          <div class="dossier-company">${window.UI.esc(d.company_name)}</div>
          <div class="dossier-meta">
            <span><strong>Date:</strong> ${window.UI.formatDate(d.drive_date)}</span>
            <span><strong>Venue:</strong> ${window.UI.esc(d.location)}</span>
            <span class="tabular"><strong>Compensation:</strong> ${Number(d.package_lpa || 0).toFixed(1)} LPA &middot; Min CGPA ${Number(d.min_cgpa || 0).toFixed(1)}</span>
            <span><strong>Branches:</strong> ${window.UI.esc(d.eligible_branches)}</span>
          </div>
        </article>`
        )
        .join('');
    }
  } catch {
    drivesWrap.innerHTML = `<div style="grid-column:1/-1;">${window.UI.emptyHtml('Drives unavailable', 'Please try again shortly.')}</div>`;
  }

  const jobsWrap = document.getElementById('public-jobs-list');
  try {
    const res = await window.API.request('/jobs?limit=6&sort=-packageLpa', { auth: false });
    const jobs = res.data || [];
    if (!jobs.length) {
      jobsWrap.innerHTML = `<div style="grid-column:1/-1;">${window.UI.emptyHtml('No open positions', 'Approved job openings will appear here.')}</div>`;
    } else {
      jobsWrap.innerHTML = jobs
        .map(
          (j) => `
        <article class="dossier-card">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;">
            <span class="badge badge-neutral">${window.UI.esc(j.jobType)}</span>
            <span class="job-package">${Number(j.packageLpa).toFixed(1)} LPA</span>
          </div>
          <h3>${window.UI.esc(j.title)}</h3>
          <div class="dossier-company">${window.UI.esc(j.company?.companyName || 'Company')}</div>
          <div class="dossier-meta">
            <span>${window.UI.esc(j.location)} &middot; ${window.UI.esc(j.workMode)}</span>
            <span>Deadline: ${window.UI.formatDate(j.deadline)}</span>
          </div>
          <div style="margin-top:auto;padding-top:0.65rem;">
            <a href="/login.html" class="btn btn-outline btn-sm" style="width:100%;">Sign In to Apply</a>
          </div>
        </article>`
        )
        .join('');
    }
  } catch {
    jobsWrap.innerHTML = `<div style="grid-column:1/-1;">${window.UI.emptyHtml('Openings unavailable', 'Please try again shortly.')}</div>`;
  }
})();
