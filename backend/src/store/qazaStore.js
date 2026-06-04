import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_FILE = path.resolve(__dirname, '../../data/qaza.json');

const ALL_KEYS = ['bomdod', 'peshin', 'asr', 'shom', 'xufton', 'vitr'];
const DAILY_KEYS = ['bomdod', 'peshin', 'asr', 'shom', 'xufton'];
const empty = () => Object.fromEntries(ALL_KEYS.map((k) => [k, 0]));

let state = { users: {} };
let writeLock = Promise.resolve();
let loaded = false;

async function load() {
  if (loaded) return;
  try {
    const raw = await fs.readFile(DATA_FILE, 'utf8');
    state = JSON.parse(raw);
    if (!state.users) state.users = {};
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
    await fs.mkdir(path.dirname(DATA_FILE), { recursive: true });
  }
  loaded = true;
}

async function persist() {
  await fs.mkdir(path.dirname(DATA_FILE), { recursive: true });
  const tmp = `${DATA_FILE}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(state, null, 2));
  await fs.rename(tmp, DATA_FILE);
}

async function withLock(fn) {
  const next = writeLock.then(fn, fn);
  writeLock = next.then(() => undefined, () => undefined);
  return next;
}

function todayInTashkent() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tashkent' }).format(new Date());
}

function daysBetween(fromIso, toIso) {
  const a = new Date(fromIso + 'T00:00:00Z').getTime();
  const b = new Date(toIso + 'T00:00:00Z').getTime();
  return Math.max(0, Math.floor((b - a) / 86_400_000));
}

function addYears(iso, years) {
  if (!iso) return null;
  const [y, m, d] = iso.split('-').map(Number);
  return `${y + years}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function computeStartEnd(rec) {
  let start = null;
  let end = rec.prayingStartDate ?? rec.endDate ?? todayInTashkent();
  if (rec.birthDate) {
    const age = Number.isFinite(rec.balighAge) ? rec.balighAge : 12;
    start = addYears(rec.birthDate, age);
  } else if (rec.startDate) {
    start = rec.startDate;
  }
  return { start, end };
}

function computeBase(rec) {
  const { start, end } = computeStartEnd(rec);
  if (!start || start >= end) return empty();
  const days = daysBetween(start, end);
  return Object.fromEntries(ALL_KEYS.map((k) => [k, days]));
}

function shape(rec) {
  const base = computeBase(rec);
  const { start, end } = computeStartEnd(rec);
  const missed = { ...empty(), ...(rec.missed ?? {}) };
  const completed = { ...empty(), ...(rec.completed ?? {}) };
  const today = todayInTashkent();
  const todayLog = (rec.dailyLog ?? {})[today] ?? {};

  const total = {}; const remaining = {};
  for (const k of ALL_KEYS) {
    total[k] = base[k] + missed[k];
    remaining[k] = Math.max(0, total[k] - completed[k]);
  }
  const totals = {
    base: Object.values(base).reduce((a, b) => a + b, 0),
    missed: Object.values(missed).reduce((a, b) => a + b, 0),
    total: Object.values(total).reduce((a, b) => a + b, 0),
    completed: Object.values(completed).reduce((a, b) => a + b, 0),
    remaining: Object.values(remaining).reduce((a, b) => a + b, 0),
  };
  return {
    user: { telegramId: rec.telegramId, firstName: rec.firstName, username: rec.username },
    setup: {
      birthDate: rec.birthDate ?? null,
      balighAge: Number.isFinite(rec.balighAge) ? rec.balighAge : 12,
      prayingStartDate: rec.prayingStartDate ?? null,
      ongoing: !rec.prayingStartDate,
      computedStart: start,
      computedEnd: end,
      // back-compat
      startDate: rec.startDate ?? null,
      endDate: rec.endDate ?? null,
    },
    base,
    missed,
    completed,
    total,
    remaining,
    totals,
    progress: totals.total > 0 ? totals.completed / totals.total : 0,
    today: {
      date: today,
      log: Object.fromEntries(DAILY_KEYS.map((k) => [k, todayLog[k] ?? null])),
    },
    updatedAt: rec.updatedAt,
    createdAt: rec.createdAt,
    eventCount: (rec.events ?? []).length,
  };
}

function ensure(tgUser) {
  const id = String(tgUser.id);
  if (!state.users[id]) {
    state.users[id] = {
      telegramId: tgUser.id,
      firstName: tgUser.first_name,
      username: tgUser.username,
      startDate: null,
      endDate: null,
      missed: empty(),
      completed: empty(),
      events: [],
      dailyLog: {},
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  } else {
    // Migrate older records that used `initial` instead of `missed`.
    const rec = state.users[id];
    if (rec.initial && !rec.missed) {
      rec.missed = rec.initial;
      delete rec.initial;
    }
    if (!Array.isArray(rec.events)) rec.events = [];
    if (!rec.dailyLog || typeof rec.dailyLog !== 'object') rec.dailyLog = {};
    rec.firstName = tgUser.first_name ?? rec.firstName;
    rec.username = tgUser.username ?? rec.username;
  }
  return state.users[id];
}

export async function getMe(tgUser) {
  await load();
  const rec = ensure(tgUser);
  await withLock(persist);
  return shape(rec);
}

export async function setSetup(tgUser, { birthDate, balighAge, prayingStartDate }) {
  await load();
  const rec = ensure(tgUser);
  rec.birthDate = birthDate || null;
  const ageNum = Number(balighAge);
  rec.balighAge = Number.isFinite(ageNum) && ageNum > 0 ? Math.trunc(ageNum) : 12;
  rec.prayingStartDate = prayingStartDate || null;
  // Clear legacy fields once new setup is saved
  if (rec.birthDate) {
    delete rec.startDate;
    delete rec.endDate;
  }
  rec.updatedAt = new Date().toISOString();
  await withLock(persist);
  return shape(rec);
}

/**
 * @param prayer one of ALL_KEYS
 * @param type 'completed' | 'missed'
 * @param count integer (default 1, may be negative to undo)
 * @param date YYYY-MM-DD (default today in Tashkent)
 */
export async function addEvent(tgUser, { prayer, type, count = 1, date }) {
  await load();
  if (!ALL_KEYS.includes(prayer)) throw Object.assign(new Error('Bad prayer'), { status: 400 });
  if (!['completed', 'missed'].includes(type)) throw Object.assign(new Error('Bad type'), { status: 400 });
  const rec = ensure(tgUser);
  const d = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : todayInTashkent();

  const delta = Math.trunc(count);
  if (delta === 0) return shape(rec);

  if (type === 'completed') {
    const next = (rec.completed[prayer] ?? 0) + delta;
    const shaped = shape(rec);
    const maxAllowed = shaped.total[prayer]; // can't exceed total
    rec.completed[prayer] = Math.max(0, Math.min(maxAllowed, next));
  } else {
    rec.missed[prayer] = Math.max(0, (rec.missed[prayer] ?? 0) + delta);
  }

  rec.events.push({ date: d, prayer, type, delta, at: new Date().toISOString() });
  rec.updatedAt = new Date().toISOString();
  await withLock(persist);
  return shape(rec);
}

export async function getCalendar(tgUser, monthIso) {
  await load();
  const rec = ensure(tgUser);
  const match = /^(\d{4})-(\d{2})$/.exec(monthIso ?? '');
  const today = todayInTashkent();
  const month = match ? monthIso : today.slice(0, 7);
  const byDate = {};
  for (const ev of rec.events) {
    if (!ev.date.startsWith(month)) continue;
    (byDate[ev.date] ??= []).push(ev);
  }
  // Also include daily log snapshot per day so the calendar can show current state.
  const daily = {};
  for (const [d, entries] of Object.entries(rec.dailyLog ?? {})) {
    if (d.startsWith(month)) daily[d] = entries;
  }
  return { month, events: byDate, daily };
}

/**
 * Set today's prayer status. status = 'prayed' | 'missed' | null.
 * - 'missed' increments the qaza missed counter.
 * - Switching off 'missed' decrements it.
 * - 'prayed' has no effect on the qaza counter.
 */
export async function setDaily(tgUser, { date, prayer, status }) {
  await load();
  if (!DAILY_KEYS.includes(prayer)) throw Object.assign(new Error('Bad prayer'), { status: 400 });
  if (![null, 'prayed', 'missed'].includes(status)) throw Object.assign(new Error('Bad status'), { status: 400 });
  const rec = ensure(tgUser);
  const d = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : todayInTashkent();

  rec.dailyLog[d] ??= {};
  const prev = rec.dailyLog[d][prayer] ?? null;
  if (prev === status) return shape(rec);

  if (prev === 'missed') rec.missed[prayer] = Math.max(0, (rec.missed[prayer] ?? 0) - 1);
  if (status === 'missed') rec.missed[prayer] = (rec.missed[prayer] ?? 0) + 1;

  if (status === null) delete rec.dailyLog[d][prayer];
  else rec.dailyLog[d][prayer] = status;
  if (Object.keys(rec.dailyLog[d]).length === 0) delete rec.dailyLog[d];

  rec.events.push({
    date: d, prayer, type: status ?? prev,
    delta: status === null ? -1 : 1,
    at: new Date().toISOString(),
  });
  rec.updatedAt = new Date().toISOString();
  await withLock(persist);
  return shape(rec);
}

export async function reset(tgUser) {
  await load();
  const rec = ensure(tgUser);
  rec.missed = empty();
  rec.completed = empty();
  rec.events = [];
  rec.dailyLog = {};
  rec.updatedAt = new Date().toISOString();
  await withLock(persist);
  return shape(rec);
}

export { ALL_KEYS, DAILY_KEYS, todayInTashkent };
