// Region list for the bot. The backend already caches islom.uz regions, so we
// read them from there (same list the Mini App shows) and fall back to a
// built-in list of regional centres if the backend is unreachable.

const API_BASE = (process.env.API_BASE || `http://127.0.0.1:${process.env.BACKEND_PORT || 3000}`).replace(/\/+$/, '');
const TTL_MS = 6 * 60 * 60 * 1000;
const RETRY_MS = 5 * 60 * 1000;

export const FALLBACK_REGIONS = [
  { slug: 'toshkent',  name: 'Toshkent',  latitude: 41.3111, longitude: 69.2797 },
  { slug: 'andijon',   name: 'Andijon',   latitude: 40.7821, longitude: 72.3442 },
  { slug: 'buxoro',    name: 'Buxoro',    latitude: 39.7747, longitude: 64.4286 },
  { slug: 'fargona',   name: "Farg'ona",  latitude: 40.3894, longitude: 71.7864 },
  { slug: 'guliston',  name: 'Guliston',  latitude: 40.4897, longitude: 68.7842 },
  { slug: 'jizzax',    name: 'Jizzax',    latitude: 40.1158, longitude: 67.8422 },
  { slug: 'margilon',  name: "Marg'ilon", latitude: 40.4711, longitude: 71.7247 },
  { slug: 'namangan',  name: 'Namangan',  latitude: 41.0011, longitude: 71.6726 },
  { slug: 'navoiy',    name: 'Navoiy',    latitude: 40.0844, longitude: 65.3792 },
  { slug: 'nukus',     name: 'Nukus',     latitude: 42.4630, longitude: 59.6166 },
  { slug: 'qarshi',    name: 'Qarshi',    latitude: 38.8606, longitude: 65.7892 },
  { slug: 'qoqon',     name: "Qo'qon",    latitude: 40.5286, longitude: 70.9425 },
  { slug: 'samarqand', name: 'Samarqand', latitude: 39.6542, longitude: 66.9597 },
  { slug: 'termiz',    name: 'Termiz',    latitude: 37.2242, longitude: 67.2783 },
  { slug: 'urganch',   name: 'Urganch',   latitude: 41.5500, longitude: 60.6333 },
  { slug: 'xiva',      name: 'Xiva',      latitude: 41.3784, longitude: 60.3636 },
];

export const DEFAULT_SLUG = 'toshkent';

let cache = { list: FALLBACK_REGIONS, expiresAt: 0, fromApi: false };
let inFlight = null;

async function fetchFromBackend() {
  const res = await fetch(`${API_BASE}/api/prayer/regions`, { signal: AbortSignal.timeout(8_000) });
  if (!res.ok) throw new Error(`regions ${res.status}`);
  const data = await res.json();
  const list = (Array.isArray(data) ? data : [])
    .filter((r) => r?.slug && Number.isFinite(r.latitude) && Number.isFinite(r.longitude))
    // Telegram callback_data is limited to 64 bytes.
    .filter((r) => Buffer.byteLength(r.slug) <= 48)
    .map((r) => ({ slug: r.slug, name: String(r.name), latitude: r.latitude, longitude: r.longitude }));
  if (!list.length) throw new Error('regions: empty list');
  return list;
}

/** Returns the region list; never throws (falls back to the built-in list). */
export async function getRegions() {
  if (cache.expiresAt > Date.now()) return cache.list;
  inFlight ??= fetchFromBackend()
    .then((list) => { cache = { list, expiresAt: Date.now() + TTL_MS, fromApi: true }; })
    .catch((e) => {
      if (!cache.fromApi) console.warn(`regions: ${e.message}; using built-in list`);
      cache = { ...cache, expiresAt: Date.now() + RETRY_MS };
    })
    .finally(() => { inFlight = null; });
  await inFlight;
  return cache.list;
}

export async function findRegion(slug) {
  const list = await getRegions();
  return list.find((r) => r.slug === slug)
    ?? FALLBACK_REGIONS.find((r) => r.slug === slug)
    ?? list.find((r) => r.slug === DEFAULT_SLUG)
    ?? FALLBACK_REGIONS[0];
}
