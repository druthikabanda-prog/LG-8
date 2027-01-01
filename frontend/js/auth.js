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

  function redirectToDashboard(role) {
    window.location.href = getDashboardPath(role);
  }

  function populateSidebarUser(user) {
    const nameEl = document.getElementById('sidebar-user-name');
    const emailEl = document.getElementById('sidebar-user-email');
    if (nameEl && user?.name) nameEl.textContent = user.name;
    if (emailEl && user?.email) emailEl.textContent = user.email;
  }

  async function requireRole(expectedRole) {
    const token = window.API.getToken();
    if (!token) {
      window.location.href = '/login.html';
      return null;
    }

    try {
      const res = await window.API.request('/auth/me');
      const user = res.data?.user;
      if (!user) {
        window.API.clearSession();
        window.location.href = '/login.html';
        return null;
      }

      window.API.setSession(token, user);
      if (expectedRole && user.role !== expectedRole) {
        window.location.href = getDashboardPath(user.role);
        return null;
      }

      populateSidebarUser(user);
      return res.data;
    } catch {
      window.API.clearSession();
      window.location.href = '/login.html';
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
      window.location.href = '/login.html';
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
