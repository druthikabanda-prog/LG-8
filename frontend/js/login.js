(function initLogin() {
  window.UI.initStaticIcons();
  window.UI.attachPasswordToggles();

  const form = document.getElementById('login-form');
  const emailInput = document.getElementById('email');
  const passInput = document.getElementById('password');
  const submitBtn = document.getElementById('login-submit');
  const errorBox = document.getElementById('login-error');

  function showError(msg) {
    errorBox.textContent = msg;
    errorBox.classList.remove('hidden');
  }

  // Validate existing session token with the server before redirecting to prevent redirect loops
  const existingToken = window.API.getToken();
  if (existingToken) {
    window.API.request('/auth/me')
      .then((res) => {
        const user = res.data?.user;
        if (user) {
          window.API.setSession(existingToken, user);
          window.Auth.redirectToDashboard(user.role, true);
        } else {
          window.API.clearSession();
        }
      })
      .catch((err) => {
        if (err && (err.status === 401 || err.status === 403)) {
          window.API.clearSession();
        } else if (err?.message) {
          showError(err.message);
        }
      });
  }

  emailInput.addEventListener('input', () => window.UI.clearFieldError(emailInput));
  passInput.addEventListener('input', () => window.UI.clearFieldError(passInput));

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    errorBox.classList.add('hidden');
    window.UI.clearFieldError(emailInput);
    window.UI.clearFieldError(passInput);

    const email = emailInput.value.trim().toLowerCase();
    const password = passInput.value;

    const emailErr = window.UI.validators.email(email);
    if (emailErr) {
      window.UI.setFieldError(emailInput, emailErr);
      emailInput.focus();
      return;
    }
    if (!password) {
      window.UI.setFieldError(passInput, 'Password is required.');
      passInput.focus();
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = 'Signing in...';

    try {
      const res = await window.API.request('/auth/login', {
        method: 'POST',
        auth: false,
        body: { email, password },
      });

      window.API.setSession(res.data.token, res.data.user);
      window.UI.toast('Sign in successful. Redirecting...', 'success', 1600);
      setTimeout(() => window.Auth.redirectToDashboard(res.data.user.role, true), 200);
    } catch (err) {
      showError(err.message || 'Invalid email or password.');
      submitBtn.disabled = false;
      submitBtn.textContent = 'Sign In';
    }
  });
})();
