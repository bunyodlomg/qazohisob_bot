const MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
const WEEKDAYS = ['Ya', 'Du', 'Se', 'Cho', 'Pa', 'Ju', 'Sh'];

export function todayIso() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tashkent' }).format(new Date());
}

export function shiftDays(iso, days) {
  return new Date(Date.parse(iso + 'T00:00:00Z') + days * 86_400_000).toISOString().slice(0, 10);
}

export function daysBetween(fromIso, toIso) {
  return Math.round((Date.parse(toIso + 'T00:00:00Z') - Date.parse(fromIso + 'T00:00:00Z')) / 86_400_000);
}

/** 2027-03-05 -> "5-mart, 2027" */
export function formatDate(iso) {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-').map(Number);
  return `${d}-${MONTHS[m - 1]}, ${y}`;
}

export function monthLabel(monthIso) {
  const [y, m] = monthIso.split('-').map(Number);
  return `${MONTHS[m - 1]} ${y}`;
}

export function weekdayShort(iso) {
  return WEEKDAYS[new Date(iso + 'T00:00:00Z').getUTCDay()];
}

/** 400 -> "1 yil 1 oy" */
export function formatDuration(days) {
  if (days < 31) return `${days} kun`;
  const months = Math.round(days / 30.44);
  if (months < 12) return `${months} oy`;
  const y = Math.floor(months / 12);
  const m = months % 12;
  return m ? `${y} yil ${m} oy` : `${y} yil`;
}
