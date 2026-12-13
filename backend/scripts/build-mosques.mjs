// Builds src/data/mosques-uz.json from an Overpass API export.
// Query used (POST to an Overpass endpoint, save the response as export.json):
//   [out:json][timeout:170];area["ISO3166-1"="UZ"][admin_level=2]->.a;
//   (nwr["amenity"="place_of_worship"]["religion"="muslim"](area.a);
//    nwr["building"="mosque"](area.a););out center tags;
// Usage: node scripts/build-mosques.mjs export.json
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const { elements, osm3s } = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const NOT_MOSQUE = /masjid emas/i;
// Skipped unless the name also says it is a mosque.
const OTHER_PLACE = /maqbara|mavzole|mausoleum|мавзол|мақбара|макбара|madrasa|medrese|медресе|мадраса|tahoratxona|majmuasi|ziyoratgoh|cemetery|qabriston|кладбищ/i;
const MOSQUE_NAME = /masjid|masjit|machit|mosque|мечет|масжид|masjed/i;

const metres = (a, b) => {
  const kx = 111_320 * Math.cos((a.lat * Math.PI) / 180);
  return Math.hypot((a.lat - b.lat) * 110_574, (a.lon - b.lon) * kx);
};

const all = [];
for (const el of elements) {
  const c = el.center ?? el;
  if (c.lat == null || c.lon == null) continue;
  const t = el.tags ?? {};
  const name = t.name || t['name:uz'] || t['name:uz-Cyrl'] || t['name:ru'] || t['name:en'] || null;
  if (name && (NOT_MOSQUE.test(name) || (OTHER_PLACE.test(name) && !MOSQUE_NAME.test(name)))) continue;
  const tomb = t.historic === 'tomb' || t.building === 'mausoleum' || t.tomb;
  if (tomb && !(name && MOSQUE_NAME.test(name))) continue;
  const address = [t['addr:street'], t['addr:housenumber']].filter(Boolean).join(' ') || null;
  all.push({ id: `${el.type}/${el.id}`, name, address, lat: +c.lat.toFixed(5), lon: +c.lon.toFixed(5) });
}

// One mosque is often mapped twice (building + point): keep the named one.
all.sort((a, b) => Number(!!b.name) - Number(!!a.name));
const kept = [];
for (const m of all) {
  if (kept.some((k) => (!m.name || m.name === k.name) && metres(k, m) < 80)) continue;
  kept.push(m);
}

const out = fileURLToPath(new URL('../src/data/mosques-uz.json', import.meta.url));
fs.mkdirSync(new URL('../src/data/', import.meta.url), { recursive: true });
fs.writeFileSync(out, JSON.stringify({
  source: '© OpenStreetMap contributors (ODbL)',
  updatedAt: osm3s?.timestamp_osm_base ?? null,
  items: kept.map((m) => [m.id, m.name, m.address, m.lat, m.lon]),
}).replaceAll('],[', '],\n['));
console.log(`${elements.length} elements -> ${kept.length} mosques`);
