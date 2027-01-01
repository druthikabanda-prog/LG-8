(function initAuth() {
  const ROLE_DASHBOARDS = {
    admin: '/dashboards/admin.html',
    officer: '/dashboards/officer.html',
    company: '/dashboards/company.html',
    student: '/dashboards/student.html',
  };

  function getDashboardPath(role) {
    return ROLE_DASHBOARDS[role] || '/login.html';
  }

  function redirectToDashboard(role, replace = false) {
    const target = getDashboardPath(role);
    if (replace) {
      window.location.replace(target);
    } else {
      window.location.href = target;
    }
  }

  function populateSidebarUser(user) {
    const nameEl = document.getElementById('sidebar-user-name');
    const emailEl = document.getElementById('sidebar-user-email');
    if (nameEl && user?.name) nameEl.textContent = user.name;
    if (emailEl && user?.email) emailEl.textContent = user.email;
  }

  function renderTransientError(err) {
    const container = document.getElementById('content-area');
    if (!container) return;
    const msg = window.UI?.esc ? window.UI.esc(err.message || 'Unable to verify session right now.') : 'Unable to verify session right now.';
    container.innerHTML = `
      <div class="alert alert-danger" style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:1rem;">
        <div><strong>Connection issue:</strong> ${msg} Your session has been preserved.</div>
        <button type="button" class="btn btn-outline btn-sm" id="session-retry-btn">Retry</button>
      </div>
    `;
    const retryBtn = document.getElementById('session-retry-btn');
    if (retryBtn) retryBtn.addEventListener('click', () => window.location.reload());
  }

  async function requireRole(expectedRole) {
    const token = window.API.getToken();
    if (!token) {
      window.location.replace('/login.html');
      return null;
    }

    try {
      const res = await window.API.request('/auth/me');
      const user = res.data?.user;
      if (!user) {
        window.API.clearSession();
        window.location.replace('/login.html');
        return null;
      }

      window.API.setSession(token, user);
      if (expectedRole && user.role !== expectedRole) {
        window.location.replace(getDashboardPath(user.role));
        return null;
      }

      populateSidebarUser(user);
      return res.data;
    } catch (err) {
      // Only clear session and redirect on genuine auth failures (401/403)
      if (err && (err.status === 401 || err.status === 403)) {
        window.API.clearSession();
        window.location.replace('/login.html');
        return null;
      }
      // On transient errors (network drop, 500/503 DB cold start, 429 rate limit), keep user signed in
      const cachedUser = window.API.getStoredUser();
      if (cachedUser) populateSidebarUser(cachedUser);
      renderTransientError(err || {});
      return null;
    }
  }

  async function logout() {
    try {
      if (window.API.getToken()) {
        await window.API.request('/auth/logout', { method: 'POST' });
      }
    } catch {
      // Proceed to clear client session even if request fails
    } finally {
      window.API.clearSession();
      window.location.replace('/login.html');
    }
  }

  function setupDashboardShell() {
    const logoutBtn = document.getElementById('logout-btn');
    if (logoutBtn) logoutBtn.addEventListener('click', logout);

    const menuBtn = document.getElementById('mobile-menu-btn');
    const sidebar = document.getElementById('sidebar');
    const backdrop = document.getElementById('sidebar-backdrop');

    if (menuBtn && sidebar && backdrop) {
      menuBtn.addEventListener('click', () => {
        const isOpen = sidebar.classList.toggle('open');
        backdrop.classList.toggle('open', isOpen);
        menuBtn.setAttribute('aria-expanded', String(isOpen));
      });
      backdrop.addEventListener('click', () => {
        sidebar.classList.remove('open');
        backdrop.classList.remove('open');
        menuBtn.setAttribute('aria-expanded', 'false');
      });
    }
  }

  window.Auth = {
    getDashboardPath,
    redirectToDashboard,
    populateSidebarUser,
    requireRole,
    logout,
    setupDashboardShell,
  };
})();
