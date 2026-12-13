import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_FILE = process.env.QAZA_DATA_FILE
  ? path.resolve(process.env.QAZA_DATA_FILE)
  : path.resolve(__dirname, '../../data/qaza.json');

const ALL_KEYS = ['bomdod', 'peshin', 'asr', 'shom', 'xufton', 'vitr'];
const DAILY_KEYS = ['bomdod', 'peshin', 'asr', 'shom', 'xufton'];
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

// Writes are coalesced: many mutations within this window become one disk write.
const FLUSH_DELAY_MS = Number(process.env.QAZA_FLUSH_DELAY_MS) || 400;
// Per-user event history cap (calendar uses events; oldest are dropped first).
const MAX_EVENTS_PER_USER = Number(process.env.QAZA_MAX_EVENTS) || 5000;

const MAX_GOAL_PER_DAY = 1000;
const MAX_GOAL_DAYS = 36_500;

const empty = () => Object.fromEntries(ALL_KEYS.map((k) => [k, 0]));

let state = { users: {} };
let loadPromise = null;
let dirty = false;
let flushTimer = null;
let flushing = Promise.resolve();

function load() {
  loadPromise ??= (async () => {
    try {
      const raw = await fs.readFile(DATA_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      state = parsed && typeof parsed === 'object' ? parsed : { users: {} };
      if (!state.users || typeof state.users !== 'object') state.users = {};
    } catch (e) {
      if (e.code !== 'ENOENT') { loadPromise = null; throw e; }
      await fs.mkdir(path.dirname(DATA_FILE), { recursive: true });
    }
  })();
  return loadPromise;
}

async function writeNow() {
  if (!dirty) return;
  dirty = false;
  const snapshot = JSON.stringify(state);
  await fs.mkdir(path.dirname(DATA_FILE), { recursive: true });
  const tmp = `${DATA_FILE}.${process.pid}.tmp`;
  try {
    await fs.writeFile(tmp, snapshot);
    await fs.rename(tmp, DATA_FILE);
  } catch (e) {
    dirty = true; // retry on next flush
    throw e;
  }
}

function scheduleFlush() {
  dirty = true;
  if (flushTimer) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    flushing = flushing
      .then(writeNow)
      .catch((e) => console.error('qazaStore flush failed:', e.message));
  }, FLUSH_DELAY_MS);
}

/** Await all pending writes (used on graceful shutdown). */
export async function flush() {
  if (flushTimer) { clearTimeout(flushTimer); flushTimer = null; }
  flushing = flushing
    .then(writeNow)
    .catch((e) => console.error('qazaStore flush failed:', e.message));
  await flushing;
}

/** Last-resort synchronous write for process exit. */
export function flushSync() {
  if (!dirty) return;
  try {
    fsSync.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
    fsSync.writeFileSync(DATA_FILE, JSON.stringify(state));
    dirty = false;
  } catch (e) {
    console.error('qazaStore flushSync failed:', e.message);
  }
}

const tashkentDateFmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tashkent' });
function todayInTashkent() {
  return tashkentDateFmt.format(new Date());
}

function daysBetween(fromIso, toIso) {
  const a = Date.parse(fromIso + 'T00:00:00Z');
  const b = Date.parse(toIso + 'T00:00:00Z');
  return Math.max(0, Math.floor((b - a) / 86_400_000));
}

function shiftDays(iso, days) {
  return new Date(Date.parse(iso + 'T00:00:00Z') + days * 86_400_000).toISOString().slice(0, 10);
}

/** Qazo prayers made up per day over the last 7 days (today last). */
function lastWeek(rec, today) {
  const days = Array.from({ length: 7 }, (_, i) => ({ date: shiftDays(today, i - 6), count: 0 }));
  const byDate = new Map(days.map((d) => [d.date, d]));
  for (const ev of rec.events ?? []) {
    if (ev.type === 'completed' && byDate.has(ev.date)) byDate.get(ev.date).count += ev.delta;
  }
  for (const d of days) d.count = Math.max(0, d.count);
  return days;
}

/**
 * Goal is either { type: 'daily', perDay } or { type: 'date', targetDate }.
 * Today's quota is computed from what was left this morning, so it does not
 * shrink while the user is working through it.
 */
function shapeGoal(rec, remaining, today, week) {
  const doneToday = week[6].count;
  const out = { goal: null, week, pace: null };

  const active = week.filter((d) => d.count > 0);
  if (remaining > 0 && active.length) {
    const span = daysBetween(active[0].date, today) + 1;
    const perDay = week.reduce((a, d) => a + d.count, 0) / span;
    out.pace = { perDay: Math.round(perDay * 10) / 10, finishDate: shiftDays(today, Math.min(MAX_GOAL_DAYS, Math.ceil(remaining / perDay))) };
  }

  const g = rec.goal;
  if (!g) return out;
  const morning = remaining + doneToday;
  if (g.type === 'daily') {
    const left = Math.max(0, remaining - Math.max(0, g.perDay - doneToday));
    const daysLeft = Math.ceil(left / g.perDay);
    out.goal = { type: 'daily', perDay: g.perDay, finishDate: shiftDays(today, daysLeft), daysLeft, overdue: false };
  } else {
    const daysLeft = daysBetween(today, g.targetDate);
    const overdue = g.targetDate < today;
    out.goal = {
      type: 'date',
      perDay: overdue ? morning : Math.ceil(morning / (daysLeft + 1)),
      finishDate: g.targetDate,
      daysLeft,
      overdue,
    };
  }
  out.goal.doneToday = doneToday;
  return out;
}

function addYears(iso, years) {
  if (!iso) return null;
  const [y, m, d] = iso.split('-').map(Number);
  return `${y + years}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function computeStartEnd(rec) {
  let start = null;
  const end = rec.prayingStartDate ?? rec.endDate ?? todayInTashkent();
  if (rec.birthDate) {
    const age = Number.isFinite(rec.balighAge) ? rec.balighAge : 12;
    start = addYears(rec.birthDate, age);
  } else if (rec.startDate) {
    start = rec.startDate;
  }
  return { start, end };
}

function shape(rec) {
  const { start, end } = computeStartEnd(rec);
  const days = start && start < end ? daysBetween(start, end) : 0;
  const missed = { ...empty(), ...(rec.missed ?? {}) };
  const completed = { ...empty(), ...(rec.completed ?? {}) };
  const today = todayInTashkent();
  const todayLog = rec.dailyLog?.[today] ?? {};

  const base = {}; const total = {}; const remaining = {};
  const totals = { base: 0, missed: 0, total: 0, completed: 0, remaining: 0 };
  for (const k of ALL_KEYS) {
    base[k] = days;
    total[k] = days + missed[k];
    remaining[k] = Math.max(0, total[k] - completed[k]);
    totals.base += base[k];
    totals.missed += missed[k];
    totals.total += total[k];
    totals.completed += completed[k];
    totals.remaining += remaining[k];
  }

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
    ...shapeGoal(rec, totals.remaining, today, lastWeek(rec, today)),
    today: {
      date: today,
      log: Object.fromEntries(DAILY_KEYS.map((k) => [k, todayLog[k] ?? null])),
    },
    updatedAt: rec.updatedAt,
    createdAt: rec.createdAt,
    eventCount: rec.events?.length ?? 0,
  };
}

/** Returns the user's record; marks the store dirty only when something changed. */
function ensure(tgUser) {
  const id = String(tgUser.id);
  let rec = state.users[id];
  if (!rec) {
    const now = new Date().toISOString();
    rec = state.users[id] = {
      telegramId: tgUser.id,
      firstName: tgUser.first_name,
      username: tgUser.username,
      missed: empty(),
      completed: empty(),
      events: [],
      dailyLog: {},
      createdAt: now,
      updatedAt: now,
    };
    scheduleFlush();
    return rec;
  }

  let changed = false;
  // Migrate older records that used `initial` instead of `missed`.
  if (rec.initial && !rec.missed) { rec.missed = rec.initial; delete rec.initial; changed = true; }
  if (!rec.missed) { rec.missed = empty(); changed = true; }
  if (!rec.completed) { rec.completed = empty(); changed = true; }
  if (!Array.isArray(rec.events)) { rec.events = []; changed = true; }
  if (!rec.dailyLog || typeof rec.dailyLog !== 'object') { rec.dailyLog = {}; changed = true; }
  if (tgUser.first_name && tgUser.first_name !== rec.firstName) { rec.firstName = tgUser.first_name; changed = true; }
  if (tgUser.username && tgUser.username !== rec.username) { rec.username = tgUser.username; changed = true; }
  if (changed) scheduleFlush();
  return rec;
}

function touch(rec) {
  if (rec.events.length > MAX_EVENTS_PER_USER) {
    rec.events.splice(0, rec.events.length - MAX_EVENTS_PER_USER);
  }
  rec.updatedAt = new Date().toISOString();
  scheduleFlush();
}

function badRequest(message) {
  return Object.assign(new Error(message), { status: 400 });
}

export async function getMe(tgUser) {
  await load();
  return shape(ensure(tgUser));
}

export async function setSetup(tgUser, { birthDate, balighAge, prayingStartDate }) {
  await load();
  const today = todayInTashkent();
  if (birthDate && birthDate > today) throw badRequest("Tug'ilgan sana kelajakda bo'lishi mumkin emas");
  if (prayingStartDate && prayingStartDate > today) throw badRequest("Boshlanish sanasi kelajakda bo'lishi mumkin emas");
  if (birthDate && prayingStartDate && prayingStartDate < birthDate) {
    throw badRequest("Boshlanish sanasi tug'ilgan sanadan oldin bo'lishi mumkin emas");
  }

  const rec = ensure(tgUser);
  rec.birthDate = birthDate || null;
  const ageNum = Number(balighAge);
  rec.balighAge = Number.isFinite(ageNum) && ageNum >= 7 && ageNum <= 18 ? Math.trunc(ageNum) : 12;
  rec.prayingStartDate = prayingStartDate || null;
  if (rec.birthDate) {
    // Clear legacy fields once the new setup is saved
    delete rec.startDate;
    delete rec.endDate;
  }
  touch(rec);
  return shape(rec);
}

/** @param goal { type: 'daily', perDay } | { type: 'date', targetDate } | null to remove */
export async function setGoal(tgUser, goal) {
  await load();
  let next = null;
  if (goal?.type === 'daily') {
    const perDay = Number(goal.perDay);
    if (!Number.isInteger(perDay) || perDay < 1 || perDay > MAX_GOAL_PER_DAY) {
      throw badRequest(`Kunlik maqsad 1 dan ${MAX_GOAL_PER_DAY} gacha bo'lishi kerak`);
    }
    next = { type: 'daily', perDay };
  } else if (goal?.type === 'date') {
    const { targetDate } = goal;
    const today = todayInTashkent();
    const valid = typeof targetDate === 'string' && ISO_DATE.test(targetDate)
      && !Number.isNaN(Date.parse(targetDate + 'T00:00:00Z'));
    if (!valid || targetDate <= today || daysBetween(today, targetDate) > MAX_GOAL_DAYS) {
      throw badRequest("Tugash sanasi bugundan keyin bo'lishi kerak");
    }
    next = { type: 'date', targetDate };
  } else if (goal !== null) {
    throw badRequest("Maqsad noto'g'ri");
  }
  const rec = ensure(tgUser);
  if (next) rec.goal = next;
  else delete rec.goal;
  touch(rec);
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
  if (!ALL_KEYS.includes(prayer)) throw badRequest('Bad prayer');
  if (!['completed', 'missed'].includes(type)) throw badRequest('Bad type');
  const rec = ensure(tgUser);
  const d = date && ISO_DATE.test(date) ? date : todayInTashkent();

  const requested = Math.max(-1000, Math.min(1000, Math.trunc(count)));
  if (!requested) return shape(rec);

  let applied;
  if (type === 'completed') {
    const prev = rec.completed[prayer] ?? 0;
    const maxAllowed = shape(rec).total[prayer]; // can't exceed total
    const next = Math.max(0, Math.min(maxAllowed, prev + requested));
    applied = next - prev;
    rec.completed[prayer] = next;
  } else {
    const prev = rec.missed[prayer] ?? 0;
    const next = Math.max(0, prev + requested);
    applied = next - prev;
    rec.missed[prayer] = next;
  }
  if (!applied) return shape(rec);

  rec.events.push({ date: d, prayer, type, delta: applied, at: new Date().toISOString() });
  touch(rec);
  return shape(rec);
}

export async function getCalendar(tgUser, monthIso) {
  await load();
  const rec = ensure(tgUser);
  const month = /^\d{4}-\d{2}$/.test(monthIso ?? '') ? monthIso : todayInTashkent().slice(0, 7);
  const events = {};
  for (const ev of rec.events) {
    if (!ev.date?.startsWith(month)) continue;
    (events[ev.date] ??= []).push(ev);
  }
  const daily = {};
  for (const [d, entries] of Object.entries(rec.dailyLog)) {
    if (d.startsWith(month)) daily[d] = entries;
  }
  return { month, events, daily };
}

/**
 * Set a day's prayer status. status = 'prayed' | 'missed' | null.
 * - 'missed' increments the qaza missed counter.
 * - Switching off 'missed' decrements it.
 * - 'prayed' has no effect on the qaza counter.
 */
export async function setDaily(tgUser, { date, prayer, status }) {
  await load();
  if (!DAILY_KEYS.includes(prayer)) throw badRequest('Bad prayer');
  if (![null, 'prayed', 'missed'].includes(status)) throw badRequest('Bad status');
  const rec = ensure(tgUser);
  const today = todayInTashkent();
  const d = date && ISO_DATE.test(date) && date <= today ? date : today;

  const dayLog = rec.dailyLog[d] ?? {};
  const prev = dayLog[prayer] ?? null;
  if (prev === status) return shape(rec);

  if (prev === 'missed') rec.missed[prayer] = Math.max(0, (rec.missed[prayer] ?? 0) - 1);
  if (status === 'missed') rec.missed[prayer] = (rec.missed[prayer] ?? 0) + 1;

  if (status === null) delete dayLog[prayer];
  else dayLog[prayer] = status;
  if (Object.keys(dayLog).length) rec.dailyLog[d] = dayLog;
  else delete rec.dailyLog[d];

  rec.events.push({
    date: d,
    prayer,
    type: status ?? prev,
    delta: status === null ? -1 : 1,
    source: 'daily',
    at: new Date().toISOString(),
  });
  touch(rec);
  return shape(rec);
}

export async function reset(tgUser) {
  await load();
  const rec = ensure(tgUser);
  rec.missed = empty();
  rec.completed = empty();
  rec.events = [];
  rec.dailyLog = {};
  touch(rec);
  return shape(rec);
}

export { ALL_KEYS, DAILY_KEYS, todayInTashkent };
