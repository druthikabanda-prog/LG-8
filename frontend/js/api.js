(function initApi() {
  const isHttpServed = window.location.protocol === 'http:' || window.location.protocol === 'https:';
  const defaultOrigin =
    isHttpServed && window.location.port !== '5500'
      ? window.location.origin
      : 'http://localhost:5000';

  const API_BASE = window.CAMPUS_API_BASE || `${defaultOrigin}/api`;
  const TOKEN_KEY = 'campus_placement_token';
  const USER_KEY = 'campus_placement_user';

  function getToken() {
    return localStorage.getItem(TOKEN_KEY);
  }

  function setSession(token, user) {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
  }

  function updateStoredUser(user) {
    if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
  }

  function clearSession() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  }

  function getStoredUser() {
    try {
      const raw = localStorage.getItem(USER_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  async function apiRequest(path, options = {}) {
    const { method = 'GET', body = null, isFormData = false, auth = true } = options;
    const headers = {};

    if (auth) {
      const token = getToken();
      if (token) headers.Authorization = `Bearer ${token}`;
    }

    let requestBody = undefined;
    if (body !== null && body !== undefined) {
      if (isFormData) {
        requestBody = body;
      } else {
        headers['Content-Type'] = 'application/json';
        requestBody = JSON.stringify(body);
      }
    }

    let response;
    try {
      response = await fetch(`${API_BASE}${path}`, {
        method,
        headers,
        body: requestBody,
      });
    } catch {
      const networkErr = new Error('Unable to reach the backend server. Verify the server is running.');
      networkErr.status = 0;
      throw networkErr;
    }

    const contentType = response.headers.get('content-type') || '';
    const data = contentType.includes('application/json') ? await response.json() : null;

    if (!response.ok) {
      const message = (data && data.message) || `Request failed (${response.status})`;
      const err = new Error(message);
      err.status = response.status;
      err.payload = data;
      throw err;
    }

    return data;
  }

  async function downloadFile(path, fallbackFilename) {
    const token = getToken();
    const response = await fetch(`${API_BASE}${path}`, {
      method: 'GET',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });

    if (!response.ok) {
      let msg = `Download failed (${response.status})`;
      try {
        const json = await response.json();
        if (json && json.message) msg = json.message;
      } catch {
        // Ignore non-JSON error body
      }
      throw new Error(msg);
    }

    const blob = await response.blob();
    const disposition = response.headers.get('content-disposition') || '';
    const match = disposition.match(/filename="?([^"]+)"?/i);
    const filename = (match && match[1]) || fallbackFilename || 'download';

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  window.API = {
    BASE: API_BASE,
    getToken,
    setSession,
    updateStoredUser,
    clearSession,
    getStoredUser,
    request: apiRequest,
    downloadFile,
  };
})();
