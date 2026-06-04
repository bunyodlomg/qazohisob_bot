import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FILE = path.resolve(__dirname, '../data/subscribers.json');

let cache = null;
let lock = Promise.resolve();

async function load() {
  if (cache) return cache;
  try {
    cache = JSON.parse(await fs.readFile(FILE, 'utf8'));
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
    cache = {};
  }
  return cache;
}

async function persist() {
  await fs.mkdir(path.dirname(FILE), { recursive: true });
  const tmp = `${FILE}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(cache, null, 2));
  await fs.rename(tmp, FILE);
}

function withLock(fn) {
  const next = lock.then(fn, fn);
  lock = next.then(() => undefined, () => undefined);
  return next;
}

export async function subscribe(id, city) {
  await load();
  const key = String(id);
  cache[key] = { id: Number(id), city, since: cache[key]?.since ?? new Date().toISOString() };
  await withLock(persist);
  return cache[key];
}

export async function unsubscribe(id) {
  await load();
  delete cache[String(id)];
  await withLock(persist);
}

export async function get(id) {
  await load();
  return cache[String(id)] ?? null;
}

export async function getAll() {
  await load();
  return Object.values(cache);
}
