import fs from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';

const ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
];
// All endpoints together must answer before nginx gives up (30 s).
const ENDPOINT_TIMEOUT_MS = 7_000;
// With nearby results already at hand, do not keep the user waiting for Overpass.
const QUICK_TIMEOUT_MS = 4_000;

// Bundled list of mosques in Uzbekistan (see scripts/build-mosques.mjs). The public
// Overpass servers are often overloaded, so they are only asked when this has no match.
const LOCAL = JSON.parse(fs.readFileSync(new URL('../data/mosques-uz.json', import.meta.url), 'utf8'))
  .items.map(([id, name, address, lat, lon]) => ({ id, name: name ?? 'Masjid', address, lat, lon }));
const NEAREST_LIMIT_M = 50_000;
const TTL_MS = 30 * 60 * 1000; // 30 min cache

const MAX_CACHE_ENTRIES = 500;

const cache = new Map();    // key -> { value, expiresAt }
const inFlight = new Map(); // key -> Promise (dedupes concurrent identical queries)

function remember(key, value) {
  if (cache.size >= MAX_CACHE_ENTRIES) {
    // Map keeps insertion order: drop the oldest entry.
    cache.delete(cache.keys().next().value);
  }
  cache.set(key, { value, expiresAt: Date.now() + TTL_MS });
}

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
        signal: AbortSignal.timeout(ENDPOINT_TIMEOUT_MS),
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

/**
 * Mosques within radiusM, nearest first. When there are none, `beyond` is true
 * and items holds the few nearest ones outside the radius.
 */
export async function nearbyMosques(lat, lon, radiusM = 3000) {
  const local = withDistance(LOCAL, lat, lon, radiusM);
  if (local.length) return { items: local, beyond: false };

  const nearest = withDistance(LOCAL, lat, lon, NEAREST_LIMIT_M).slice(0, 5);
  try {
    const query = overpassMosques(lat, lon, radiusM);
    const items = nearest.length
      ? await Promise.race([query, delay(QUICK_TIMEOUT_MS, [], { ref: false })])
      : await query;
    return items.length ? { items, beyond: false } : { items: nearest, beyond: true };
  } catch (e) {
    if (nearest.length) return { items: nearest, beyond: true };
    throw e;
  }
}

async function overpassMosques(lat, lon, radiusM) {
  const key = `${lat.toFixed(2)}:${lon.toFixed(2)}:${radiusM}`;
  const hit = cache.get(key);
  if (hit && hit.expiresAt > Date.now()) return withDistance(hit.value, lat, lon, radiusM);

  if (!inFlight.has(key)) {
    // Query around the rounded grid point so cached results are shared fairly.
    const p = fetchMosques(Number(lat.toFixed(2)), Number(lon.toFixed(2)), radiusM)
      .then((items) => { remember(key, items); return items; })
      .finally(() => inFlight.delete(key));
    inFlight.set(key, p);
  }
  return withDistance(await inFlight.get(key), lat, lon, radiusM);
}

/** Distances are always computed from the caller's exact position. */
function withDistance(items, lat, lon, radiusM) {
  return items
    .map((m) => ({ ...m, distance: haversine(lat, lon, m.lat, m.lon) }))
    .filter((m) => m.distance <= radiusM)
    .sort((a, b) => a.distance - b.distance);
}

async function fetchMosques(lat, lon, radiusM) {
  // Slightly larger radius compensates for rounding the centre (~1.1 km max shift).
  const searchRadius = radiusM + 800;
  const q = `[out:json][timeout:7];(node["amenity"="place_of_worship"]["religion"="muslim"](around:${searchRadius},${lat},${lon});way["amenity"="place_of_worship"]["religion"="muslim"](around:${searchRadius},${lat},${lon}););out center 100 tags;`;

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
      tags: {
        denomination: t.denomination ?? null,
        wikidata: t.wikidata ?? null,
        website: t.website ?? null,
        phone: t.phone ?? null,
      },
    };
  }).filter(Boolean);

  return items;
}
