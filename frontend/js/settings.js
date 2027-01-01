(async function initSettingsPage() {
  window.UI.initStaticIcons();
  window.Auth.setupDashboardShell();

  const session = await window.Auth.requireRole(null);
  if (!session) return;

  const { user } = session;
  const backLink = document.getElementById('back-to-dashboard');
  if (backLink) backLink.href = window.Auth.getDashboardPath(user.role);

  const roleTag = document.getElementById('settings-role-tag');
  if (roleTag) roleTag.textContent = user.role;

  const statusPill = document.getElementById('settings-status-pill');
  if (statusPill) statusPill.innerHTML = window.UI.statusBadge(user.isActive ? 'active' : 'inactive');

  const content = document.getElementById('content-area');
  content.innerHTML = `
    <div class="chart-grid" style="grid-template-columns:1fr 1fr;">
      <section class="panel">
        <div class="panel-header"><h2>Account Details</h2></div>
        <div class="panel-body">
          <div id="account-msg" class="hidden"></div>
          <form id="account-form">
            <div class="form-group">
              <label for="acc-name">Display Name</label>
              <input id="acc-name" name="name" class="form-control" required minlength="2" maxlength="100" value="${window.UI.esc(user.name)}" />
            </div>
            <div class="form-group">
              <label for="acc-email">Registered Email</label>
              <input id="acc-email" class="form-control" value="${window.UI.esc(user.email)}" disabled />
              <span class="form-hint">Email addresses serve as unique account identifiers.</span>
            </div>
            <div class="form-grid">
              <div class="form-group">
                <label>Assigned Role</label>
                <div style="padding-top:0.3rem;">${window.UI.statusBadge(user.role)}</div>
              </div>
              <div class="form-group">
                <label>Last Sign-In</label>
                <div class="text-secondary tabular" style="padding-top:0.35rem;font-size:0.86rem;">${user.lastLoginAt ? window.UI.formatDateTime(user.lastLoginAt) : 'Current session'}</div>
              </div>
            </div>
            <button type="submit" id="acc-save-btn" class="btn btn-primary">Save Display Name</button>
          </form>
        </div>
      </section>

      <section class="panel">
        <div class="panel-header"><h2>Security &amp; Password</h2></div>
        <div class="panel-body">
          <div id="pw-msg" class="hidden"></div>
          <form id="password-form">
            <div class="form-group">
              <label for="cur-pw">Current Password</label>
              <div class="input-password-wrap">
                <input id="cur-pw" type="password" class="form-control" required autocomplete="current-password" />
                <button type="button" class="pw-toggle" data-toggle-pw="cur-pw" aria-label="Show password">Show</button>
              </div>
            </div>
            <div class="form-group">
              <label for="new-pw">New Password</label>
              <div class="input-password-wrap">
                <input id="new-pw" type="password" class="form-control" required autocomplete="new-password" placeholder="Strong password" />
                <button type="button" class="pw-toggle" data-toggle-pw="new-pw" aria-label="Show password">Show</button>
              </div>
              <ul class="pw-checklist" id="settings-pw-checklist" aria-live="polite">
                <li data-rule="length">At least 8 characters</li>
                <li data-rule="upper">One uppercase letter</li>
                <li data-rule="lower">One lowercase letter</li>
                <li data-rule="number">One numeric digit</li>
                <li data-rule="special">One special character</li>
              </ul>
            </div>
            <div class="form-group">
              <label for="conf-pw">Confirm New Password</label>
              <div class="input-password-wrap">
                <input id="conf-pw" type="password" class="form-control" required minlength="8" autocomplete="new-password" />
                <button type="button" class="pw-toggle" data-toggle-pw="conf-pw" aria-label="Show password">Show</button>
              </div>
            </div>
            <button type="submit" id="pw-save-btn" class="btn btn-primary">Update Password</button>
          </form>
        </div>
      </section>
    </div>

    <section class="panel">
      <div class="panel-header"><h2>Session Management</h2></div>
      <div class="panel-body" style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:1rem;">
        <div>
          <div class="cell-strong">Revoke All Active Sessions</div>
          <div class="cell-sub">Invalidates your current JWT tokens on the server and signs you out across all browsers.</div>
        </div>
        <button type="button" id="revoke-sessions-btn" class="btn btn-danger btn-sm">Sign Out Everywhere</button>
      </div>
    </section>
  `;

  window.UI.attachPasswordToggles(content);
  window.UI.bindPasswordChecklist(document.getElementById('new-pw'), document.getElementById('settings-pw-checklist'));

  const accMsg = document.getElementById('account-msg');
  document.getElementById('account-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    accMsg.className = 'hidden';
    const nameInput = document.getElementById('acc-name');
    window.UI.clearFieldError(nameInput);
    const nameErr = window.UI.validators.name(nameInput.value);
    if (nameErr) {
      window.UI.setFieldError(nameInput, nameErr);
      nameInput.focus();
      return;
    }
    const btn = document.getElementById('acc-save-btn');
    btn.disabled = true;
    try {
      const name = nameInput.value.trim().replace(/\s+/g, ' ');
      const res = await window.API.request('/auth/me', { method: 'PUT', body: { name } });
      window.API.updateStoredUser(res.data.user);
      window.Auth.populateSidebarUser(res.data.user);
      accMsg.className = 'alert alert-success';
      accMsg.textContent = res.message;
      window.UI.toast('Display name updated.', 'success');
    } catch (err) {
      accMsg.className = 'alert alert-danger';
      accMsg.textContent = err.message;
    } finally {
      btn.disabled = false;
    }
  });

  const pwMsg = document.getElementById('pw-msg');
  document.getElementById('password-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    pwMsg.className = 'hidden';
    const curEl = document.getElementById('cur-pw');
    const newEl = document.getElementById('new-pw');
    const confEl = document.getElementById('conf-pw');
    [curEl, newEl, confEl].forEach(window.UI.clearFieldError);

    const currentPassword = curEl.value;
    const newPassword = newEl.value;
    const confirmPassword = confEl.value;

    const pwErr = window.UI.validators.password(newPassword);
    if (pwErr) {
      window.UI.setFieldError(newEl, pwErr);
      newEl.focus();
      return;
    }
    const confErr = window.UI.validators.confirmPassword(newPassword, confirmPassword);
    if (confErr) {
      window.UI.setFieldError(confEl, confErr);
      confEl.focus();
      return;
    }

    const btn = document.getElementById('pw-save-btn');
    btn.disabled = true;
    try {
      const res = await window.API.request('/auth/change-password', {
        method: 'POST',
        body: { currentPassword, newPassword },
      });
      window.API.setSession(res.data.token, res.data.user);
      e.target.reset();
      pwMsg.className = 'alert alert-success';
      pwMsg.textContent = res.message;
      window.UI.toast('Password updated and other sessions revoked.', 'success');
    } catch (err) {
      pwMsg.className = 'alert alert-danger';
      pwMsg.textContent = err.message;
    } finally {
      btn.disabled = false;
    }
  });

  document.getElementById('revoke-sessions-btn').addEventListener('click', () => {
    window.UI.confirmModal({
      title: 'Sign Out Everywhere',
      message: 'This revokes your active session tokens on the server and redirects you to the sign-in page.',
      confirmLabel: 'Revoke & Sign Out',
      danger: true,
      onConfirm: async () => {
        await window.Auth.logout();
      },
    });
  });
})();
