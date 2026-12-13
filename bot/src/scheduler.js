import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getAll, unsubscribe } from './subscribers.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const STATE_FILE = process.env.SCHEDULER_STATE_FILE
  ? path.resolve(process.env.SCHEDULER_STATE_FILE)
  : process.env.BOT_DATA_FILE
    ? path.join(path.dirname(path.resolve(process.env.BOT_DATA_FILE)), 'scheduler.json')
    : path.resolve(__dirname, '../data/scheduler.json');

const TZ = 'Asia/Tashkent';
const SEND_HOUR = Number(process.env.DIGEST_HOUR ?? 0);
const SEND_MIN = Number(process.env.DIGEST_MINUTE ?? 5);
// If the bot was down at send time, still send the digest until this hour.
const CATCH_UP_UNTIL_HOUR = Number(process.env.DIGEST_CATCHUP_UNTIL_HOUR ?? 10);
// Telegram allows ~30 messages/second for bulk sends; stay safely below.
const SEND_INTERVAL_MS = 40;

const clockFmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

function tashkentClock() {
  const o = {};
  for (const p of clockFmt.formatToParts(new Date())) o[p.type] = p.value;
  return { hour: Number(o.hour), minute: Number(o.minute), date: `${o.year}-${o.month}-${o.day}` };
}

async function readLastRun() {
  try { return JSON.parse(await fs.readFile(STATE_FILE, 'utf8')).lastRunDate ?? null; }
  catch { return null; }
}

async function writeLastRun(date) {
  await fs.mkdir(path.dirname(STATE_FILE), { recursive: true });
  await fs.writeFile(STATE_FILE, JSON.stringify({ lastRunDate: date }));
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function isGone(e) {
  const d = e?.description || e?.message || '';
  return e?.error_code === 403 || /blocked|deactivated|chat not found|user not found/i.test(d);
}

async function sendWithRetry(sendDigest, sub, attempts = 3) {
  for (let i = 1; ; i++) {
    try {
      return await sendDigest(sub);
    } catch (e) {
      const retryAfter = e?.parameters?.retry_after;
      if (e?.error_code === 429 && retryAfter && i < attempts) {
        await sleep((retryAfter + 1) * 1000);
        continue;
      }
      throw e;
    }
  }
}

export function startScheduler({ sendDigest }) {
  const label = `${String(SEND_HOUR).padStart(2, '0')}:${String(SEND_MIN).padStart(2, '0')} ${TZ}`;
  console.log(`Scheduler armed for ${label}`);
  let lastRunDate;
  let running = false;

  const tick = async () => {
    if (running) return;
    running = true;
    try {
      lastRunDate ??= await readLastRun();
      const c = tashkentClock();
      const minutes = c.hour * 60 + c.minute;
      const due = minutes >= SEND_HOUR * 60 + SEND_MIN && c.hour < CATCH_UP_UNTIL_HOUR;
      if (!due || lastRunDate === c.date) return;

      lastRunDate = c.date;
      await writeLastRun(c.date);
      const subs = await getAll();
      console.log(`Scheduler: dispatching to ${subs.length} subscribers`);
      let ok = 0; let failed = 0; let removed = 0;
      for (const sub of subs) {
        try {
          await sendWithRetry(sendDigest, sub);
          ok++;
        } catch (e) {
          failed++;
          if (isGone(e)) { await unsubscribe(sub.id); removed++; }
          else console.warn(`digest fail ${sub.id}: ${e.description || e.message}`);
        }
        await sleep(SEND_INTERVAL_MS);
      }
      console.log(`Scheduler: done — ${ok} sent, ${failed} failed, ${removed} unsubscribed`);
    } catch (e) {
      console.error('Scheduler tick failed:', e.message);
    } finally {
      running = false;
    }
  };

  const interval = setInterval(tick, 30_000);
  const first = setTimeout(tick, 5_000);
  return () => { clearInterval(interval); clearTimeout(first); };
}
