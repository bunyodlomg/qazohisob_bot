const BASE = 'https://new.islom.uz/api/v1';
const TTL_MS = (Number(process.env.NAMOZ_CACHE_TTL_SECONDS) || 21600) * 1000;

let cache = null;

async function fetchRegions() {
  const res = await fetch(`${BASE}/regions`);
  if (!res.ok) {
    const err = new Error(`islom.uz /regions → ${res.status}`);
    err.status = 502;
    throw err;
  }
  const list = await res.json();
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
    .sort((a, b) => a.order - b.order);
}

function slugify(name) {
  return name
    .toLowerCase()
    .replace(/[Ѐ-ӿ]/g, (c) => transliterate[c] || '')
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

export async function getRegions() {
  if (cache && cache.expiresAt > Date.now()) return cache.value;
  const value = await fetchRegions();
  cache = { value, expiresAt: Date.now() + TTL_MS };
  return value;
}
