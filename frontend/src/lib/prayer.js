import {
  CalculationMethod,
  Coordinates,
  Madhab,
  PrayerTimes,
  Qibla,
  SunnahTimes,
} from 'adhan';

export const PRAYERS = [
  { key: 'fajr',    label: 'Bomdod', uz: 'bomdod' },
  { key: 'sunrise', label: 'Quyosh', uz: 'quyosh' },
  { key: 'dhuhr',   label: 'Peshin', uz: 'peshin' },
  { key: 'asr',     label: 'Asr',    uz: 'asr' },
  { key: 'maghrib', label: 'Shom',   uz: 'shom' },
  { key: 'isha',    label: 'Xufton', uz: 'xufton' },
];

const fmt = new Intl.DateTimeFormat('en-GB', {
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
  timeZone: 'Asia/Tashkent',
});

export function computePrayerTimes(lat, lon, date = new Date()) {
  const coords = new Coordinates(lat, lon);
  const params = CalculationMethod.MuslimWorldLeague();
  params.madhab = Madhab.Hanafi;
  const pt = new PrayerTimes(coords, date, params);
  const sunnah = new SunnahTimes(pt);
  const next = pt.nextPrayer();
  return {
    times: Object.fromEntries(PRAYERS.map((p) => [p.uz, fmt.format(pt[p.key])])),
    raw: {
      fajr: pt.fajr, sunrise: pt.sunrise, dhuhr: pt.dhuhr,
      asr: pt.asr, maghrib: pt.maghrib, isha: pt.isha,
    },
    sunnah: { lastThirdOfTheNight: sunnah.lastThirdOfTheNight, middleOfTheNight: sunnah.middleOfTheNight },
    nextPrayer: next, // 'fajr' | 'sunrise' | ... | 'none'
    nextPrayerTime: next && next !== 'none' ? pt[next] : null,
  };
}

export function qiblaBearing(lat, lon) {
  return Qibla(new Coordinates(lat, lon));
}
