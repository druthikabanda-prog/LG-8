(function initUI() {
  let toastContainer = null;
  let lastFocusedEl = null;

  const ICONS = {
    overview: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    student: '<path d="M22 10L12 5 2 10l10 5 10-5z"/><path d="M6 12v5c0 1.66 2.69 3 6 3s6-1.34 6-3v-5"/>',
    company: '<rect x="4" y="3" width="16" height="18"/><line x1="9" y1="8" x2="9" y2="8.01"/><line x1="15" y1="8" x2="15" y2="8.01"/><line x1="9" y1="12" x2="9" y2="12.01"/><line x1="15" y1="12" x2="15" y2="12.01"/><path d="M9 21v-4h6v4"/>',
    job: '<rect x="2" y="7" width="20" height="14"/><path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2"/><line x1="2" y1="13" x2="22" y2="13"/>',
    application: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="13" y2="17"/>',
    drive: '<rect x="3" y="4" width="18" height="18"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>',
    report: '<line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/>',
    plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06-2 2-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21h-2.8v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06-2-2 .06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3v-2.8h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06 2-2 .06.06a1.65 1.65 0 0 0 1.82.33h.08a1.65 1.65 0 0 0 1-1.51V3h2.8v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06 2 2-.06.06a1.65 1.65 0 0 0-.33 1.82v.08a1.65 1.65 0 0 0 1.51 1H21v2.8h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
    menu: '<line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
    check: '<polyline points="20 6 9 17 4 12"/>',
    x: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
    arrowLeft: '<line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/>',
    arrowRight: '<line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>',
    offer: '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>',
    bell: '<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>',
    calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>',
  };

  function icon(name, className = 'icon') {
    const inner = ICONS[name] || '';
    if (!inner) return '';
    return `<svg class="${esc(className)}" viewBox="0 0 24 24" aria-hidden="true">${inner}</svg>`;
  }

  function ensureToastContainer() {
    if (!toastContainer) {
      toastContainer = document.createElement('div');
      toastContainer.className = 'toast-container';
      toastContainer.setAttribute('role', 'status');
      toastContainer.setAttribute('aria-live', 'polite');
      document.body.appendChild(toastContainer);
    }
    return toastContainer;
  }

  function toast(message, type = 'info', durationMs = 4200) {
    const container = ensureToastContainer();
    const el = document.createElement('div');
    el.className = `toast ${type}`;

    const text = document.createElement('span');
    text.textContent = message;

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', 'Dismiss notification');
    closeBtn.innerHTML = '&times;';
    closeBtn.addEventListener('click', () => el.remove());

    el.appendChild(text);
    el.appendChild(closeBtn);
    container.appendChild(el);

    setTimeout(() => el.remove(), durationMs);
  }

  function esc(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatDate(dateVal) {
    if (!dateVal) return '—';
    const d = new Date(dateVal);
    if (Number.isNaN(d.getTime())) return String(dateVal);
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  function formatDateTime(dateVal) {
    if (!dateVal) return '—';
    const d = new Date(dateVal);
    if (Number.isNaN(d.getTime())) return String(dateVal);
    return d.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  function statusBadge(status, labelOverride = null) {
    const s = String(status || '').toLowerCase().trim();
    const normalized = s.replace(/^already\s+/, '');
    const map = {
      approved: 'badge-positive',
      accepted: 'badge-positive',
      passed: 'badge-positive',
      selected: 'badge-positive',
      verified: 'badge-positive',
      completed: 'badge-positive',
      active: 'badge-positive',
      eligible: 'badge-positive',
      shortlisted: 'badge-purple',
      sent: 'badge-info',
      rescheduled: 'badge-pending',
      pending: 'badge-pending',
      unverified: 'badge-pending',
      scheduled: 'badge-info',
      ongoing: 'badge-info',
      applied: 'badge-info',
      rejected: 'badge-negative',
      declined: 'badge-negative',
      failed: 'badge-negative',
      'no-show': 'badge-negative',
      cancelled: 'badge-negative',
      inactive: 'badge-negative',
      expired: 'badge-neutral',
      withdrawn: 'badge-neutral',
      closed: 'badge-neutral',
    };
    const label = labelOverride || status;
    return `<span class="badge ${map[normalized] || 'badge-neutral'}">${esc(label)}</span>`;
  }

  function loadingHtml(text = 'Loading records...') {
    return `<div class="loading-state"><div class="spinner" aria-hidden="true"></div><span>${esc(text)}</span></div>`;
  }

  function emptyHtml(title, description = '') {
    return `<div class="empty-state"><strong>${esc(title)}</strong>${description ? `<span>${esc(description)}</span>` : ''}</div>`;
  }

  function handleModalEsc(e) {
    if (e.key === 'Escape') closeModal();
  }

  function openModal({ title, bodyHtml, footerHtml = '', size = '', onMount = null }) {
    closeModal();
    lastFocusedEl = document.activeElement;
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    backdrop.id = 'active-modal';
    backdrop.innerHTML = `
      <div class="modal-card ${size === 'sm' ? 'modal-sm' : size === 'lg' ? 'modal-lg' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
        <div class="modal-header">
          <h3>${esc(title)}</h3>
          <button type="button" class="modal-close" aria-label="Close dialog">&times;</button>
        </div>
        <div class="modal-body">${bodyHtml}</div>
        ${footerHtml ? `<div class="modal-footer">${footerHtml}</div>` : ''}
      </div>
    `;

    backdrop.querySelector('.modal-close').addEventListener('click', closeModal);
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closeModal();
    });

    document.body.appendChild(backdrop);
    document.addEventListener('keydown', handleModalEsc);
    const firstFocusable = backdrop.querySelector('input, select, textarea, button:not(.modal-close)');
    if (firstFocusable) firstFocusable.focus();
    if (typeof onMount === 'function') onMount(backdrop);
    return backdrop;
  }

  function closeModal() {
    const existing = document.getElementById('active-modal');
    if (existing) existing.remove();
    document.removeEventListener('keydown', handleModalEsc);
    if (lastFocusedEl && typeof lastFocusedEl.focus === 'function') {
      lastFocusedEl.focus();
      lastFocusedEl = null;
    }
  }

  function confirmModal({ title, message, confirmLabel = 'Confirm', cancelLabel = 'Cancel', danger = false, onConfirm }) {
    openModal({
      title,
      size: 'sm',
      bodyHtml: `<p style="margin:0;color:var(--text-secondary);font-size:0.9rem;line-height:1.65;">${esc(message)}</p>`,
      footerHtml: `
        <button type="button" class="btn btn-outline btn-sm" id="confirm-cancel-btn">${esc(cancelLabel)}</button>
        <button type="button" class="btn ${danger ? 'btn-danger-solid' : 'btn-primary'} btn-sm" id="confirm-ok-btn">${esc(confirmLabel)}</button>
      `,
      onMount(backdrop) {
        backdrop.querySelector('#confirm-cancel-btn').addEventListener('click', closeModal);
        backdrop.querySelector('#confirm-ok-btn').addEventListener('click', async () => {
          const btn = backdrop.querySelector('#confirm-ok-btn');
          btn.disabled = true;
          try {
            await onConfirm();
            closeModal();
          } catch (err) {
            btn.disabled = false;
            toast(err.message || 'Action failed.', 'error');
          }
        });
      },
    });
  }

  function renderBranchBarChart(container, branchWise = []) {
    if (!container) return;
    if (!branchWise.length) {
      container.innerHTML = emptyHtml('No branch data recorded', 'Statistics appear automatically once students register.');
      return;
    }

    container.innerHTML = `
      <div class="bar-chart">
        ${branchWise
          .map(
            (b) => `
          <div class="bar-row">
            <span class="cell-strong">${esc(b.branch)}</span>
            <div class="bar-track" title="${b.placedStudents} of ${b.totalStudents} placed (${b.placementRate}%)">
              <div class="bar-fill" style="width:${Math.max(0, Math.min(100, b.placementRate))}%"></div>
            </div>
            <span class="text-right tabular text-secondary">${b.placedStudents}/${b.totalStudents} (${b.placementRate}%)</span>
          </div>`
          )
          .join('')}
      </div>
    `;
  }

  function renderStatusDonut(container, statusBreakdown = {}) {
    if (!container) return;
    const entries = [
      { key: 'selected', label: 'Selected', color: '#15803D', value: statusBreakdown.selected || 0 },
      { key: 'shortlisted', label: 'Shortlisted', color: '#6D28D9', value: statusBreakdown.shortlisted || 0 },
      { key: 'applied', label: 'Applied', color: '#2457A7', value: statusBreakdown.applied || 0 },
      { key: 'rejected', label: 'Rejected', color: '#B91C1C', value: statusBreakdown.rejected || 0 },
    ];
    const total = entries.reduce((sum, e) => sum + e.value, 0);

    if (total === 0) {
      container.innerHTML = emptyHtml('No applications submitted', 'Distribution renders once applications are received.');
      return;
    }

    const r = 58;
    const circumference = 2 * Math.PI * r;
    let offset = 0;

    const circles = entries
      .filter((e) => e.value > 0)
      .map((e) => {
        const dash = (e.value / total) * circumference;
        const segment = `<circle cx="74" cy="74" r="${r}" fill="transparent" stroke="${e.color}" stroke-width="14"
          stroke-dasharray="${dash} ${circumference - dash}" stroke-dashoffset="${-offset}" transform="rotate(-90 74 74)" />`;
        offset += dash;
        return segment;
      })
      .join('');

    container.innerHTML = `
      <div class="donut-wrap">
        <svg width="148" height="148" viewBox="0 0 148 148" role="img" aria-label="Application status distribution chart">
          <circle cx="74" cy="74" r="${r}" fill="transparent" stroke="#EAF1FA" stroke-width="14" />
          ${circles}
          <text x="74" y="72" text-anchor="middle" font-family="Playfair Display, Georgia, serif" font-size="28" font-weight="500" fill="#0B1F3A">${total}</text>
          <text x="74" y="90" text-anchor="middle" font-family="Manrope, sans-serif" font-size="9" font-weight="600" letter-spacing="1.4" fill="#64748B">TOTAL</text>
        </svg>
        <div class="legend-list">
          ${entries
            .map(
              (e) => `
            <div class="legend-item">
              <span class="legend-swatch" style="background:${e.color}"></span>
              <span class="tabular"><strong class="cell-strong">${e.value}</strong> <span class="text-secondary">${esc(e.label)}</span></span>
            </div>`
            )
            .join('')}
        </div>
      </div>
    `;
  }

  function clearPagination(container) {
    if (container) container.innerHTML = '';
  }

  function renderPagination(container, meta, onPageChange) {
    if (!container) return;
    if (!meta || meta.total === 0) {
      container.innerHTML = '';
      return;
    }
    container.innerHTML = `
      <span class="tabular">Page <strong>${meta.page}</strong> of <strong>${meta.totalPages}</strong> &mdash; ${meta.total} records</span>
      <div style="display:flex;gap:0.45rem;">
        <button type="button" class="btn btn-sm btn-outline" ${meta.hasPrevPage ? '' : 'disabled'} data-page="${meta.page - 1}">Previous</button>
        <button type="button" class="btn btn-sm btn-outline" ${meta.hasNextPage ? '' : 'disabled'} data-page="${meta.page + 1}">Next</button>
      </div>
    `;
    container.querySelectorAll('button[data-page]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const page = Number(btn.dataset.page);
        if (page >= 1) onPageChange(page);
      });
    });
  }

  function attachPasswordToggles(root = document) {
    root.querySelectorAll('[data-toggle-pw]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = document.getElementById(btn.dataset.togglePw);
        if (!target) return;
        const nextType = target.type === 'password' ? 'text' : 'password';
        target.type = nextType;
        btn.textContent = nextType === 'password' ? 'Show' : 'Hide';
        btn.setAttribute('aria-label', nextType === 'password' ? 'Show password' : 'Hide password');
      });
    });
  }

  const VALIDATORS = {
    name(value) {
      const trimmed = String(value || '').trim().replace(/\s+/g, ' ');
      if (trimmed.length < 2 || trimmed.length > 60 || !/^[A-Za-z]+(?: [A-Za-z]+)*$/.test(trimmed)) {
        return 'Please enter a valid name using alphabets only.';
      }
      return null;
    },
    gmail(value) {
      const trimmed = String(value || '').trim().toLowerCase();
      if (!trimmed || /\s/.test(String(value || '').trim()) || !/^[a-z0-9._%+-]+@gmail\.com$/.test(trimmed)) {
        return 'Please enter a valid Gmail address ending with @gmail.com.';
      }
      return null;
    },
    email(value) {
      const trimmed = String(value || '').trim().toLowerCase();
      if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
        return 'Please enter a valid email address.';
      }
      return null;
    },
    passwordChecks(pw) {
      const s = String(pw || '');
      return {
        length: s.length >= 8,
        upper: /[A-Z]/.test(s),
        lower: /[a-z]/.test(s),
        number: /\d/.test(s),
        special: /[^A-Za-z0-9\s]/.test(s),
      };
    },
    password(pw) {
      const c = VALIDATORS.passwordChecks(pw);
      if (!c.length) return 'Password must contain at least 8 characters.';
      if (!c.upper) return 'Please include an uppercase letter.';
      if (!c.lower) return 'Please include a lowercase letter.';
      if (!c.number) return 'Please include a number.';
      if (!c.special) return 'Please include a special character.';
      return null;
    },
    confirmPassword(pw, confirm) {
      if (String(pw || '') !== String(confirm || '')) return 'Passwords do not match.';
      return null;
    },
    phone(value, required = false) {
      const raw = String(value || '').trim();
      if (!raw) return required ? 'Please enter a valid 10-digit mobile number.' : null;
      const cleaned = raw.replace(/[\s-]/g, '');
      if (!/^(?:\+91)?[6-9]\d{9}$/.test(cleaned)) {
        return 'Please enter a valid 10-digit mobile number.';
      }
      return null;
    },
    rollNumber(value) {
      const upper = String(value || '').trim().toUpperCase();
      if (!upper || !/^[A-Z0-9]{10}$/.test(upper)) {
        return 'Please enter a valid 10-character university roll number.';
      }
      return null;
    },
    cgpa(value) {
      const raw = String(value ?? '').trim();
      if (!raw || !/^\d+(?:\.\d{1,2})?$/.test(raw)) return 'CGPA must be between 0 and 10.';
      const num = Number(raw);
      if (Number.isNaN(num) || num < 0 || num > 10) return 'CGPA must be between 0 and 10.';
      return null;
    },
    branch(value) {
      if (!value) return 'Please select your branch.';
      return null;
    },
    passingYear(value) {
      const num = Number.parseInt(value, 10);
      if (!value || Number.isNaN(num) || num < 2024 || num > 2032) {
        return 'Please select a valid passing year.';
      }
      return null;
    },
    backlogs(value) {
      const raw = String(value ?? '').trim();
      if (raw === '') return null;
      if (!/^\d+$/.test(raw)) return 'Please enter a valid number of backlogs.';
      const num = Number.parseInt(raw, 10);
      if (Number.isNaN(num) || num < 0 || num > 50) return 'Please enter a valid number of backlogs.';
      return null;
    },
    companyName(value) {
      const trimmed = String(value || '').trim();
      if (trimmed.length < 2 || trimmed.length > 120 || !/^[A-Za-z0-9&.,'()\- /]+$/.test(trimmed)) {
        return 'Please enter a valid company name (2-120 characters).';
      }
      return null;
    },
    url(value, required = false) {
      const trimmed = String(value || '').trim();
      if (!trimmed) return required ? 'Please enter a valid URL.' : null;
      try {
        const u = new URL(trimmed);
        if (u.protocol !== 'http:' && u.protocol !== 'https:') {
          return 'URL must start with http:// or https://.';
        }
        return null;
      } catch {
        return 'URL must start with http:// or https://.';
      }
    },
  };

  function setFieldError(inputEl, message) {
    if (!inputEl) return;
    const group = inputEl.closest('.form-group') || inputEl.parentElement;
    if (!group) return;
    inputEl.classList.add('is-invalid');
    inputEl.setAttribute('aria-invalid', 'true');
    let errEl = group.querySelector('.field-error');
    if (!errEl) {
      errEl = document.createElement('div');
      errEl.className = 'field-error';
      errEl.setAttribute('role', 'alert');
      group.appendChild(errEl);
    }
    errEl.textContent = message;
  }

  function clearFieldError(inputEl) {
    if (!inputEl) return;
    const group = inputEl.closest('.form-group') || inputEl.parentElement;
    inputEl.classList.remove('is-invalid');
    inputEl.removeAttribute('aria-invalid');
    if (group) {
      const errEl = group.querySelector('.field-error');
      if (errEl) errEl.remove();
    }
  }

  function bindPasswordChecklist(inputEl, listEl) {
    if (!inputEl || !listEl) return;
    const update = () => {
      const checks = VALIDATORS.passwordChecks(inputEl.value);
      const started = inputEl.value.length > 0;
      listEl.querySelectorAll('[data-rule]').forEach((li) => {
        const ok = Boolean(checks[li.dataset.rule]);
        li.classList.toggle('met', ok);
        li.classList.toggle('unmet', started && !ok);
      });
    };
    inputEl.addEventListener('input', update);
    update();
  }

  function initStaticIcons(root = document) {
    root.querySelectorAll('[data-icon]').forEach((el) => {
      el.innerHTML = icon(el.dataset.icon, el.dataset.iconClass || 'icon');
    });
  }

  window.UI = {
    icon,
    initStaticIcons,
    toast,
    esc,
    formatDate,
    formatDateTime,
    statusBadge,
    loadingHtml,
    emptyHtml,
    openModal,
    closeModal,
    confirmModal,
    renderBranchBarChart,
    renderStatusDonut,
    clearPagination,
    renderPagination,
    attachPasswordToggles,
    validators: VALIDATORS,
    setFieldError,
    clearFieldError,
    bindPasswordChecklist,
  };
})();
