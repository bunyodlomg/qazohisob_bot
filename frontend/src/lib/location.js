import { tg } from './telegram.js';

const TIMEOUT_MS = 12_000;
const MAX_AGE_MS = 5 * 60 * 1000;
let last = null; // { lat, lon, at }

const DENIED = 'Joylashuvga ruxsat berilmagan. Sozlamalardan ruxsat berib, qayta urining.';
const UNKNOWN = "Joylashuvni aniqlab bo'lmadi. GPS yoqilganini tekshirib, qayta urining.";

/** Telegram's own location API (Bot API 8.0+). Resolves null when it can't be used. */
function fromTelegram() {
  const wa = tg();
  const lm = wa?.LocationManager;
  if (!wa?.initData || !lm || !wa.isVersionAtLeast?.('8.0')) return Promise.resolve(null);
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), TIMEOUT_MS);
    const done = (v) => { clearTimeout(timer); resolve(v); };
    const read = () => {
      if (!lm.isLocationAvailable) return done(null);
      lm.getLocation((d) => done(d ? { lat: d.latitude, lon: d.longitude } : null));
    };
    try {
      if (lm.isInited) read();
      else lm.init(read);
    } catch { done(null); }
  });
}

function fromBrowser() {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) { reject(new Error(UNKNOWN)); return; }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lon: pos.coords.longitude }),
      (e) => reject(new Error(e.code === 1 ? DENIED : UNKNOWN)),
      { enableHighAccuracy: false, timeout: TIMEOUT_MS, maximumAge: MAX_AGE_MS },
    );
  });
}

export async function getLocation({ fresh = false } = {}) {
  if (!fresh && last && Date.now() - last.at < MAX_AGE_MS) return last;
  const pos = (await fromTelegram()) ?? (await fromBrowser());
  last = { ...pos, at: Date.now() };
  return last;
}
