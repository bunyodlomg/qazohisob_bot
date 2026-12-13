// Per-user bot settings: chosen city + daily digest subscription.
// Stored in data/subscribers.json. Older files ({ id, city, since }) are read
// as subscribed users, so existing subscribers keep receiving the digest.
import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FILE = process.env.BOT_DATA_FILE
  ? path.resolve(process.env.BOT_DATA_FILE)
  : path.resolve(__dirname, '../data/subscribers.json');
const FLUSH_DELAY_MS = 300;

let cache = null;
let loadPromise = null;
let dirty = false;
let timer = null;
let writing = Promise.resolve();

function load() {
  loadPromise ??= (async () => {
    try {
      const parsed = JSON.parse(await fs.readFile(FILE, 'utf8'));
      cache = parsed && typeof parsed === 'object' ? parsed : {};
    } catch (e) {
      if (e.code !== 'ENOENT') { loadPromise = null; throw e; }
      cache = {};
    }
    return cache;
  })();
  return loadPromise;
}

async function writeNow() {
  if (!dirty) return;
  dirty = false;
  await fs.mkdir(path.dirname(FILE), { recursive: true });
  const tmp = `${FILE}.${process.pid}.tmp`;
  try {
    await fs.writeFile(tmp, JSON.stringify(cache));
    await fs.rename(tmp, FILE);
  } catch (e) {
    dirty = true;
    throw e;
  }
}

function schedule() {
  dirty = true;
  if (timer) return;
  timer = setTimeout(() => {
    timer = null;
    writing = writing.then(writeNow).catch((e) => console.error('subscribers write failed:', e.message));
  }, FLUSH_DELAY_MS);
}

export async function flush() {
  if (timer) { clearTimeout(timer); timer = null; }
  writing = writing.then(writeNow).catch((e) => console.error('subscribers write failed:', e.message));
  await writing;
}

export function flushSync() {
  if (!dirty || !cache) return;
  try {
    fsSync.mkdirSync(path.dirname(FILE), { recursive: true });
    fsSync.writeFileSync(FILE, JSON.stringify(cache));
    dirty = false;
  } catch (e) {
    console.error('subscribers flushSync failed:', e.message);
  }
}

const isSubscribed = (u) => !!u && u.subscribed !== false;

async function upsert(id, patch) {
  await load();
  const key = String(id);
  const prev = cache[key] ?? { id: Number(id), subscribed: false };
  cache[key] = { ...prev, ...patch, id: Number(id) };
  schedule();
  return cache[key];
}

/** User settings or null. `subscribed` is normalised to a boolean. */
export async function get(id) {
  await load();
  const u = cache[String(id)];
  return u ? { ...u, subscribed: isSubscribed(u) } : null;
}

export async function setCity(id, city) {
  return upsert(id, { city });
}

export async function subscribe(id, city) {
  const prev = await get(id);
  return upsert(id, {
    city: city ?? prev?.city,
    subscribed: true,
    since: prev?.subscribed ? prev.since : new Date().toISOString(),
  });
}

export async function unsubscribe(id) {
  await load();
  if (!cache[String(id)]) return;
  return upsert(id, { subscribed: false });
}

/** All users who receive the daily digest. */
export async function getAll() {
  await load();
  return Object.values(cache).filter(isSubscribed);
}
