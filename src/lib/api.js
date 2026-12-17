const API_BASE = '/api';

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    credentials: 'include',
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...options.headers,
    },
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || `Request failed (${response.status})`);
    error.status = response.status;
    throw error;
  }
  return data;
}

const json = (method, body) => ({ method, body: JSON.stringify(body) });

export const api = {
  me: () => request('/auth/me'),
  register: (details) => request('/auth/register', json('POST', details)),
  login: (credentials) => request('/auth/login', json('POST', credentials)),
  logout: () => request('/auth/logout', { method: 'POST' }),
  profile: () => request('/profile'),
  updateProfile: (changes) => request('/profile', json('PATCH', changes)),
  accounts: () => request('/accounts'),
  transactions: () => request('/transactions'),
  onboarding: (application) => request('/onboarding', json('POST', application)),
  adminOnboarding: (status) => request(`/admin/onboarding${status ? `?status=${encodeURIComponent(status)}` : ''}`),
  reviewOnboarding: (id, decision, note) => request(`/admin/onboarding/${encodeURIComponent(id)}/${decision}`, json('POST', note ? { note } : {})),
  supportTickets: () => request('/support/tickets'),
  supportTicket: (id) => request(`/support/tickets/${encodeURIComponent(id)}`),
  createSupportTicket: (ticket) => request('/support/tickets', json('POST', ticket)),
  replySupportTicket: (id, message) => request(`/support/tickets/${encodeURIComponent(id)}/messages`, json('POST', { message })),
  adminSupportTickets: (status) => request(`/admin/support/tickets${status ? `?status=${encodeURIComponent(status)}` : ''}`),
  adminSupportTicket: (id) => request(`/admin/support/tickets/${encodeURIComponent(id)}`),
  adminReplySupportTicket: (id, message) => request(`/admin/support/tickets/${encodeURIComponent(id)}/messages`, json('POST', { message })),
  adminUpdateSupportTicket: (id, status) => request(`/admin/support/tickets/${encodeURIComponent(id)}`, json('PATCH', { status })),
};
