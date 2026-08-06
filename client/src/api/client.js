// Thin fetch wrapper. All requests are same-origin (Vite proxies /api in dev,
// nginx proxies it in prod) and send the session cookie. Throws an Error with
// the server's message on any non-2xx so callers can surface it.
async function request(path, { method = 'GET', body, params } = {}) {
  let url = path;
  if (params) {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== undefined && v !== '' && v !== null),
    ).toString();
    if (qs) url += `?${qs}`;
  }

  const res = await fetch(url, {
    method,
    credentials: 'include',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });

  let data = null;
  const text = await res.text();
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }

  if (!res.ok) {
    const message = (data && data.error) || res.statusText || 'Request failed';
    const err = new Error(message);
    err.status = res.status;
    err.details = data && data.details;
    throw err;
  }
  return data;
}

export const api = {
  get: (path, params) => request(path, { params }),
  post: (path, body) => request(path, { method: 'POST', body }),
  patch: (path, body) => request(path, { method: 'PATCH', body }),
  del: (path) => request(path, { method: 'DELETE' }),
};

// Resource helpers grouped by domain.
export const AuthAPI = {
  me: () => api.get('/api/auth/me'),
  registerOptions: (body) => api.post('/api/auth/register/options', body),
  registerVerify: (body) => api.post('/api/auth/register/verify', body),
  loginOptions: (body) => api.post('/api/auth/login/options', body),
  loginVerify: (body) => api.post('/api/auth/login/verify', body),
  logout: () => api.post('/api/auth/logout'),
};

export const AccountsAPI = {
  list: () => api.get('/api/accounts'),
  create: (body) => api.post('/api/accounts', body),
  update: (id, body) => api.patch(`/api/accounts/${id}`, body),
  remove: (id) => api.del(`/api/accounts/${id}`),
};

export const CategoriesAPI = {
  list: (type) => api.get('/api/categories', type ? { type } : undefined),
  create: (body) => api.post('/api/categories', body),
  update: (id, body) => api.patch(`/api/categories/${id}`, body),
  remove: (id) => api.del(`/api/categories/${id}`),
};

export const TransactionsAPI = {
  list: (params) => api.get('/api/transactions', params),
  get: (id) => api.get(`/api/transactions/${id}`),
  create: (body) => api.post('/api/transactions', body),
  update: (id, body) => api.patch(`/api/transactions/${id}`, body),
  remove: (id) => api.del(`/api/transactions/${id}`),
};

export const BillsAPI = {
  list: (status) => api.get('/api/bills', status ? { status } : undefined),
  create: (body) => api.post('/api/bills', body),
  update: (id, body) => api.patch(`/api/bills/${id}`, body),
  remove: (id) => api.del(`/api/bills/${id}`),
  pay: (id, body) => api.post(`/api/bills/${id}/pay`, body || {}),
};

export const LoansAPI = {
  list: (params) => api.get('/api/loans', params),
  get: (id) => api.get(`/api/loans/${id}`),
  create: (body) => api.post('/api/loans', body),
  update: (id, body) => api.patch(`/api/loans/${id}`, body),
  remove: (id) => api.del(`/api/loans/${id}`),
  addRepayment: (id, body) => api.post(`/api/loans/${id}/repayments`, body),
  regenerateSchedule: (id, body) => api.post(`/api/loans/${id}/schedule`, body),
};

export const RecurringAPI = {
  list: () => api.get('/api/recurring'),
  create: (body) => api.post('/api/recurring', body),
  update: (id, body) => api.patch(`/api/recurring/${id}`, body),
  remove: (id) => api.del(`/api/recurring/${id}`),
};

export const ImportsAPI = {
  sources: () => api.get('/api/imports/sources'),
  getBatch: (id) => api.get(`/api/imports/${id}`),
  commit: (id, decisions) => api.post(`/api/imports/${id}/commit`, { decisions }),
  discard: (id) => api.del(`/api/imports/${id}`),
  uploadSms: (body) => api.post('/api/imports/sms', body),
  // Multipart upload — the JSON wrapper can't send a file.
  upload: async ({ file, source, accountId }) => {
    const form = new FormData();
    form.append('file', file);
    form.append('source', source);
    form.append('accountId', accountId);
    const res = await fetch('/api/imports', { method: 'POST', credentials: 'include', body: form });
    const data = await res.json().catch(() => null);
    if (!res.ok) throw new Error((data && data.error) || 'Upload failed');
    return data;
  },
};

export const RulesAPI = {
  list: () => api.get('/api/rules'),
  create: (body) => api.post('/api/rules', body),
  update: (id, body) => api.patch(`/api/rules/${id}`, body),
  remove: (id) => api.del(`/api/rules/${id}`),
  apply: () => api.post('/api/rules/apply', {}),
};

export const DarajaAPI = {
  status: () => api.get('/api/daraja/status'),
  initiate: (body) => api.post('/api/daraja/stk', body),
  getPush: (id) => api.get(`/api/daraja/stk/${id}`),
};

export const ReportsAPI = {
  dashboard: (params) => api.get('/api/reports/dashboard', params),
  byCategory: (params) => api.get('/api/reports/by-category', params),
  trend: (params) => api.get('/api/reports/trend', params),
};
