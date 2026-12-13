const BASE = 'https://new.islom.uz/api/v1';
const TTL_MS = (Number(process.env.NAMOZ_CACHE_TTL_SECONDS) || 21600) * 1000;
const RETRY_AFTER_ERROR_MS = 60_000;

let cache = null;      // { value, expiresAt }
let inFlight = null;   // shared promise so concurrent requests hit upstream once

async function fetchRegions() {
  const res = await fetch(`${BASE}/regions`, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) {
    const err = new Error(`islom.uz /regions → ${res.status}`);
    err.status = 502;
    throw err;
  }
  const list = await res.json();
  if (!Array.isArray(list)) {
    throw Object.assign(new Error('islom.uz /regions: kutilmagan javob'), { status: 502 });
  }
  return list
    .filter((r) => r.status === 1)
    .map((r) => ({
      id: r.id,
      slug: slugify(r.name),
      name: r.name,
      nameRu: (r.name_ru || '').trim(),
      latitude: Number(r.latitude),
      longitude: Number(r.longitude),
      differMinute: Number(r.differ_minute) || 0,
      order: r.order,
    }))
    .filter((r) => r.slug && Number.isFinite(r.latitude) && Number.isFinite(r.longitude))
    .sort((a, b) => a.order - b.order);
}

function slugify(name) {
  return String(name ?? '')
    .toLowerCase()
    .replace(/[Ѐ-ӿ]/g, (c) => transliterate[c] ?? '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

const transliterate = {
  'а': 'a', 'б': 'b', 'в': 'v', 'г': 'g', 'д': 'd', 'е': 'e', 'ё': 'yo',
  'ж': 'j', 'з': 'z', 'и': 'i', 'й': 'y', 'к': 'k', 'л': 'l', 'м': 'm',
  'н': 'n', 'о': 'o', 'п': 'p', 'р': 'r', 'с': 's', 'т': 't', 'у': 'u',
  'ф': 'f', 'х': 'x', 'ц': 's', 'ч': 'ch', 'ш': 'sh', 'щ': 'sh', 'ъ': '',
  'ы': 'i', 'ь': '', 'э': 'e', 'ю': 'yu', 'я': 'ya',
  'ў': 'o', 'қ': 'q', 'ғ': 'g', 'ҳ': 'h',
};

/**
 * Cached region list. Concurrent callers share one upstream request, and if
 * islom.uz is down we keep serving the last good list instead of failing.
 */
export async function getRegions() {
  if (cache && cache.expiresAt > Date.now()) return cache.value;
  inFlight ??= fetchRegions()
    .then((value) => {
      cache = { value, expiresAt: Date.now() + TTL_MS };
      return value;
    })
    .catch((err) => {
      if (cache?.value) {
        console.warn(`islomApi: ${err.message}; serving stale regions`);
        cache.expiresAt = Date.now() + RETRY_AFTER_ERROR_MS;
        return cache.value;
      }
      throw err;
    })
    .finally(() => { inFlight = null; });
  return inFlight;
}
