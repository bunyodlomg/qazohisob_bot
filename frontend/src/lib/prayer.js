import { CalculationMethod, Coordinates, Madhab, PrayerTimes, Qibla } from 'adhan';

const TZ = 'Asia/Tashkent';

export const PRAYERS = [
  { key: 'fajr',    label: 'Bomdod', uz: 'bomdod', prayer: true },
  { key: 'sunrise', label: 'Quyosh', uz: 'quyosh', prayer: false },
  { key: 'dhuhr',   label: 'Peshin', uz: 'peshin', prayer: true },
  { key: 'asr',     label: 'Asr',    uz: 'asr',    prayer: true },
  { key: 'maghrib', label: 'Shom',   uz: 'shom',   prayer: true },
  { key: 'isha',    label: 'Xufton', uz: 'xufton', prayer: true },
];

const timeFmt = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: TZ });
const ymdFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ });

const params = (() => {
  const p = CalculationMethod.MuslimWorldLeague();
  p.madhab = Madhab.Hanafi;
  return p;
})();

/** YYYY-MM-DD in Tashkent. */
export function tashkentDate(now = new Date()) {
  return ymdFmt.format(now);
}

function dayAtNoon(offset, now) {
  const [y, m, d] = tashkentDate(now).split('-').map(Number);
  return new Date(y, m - 1, d + offset, 12);
}

export function formatTime(date) {
  return timeFmt.format(date);
}

/** Prayer times for a Tashkent calendar day (0 = today, 1 = tomorrow). */
export function computeDay(lat, lon, offset = 0, now = new Date()) {
  const pt = new PrayerTimes(new Coordinates(lat, lon), dayAtNoon(offset, now), params);
  return PRAYERS.map((p) => ({ ...p, at: pt[p.key], time: timeFmt.format(pt[p.key]) }));
}

/**
 * Today's schedule plus where "now" sits in it.
 * `next` skips sunrise and rolls over to tomorrow's Bomdod after Xufton;
 * `prev` is the last prayer that already started (for the progress bar).
 */
export function computeSchedule(lat, lon, now = new Date()) {
  const today = computeDay(lat, lon, 0, now);
  const prayers = today.filter((p) => p.prayer);
  let next = prayers.find((p) => p.at > now);
  let tomorrow = false;
  if (!next) {
    next = computeDay(lat, lon, 1, now).find((p) => p.key === 'fajr');
    tomorrow = true;
  }
  const started = prayers.filter((p) => p.at <= now);
  const prev = started.length
    ? started[started.length - 1]
    : { ...computeDay(lat, lon, -1, now).find((p) => p.key === 'isha') };
  return { today, next, prev, tomorrow };
}

export function qiblaBearing(lat, lon) {
  return Qibla(new Coordinates(lat, lon));
}

const HIJRI_MONTHS = [
  'Muharram', 'Safar', 'Rabiul avval', 'Rabiul oxir', 'Jumodul avval', 'Jumodul oxir',
  'Rajab', "Sha'bon", 'Ramazon', 'Shavvol', "Zulqa'da", 'Zulhijja',
];
const MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
const WEEKDAYS = ['Yakshanba', 'Dushanba', 'Seshanba', 'Chorshanba', 'Payshanba', 'Juma', 'Shanba'];

let hijriFmt = null;
try {
  hijriFmt = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', {
    day: 'numeric', month: 'numeric', year: 'numeric', timeZone: TZ,
  });
} catch { hijriFmt = null; }

export function gregorianLabel(now = new Date()) {
  const [y, m, d] = tashkentDate(now).split('-').map(Number);
  const wd = WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return { weekday: wd, date: `${d}-${MONTHS[m - 1]}, ${y}` };
}

/** e.g. "22 Jumodul oxir 1448" — null if the browser lacks the Islamic calendar. */
export function hijriLabel(now = new Date()) {
  if (!hijriFmt) return null;
  try {
    const o = {};
    for (const p of hijriFmt.formatToParts(now)) o[p.type] = p.value;
    const month = HIJRI_MONTHS[Number(o.month) - 1];
    if (!month || !o.day || !o.year) return null;
    return `${o.day} ${month} ${String(o.year).replace(/\D/g, '')}`;
  } catch { return null; }
}

export function formatCountdown(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${pad(m)}:${pad(sec)}`;
}
