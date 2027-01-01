(function initRegister() {
  window.UI.initStaticIcons();
  window.UI.attachPasswordToggles();

  const V = window.UI.validators;
  const tabBtns = document.querySelectorAll('.tab-btn');
  const studentForm = document.getElementById('student-register-form');
  const companyForm = document.getElementById('company-register-form');
  const errorBox = document.getElementById('register-error');

  window.UI.bindPasswordChecklist(document.getElementById('s-password'), document.getElementById('s-pw-checklist'));
  window.UI.bindPasswordChecklist(document.getElementById('c-password'), document.getElementById('c-pw-checklist'));

  // Auto-uppercase Roll Number as user types
  const sRoll = document.getElementById('s-roll');
  if (sRoll) {
    sRoll.addEventListener('input', () => {
      const start = sRoll.selectionStart;
      sRoll.value = sRoll.value.toUpperCase();
      if (typeof start === 'number') sRoll.setSelectionRange(start, start);
    });
  }

  function showTopError(msg) {
    errorBox.textContent = msg;
    errorBox.classList.remove('hidden');
  }

  function clearFormErrors(form) {
    errorBox.classList.add('hidden');
    form.querySelectorAll('.form-control').forEach((el) => window.UI.clearFieldError(el));
  }

  function bindAutoClear(input, validatorFn) {
    if (!input) return;
    const handler = () => {
      if (input.classList.contains('is-invalid')) {
        const err = validatorFn(input.value);
        if (!err) window.UI.clearFieldError(input);
      }
    };
    input.addEventListener('input', handler);
    input.addEventListener('change', handler);
  }

  // Bind live clearing for student fields
  bindAutoClear(document.getElementById('s-name'), V.name);
  bindAutoClear(document.getElementById('s-roll'), V.rollNumber);
  bindAutoClear(document.getElementById('s-email'), V.gmail);
  bindAutoClear(document.getElementById('s-phone'), (v) => V.phone(v, false));
  bindAutoClear(document.getElementById('s-password'), V.password);
  bindAutoClear(document.getElementById('s-confirm'), (v) => V.confirmPassword(document.getElementById('s-password').value, v));
  bindAutoClear(document.getElementById('s-branch'), V.branch);
  bindAutoClear(document.getElementById('s-cgpa'), V.cgpa);
  bindAutoClear(document.getElementById('s-year'), V.passingYear);
  bindAutoClear(document.getElementById('s-backlogs'), V.backlogs);

  // Bind live clearing for company fields
  bindAutoClear(document.getElementById('c-company'), V.companyName);
  bindAutoClear(document.getElementById('c-industry'), (v) => (v.trim().length >= 2 ? null : 'Industry is required.'));
  bindAutoClear(document.getElementById('c-email'), V.gmail);
  bindAutoClear(document.getElementById('c-location'), (v) => (v.trim().length >= 2 ? null : 'Location is required.'));
  bindAutoClear(document.getElementById('c-password'), V.password);
  bindAutoClear(document.getElementById('c-confirm'), (v) => V.confirmPassword(document.getElementById('c-password').value, v));
  bindAutoClear(document.getElementById('c-hr'), (v) => (v.trim() ? V.name(v) : null));
  bindAutoClear(document.getElementById('c-phone'), (v) => V.phone(v, false));
  bindAutoClear(document.getElementById('c-website'), (v) => V.url(v, false));

  function switchTab(tab) {
    errorBox.classList.add('hidden');
    tabBtns.forEach((b) => {
      const active = b.dataset.tab === tab;
      b.classList.toggle('active', active);
      b.setAttribute('aria-selected', String(active));
    });
    studentForm.classList.toggle('hidden', tab !== 'student');
    companyForm.classList.toggle('hidden', tab !== 'company');
  }

  tabBtns.forEach((btn) => btn.addEventListener('click', () => switchTab(btn.dataset.tab)));

  const params = new URLSearchParams(window.location.search);
  if (params.get('tab') === 'company') switchTab('company');

  function cleanSkills(raw) {
    const seen = new Set();
    const out = [];
    for (const part of String(raw || '').split(',')) {
      const s = part.trim();
      const key = s.toLowerCase();
      if (s && !seen.has(key)) {
        seen.add(key);
        out.push(s);
      }
    }
    return out;
  }

  studentForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearFormErrors(studentForm);

    const fields = [
      ['s-name', V.name(document.getElementById('s-name').value)],
      ['s-roll', V.rollNumber(document.getElementById('s-roll').value)],
      ['s-email', V.gmail(document.getElementById('s-email').value)],
      ['s-phone', V.phone(document.getElementById('s-phone').value, false)],
      ['s-password', V.password(document.getElementById('s-password').value)],
      ['s-confirm', V.confirmPassword(document.getElementById('s-password').value, document.getElementById('s-confirm').value)],
      ['s-branch', V.branch(document.getElementById('s-branch').value)],
      ['s-cgpa', V.cgpa(document.getElementById('s-cgpa').value)],
      ['s-year', V.passingYear(document.getElementById('s-year').value)],
      ['s-backlogs', V.backlogs(document.getElementById('s-backlogs').value)],
    ];

    let firstInvalid = null;
    for (const [id, msg] of fields) {
      if (msg) {
        const el = document.getElementById(id);
        window.UI.setFieldError(el, msg);
        if (!firstInvalid) firstInvalid = el;
      }
    }
    if (firstInvalid) {
      firstInvalid.focus();
      return;
    }

    const btn = document.getElementById('s-submit');
    btn.disabled = true;
    btn.textContent = 'Creating account...';

    try {
      const res = await window.API.request('/auth/register', {
        method: 'POST',
        auth: false,
        body: {
          name: document.getElementById('s-name').value.trim().replace(/\s+/g, ' '),
          rollNumber: document.getElementById('s-roll').value.trim().toUpperCase(),
          email: document.getElementById('s-email').value.trim().toLowerCase(),
          password: document.getElementById('s-password').value,
          branch: document.getElementById('s-branch').value,
          cgpa: Number(document.getElementById('s-cgpa').value.trim()),
          passingYear: Number(document.getElementById('s-year').value),
          activeBacklogs: Number(document.getElementById('s-backlogs').value.trim() || 0),
          skills: cleanSkills(document.getElementById('s-skills').value),
          phone: document.getElementById('s-phone').value.trim().replace(/[\s-]/g, ''),
        },
      });

      window.API.setSession(res.data.token, res.data.user);
      window.UI.toast('Registration successful. Redirecting...', 'success', 2000);
      setTimeout(() => window.Auth.redirectToDashboard('student', true), 250);
    } catch (err) {
      showTopError(err.message || 'Registration failed. Please verify all fields.');
      if (err.payload && Array.isArray(err.payload.errors)) {
        const map = {
          name: 's-name',
          rollNumber: 's-roll',
          email: 's-email',
          phone: 's-phone',
          password: 's-password',
          branch: 's-branch',
          cgpa: 's-cgpa',
          passingYear: 's-year',
          activeBacklogs: 's-backlogs',
        };
        for (const item of err.payload.errors) {
          const elId = map[item.field];
          if (elId) window.UI.setFieldError(document.getElementById(elId), item.message);
        }
      }
      if (err.status === 409 && /email/i.test(err.message)) {
        window.UI.setFieldError(document.getElementById('s-email'), 'This email is already registered.');
      } else if (err.status === 409 && /roll/i.test(err.message)) {
        window.UI.setFieldError(document.getElementById('s-roll'), err.message);
      }
      btn.disabled = false;
      btn.textContent = 'Register';
    }
  });

  companyForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearFormErrors(companyForm);

    const hrVal = document.getElementById('c-hr').value;
    const fields = [
      ['c-company', V.companyName(document.getElementById('c-company').value)],
      ['c-industry', document.getElementById('c-industry').value.trim().length >= 2 ? null : 'Industry is required.'],
      ['c-email', V.gmail(document.getElementById('c-email').value)],
      ['c-location', document.getElementById('c-location').value.trim().length >= 2 ? null : 'Location is required.'],
      ['c-password', V.password(document.getElementById('c-password').value)],
      ['c-confirm', V.confirmPassword(document.getElementById('c-password').value, document.getElementById('c-confirm').value)],
      ['c-hr', hrVal.trim() ? V.name(hrVal) : null],
      ['c-phone', V.phone(document.getElementById('c-phone').value, false)],
      ['c-website', V.url(document.getElementById('c-website').value, false)],
    ];

    let firstInvalid = null;
    for (const [id, msg] of fields) {
      if (msg) {
        const el = document.getElementById(id);
        window.UI.setFieldError(el, msg);
        if (!firstInvalid) firstInvalid = el;
      }
    }
    if (firstInvalid) {
      firstInvalid.focus();
      return;
    }

    const btn = document.getElementById('c-submit');
    btn.disabled = true;
    btn.textContent = 'Submitting...';

    try {
      const res = await window.API.request('/companies/register', {
        method: 'POST',
        auth: false,
        body: {
          companyName: document.getElementById('c-company').value.trim(),
          industry: document.getElementById('c-industry').value.trim(),
          email: document.getElementById('c-email').value.trim().toLowerCase(),
          password: document.getElementById('c-password').value,
          location: document.getElementById('c-location').value.trim(),
          website: document.getElementById('c-website').value.trim(),
          hrName: hrVal.trim() ? hrVal.trim().replace(/\s+/g, ' ') : '',
          hrPhone: document.getElementById('c-phone').value.trim().replace(/[\s-]/g, ''),
          description: document.getElementById('c-desc').value.trim(),
        },
      });

      window.API.setSession(res.data.token, res.data.user);
      window.UI.toast('Company registered. Awaiting officer approval.', 'success', 2500);
      setTimeout(() => window.Auth.redirectToDashboard('company', true), 300);
    } catch (err) {
      showTopError(err.message || 'Company registration failed.');
      if (err.status === 409 && /email/i.test(err.message)) {
        window.UI.setFieldError(document.getElementById('c-email'), 'This email is already registered.');
      } else if (err.status === 409 && /company/i.test(err.message)) {
        window.UI.setFieldError(document.getElementById('c-company'), err.message);
      }
      btn.disabled = false;
      btn.textContent = 'Register Company';
    }
  });
})();
