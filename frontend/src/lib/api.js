import { initData } from './telegram.js';

const BASE = import.meta.env.VITE_API_BASE ?? '';

// Dev fallback: when launched outside Telegram, pass a devUserId.
// Set VITE_DEV_USER_ID in .env.local for local browser testing.
const DEV_USER_ID = import.meta.env.VITE_DEV_USER_ID;

async function request(path, options = {}) {
  const headers = {
    'Content-Type': 'application/json',
    'ngrok-skip-browser-warning': '1',
    ...(options.headers ?? {}),
  };
  const data = initData();
  if (data) headers['X-Telegram-Init-Data'] = data;

  let url = `${BASE}${path}`;
  if (!data && DEV_USER_ID && path.startsWith('/api/qaza')) {
    const sep = url.includes('?') ? '&' : '?';
    url = `${url}${sep}devUserId=${DEV_USER_ID}`;
  }

  const res = await fetch(url, { ...options, headers });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `HTTP ${res.status}`);
  }
  return res.json();
}

export const api = {
  regions: () => request('/api/prayer/regions'),

  qazaMe: () => request('/api/qaza/me'),
  qazaSetup: ({ startDate, endDate }) =>
    request('/api/qaza/me/setup', { method: 'PUT', body: JSON.stringify({ startDate, endDate }) }),
  qazaEvent: ({ prayer, type, count = 1, date }) =>
    request('/api/qaza/me/event', { method: 'POST', body: JSON.stringify({ prayer, type, count, date }) }),
  qazaCalendar: (month) => request(`/api/qaza/me/calendar?month=${encodeURIComponent(month)}`),
  qazaDaily: ({ prayer, status, date }) =>
    request('/api/qaza/me/daily', { method: 'PUT', body: JSON.stringify({ prayer, status, date }) }),
  qazaReset: () => request('/api/qaza/me/reset', { method: 'POST' }),

  mosques: (lat, lon, radius = 3000) =>
    request(`/api/mosques?lat=${lat}&lon=${lon}&radius=${radius}`),
};
