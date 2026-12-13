import { CalculationMethod, Coordinates, Madhab, PrayerTimes } from 'adhan';

const TZ = 'Asia/Tashkent';

export const PRAYERS = [
  { key: 'fajr',    name: 'Bomdod', emoji: '🌅', prayer: true },
  { key: 'sunrise', name: 'Quyosh', emoji: '☀️', prayer: false },
  { key: 'dhuhr',   name: 'Peshin', emoji: '🌞', prayer: true },
  { key: 'asr',     name: 'Asr',    emoji: '🌤', prayer: true },
  { key: 'maghrib', name: 'Shom',   emoji: '🌇', prayer: true },
  { key: 'isha',    name: 'Xufton', emoji: '🌙', prayer: true },
];

const timeFmt = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: TZ });
const ymdFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ });
const MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
const WEEKDAYS = ['Yakshanba', 'Dushanba', 'Seshanba', 'Chorshanba', 'Payshanba', 'Juma', 'Shanba'];

const params = (() => {
  const p = CalculationMethod.MuslimWorldLeague();
  p.madhab = Madhab.Hanafi;
  return p;
})();

/** Calendar date (Tashkent) as a Date at local noon — what adhan expects. */
function tashkentDay(offsetDays = 0, now = new Date()) {
  const [y, m, d] = ymdFmt.format(now).split('-').map(Number);
  return new Date(y, m - 1, d + offsetDays, 12);
}

export function formatTime(date) { return timeFmt.format(date); }

export function formatDate(now = new Date()) {
  const [y, m, d] = ymdFmt.format(now).split('-').map(Number);
  const weekday = WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return `${weekday}, ${d}-${MONTHS[m - 1]}, ${y}`;
}

export function computeDay(region, offsetDays = 0, now = new Date()) {
  const pt = new PrayerTimes(new Coordinates(region.latitude, region.longitude), tashkentDay(offsetDays, now), params);
  return PRAYERS.map((p) => ({ ...p, at: pt[p.key], time: timeFmt.format(pt[p.key]) }));
}

/** Next actual prayer (sunrise skipped); rolls over to tomorrow's Bomdod after Xufton. */
export function nextPrayer(region, now = new Date()) {
  const today = computeDay(region, 0, now);
  const next = today.find((p) => p.prayer && p.at > now);
  if (next) return { ...next, tomorrow: false };
  const fajr = computeDay(region, 1, now).find((p) => p.key === 'fajr');
  return { ...fajr, tomorrow: true };
}

export function formatDuration(ms) {
  const totalMin = Math.max(1, Math.round(ms / 60_000));
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (!h) return `${m} daqiqa`;
  if (!m) return `${h} soat`;
  return `${h} soat ${m} daqiqa`;
}
