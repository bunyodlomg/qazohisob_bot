const ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
];
const TTL_MS = 30 * 60 * 1000; // 30 min cache

const cache = new Map(); // key -> { value, expiresAt }

function haversine(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

async function queryOverpass(query) {
  let lastErr;
  for (const url of ENDPOINTS) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'Accept': 'application/json',
          'User-Agent': 'QazoHisob/0.1 (Telegram Mini App)',
        },
        body: 'data=' + encodeURIComponent(query),
        signal: AbortSignal.timeout(40_000),
      });
      if (!res.ok) {
        lastErr = new Error(`${url} → ${res.status}`);
        console.warn(`overpass: ${lastErr.message}`);
        continue;
      }
      return await res.json();
    } catch (e) {
      lastErr = e;
      console.warn(`overpass: ${url} → ${e.message}`);
    }
  }
  const err = new Error('Masjid xizmati hozir band, biroz keyin urinib ko\'ring');
  err.status = 503;
  throw err;
}

export async function nearbyMosques(lat, lon, radiusM = 3000) {
  const key = `${lat.toFixed(2)}:${lon.toFixed(2)}:${radiusM}`;
  const hit = cache.get(key);
  if (hit && hit.expiresAt > Date.now()) return hit.value;

  const q = `[out:json][timeout:35];(node["amenity"="place_of_worship"]["religion"="muslim"](around:${radiusM},${lat},${lon});way["amenity"="place_of_worship"]["religion"="muslim"](around:${radiusM},${lat},${lon}););out center 100 tags;`;

  const data = await queryOverpass(q);
  const items = (data.elements ?? []).map((el) => {
    const c = el.type === 'node' ? { lat: el.lat, lon: el.lon } : el.center ?? {};
    if (c.lat == null || c.lon == null) return null;
    const t = el.tags ?? {};
    const name = t.name || t['name:uz'] || t['name:uz-Cyrl'] || t['name:ru'] || t['name:en'] || 'Masjid';
    const addr = [t['addr:street'], t['addr:housenumber']].filter(Boolean).join(' ');
    return {
      id: `${el.type}/${el.id}`,
      name,
      address: addr || null,
      lat: c.lat,
      lon: c.lon,
      distance: haversine(lat, lon, c.lat, c.lon),
      tags: {
        denomination: t.denomination ?? null,
        wikidata: t.wikidata ?? null,
        website: t.website ?? null,
        phone: t.phone ?? null,
      },
    };
  }).filter(Boolean);

  items.sort((a, b) => a.distance - b.distance);
  cache.set(key, { value: items, expiresAt: Date.now() + TTL_MS });
  return items;
}
