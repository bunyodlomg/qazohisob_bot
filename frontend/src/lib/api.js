import { initData } from './telegram.js';

const BASE = import.meta.env.VITE_API_BASE ?? '';

// Dev fallback: when launched outside Telegram, pass a devUserId.
// Set VITE_DEV_USER_ID in .env.local for local browser testing.
const DEV_USER_ID = import.meta.env.VITE_DEV_USER_ID;

const REGIONS_KEY = 'qh:regions:v1';
const REGIONS_TTL_MS = 24 * 60 * 60 * 1000;
const TIMEOUT_MS = 20_000;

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
    url += `${url.includes('?') ? '&' : '?'}devUserId=${encodeURIComponent(DEV_USER_ID)}`;
  }

  let res;
  try {
    res = await fetch(url, { ...options, headers, signal: options.signal ?? AbortSignal.timeout(TIMEOUT_MS) });
  } catch (e) {
    throw new Error(e?.name === 'TimeoutError' ? 'Server javob bermadi. Internetni tekshiring.' : 'Internet aloqasi yo\'q');
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `Xatolik (${res.status})`);
  }
  return res.json();
}

const json = (method, body) => ({ method, body: JSON.stringify(body) });

/* Regions change rarely: serve from localStorage instantly, refresh in the background. */
let regionsPromise = null;
function readRegionsCache() {
  try {
    const raw = localStorage.getItem(REGIONS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed?.list) && parsed.list.length ? parsed : null;
  } catch { return null; }
}
function fetchRegions() {
  regionsPromise ??= request('/api/prayer/regions')
    .then((list) => {
      try { localStorage.setItem(REGIONS_KEY, JSON.stringify({ list, at: Date.now() })); } catch {}
      return list;
    })
    .finally(() => { regionsPromise = null; });
  return regionsPromise;
}

export function cachedRegions() {
  return readRegionsCache()?.list ?? null;
}

export async function regions() {
  const cached = readRegionsCache();
  if (cached) {
    if (Date.now() - cached.at > REGIONS_TTL_MS) fetchRegions().catch(() => {});
    return cached.list;
  }
  return fetchRegions();
}

export const api = {
  regions,

  qazaMe: () => request('/api/qaza/me'),
  qazaSetup: ({ birthDate, balighAge, prayingStartDate }) =>
    request('/api/qaza/me/setup', json('PUT', { birthDate, balighAge, prayingStartDate })),
  qazaGoal: (goal) => request('/api/qaza/me/goal', json('PUT', { goal })),
  qazaEvent: ({ prayer, type, count = 1, date }) =>
    request('/api/qaza/me/event', json('POST', { prayer, type, count, date })),
  qazaCalendar: (month) => request(`/api/qaza/me/calendar?month=${encodeURIComponent(month)}`),
  qazaDaily: ({ prayer, status, date }) =>
    request('/api/qaza/me/daily', json('PUT', { prayer, status, date })),
  qazaReset: () => request('/api/qaza/me/reset', { method: 'POST' }),

  mosques: (lat, lon, radius = 3000) =>
    request(`/api/mosques?lat=${lat}&lon=${lon}&radius=${radius}`),
};
