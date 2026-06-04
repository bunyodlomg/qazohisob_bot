import { getAll, unsubscribe } from './subscribers.js';

const TZ = 'Asia/Tashkent';
const SEND_HOUR = 0;
const SEND_MIN = 5;

let lastRunDate = null;

function tashkentClock() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hour12: false,
  }).formatToParts(new Date());
  const o = {};
  for (const p of parts) o[p.type] = p.value;
  return {
    hour: Number(o.hour), minute: Number(o.minute),
    date: `${o.year}-${o.month}-${o.day}`,
  };
}

export function startScheduler({ sendDigest }) {
  console.log(`Scheduler armed for ${String(SEND_HOUR).padStart(2,'0')}:${String(SEND_MIN).padStart(2,'0')} ${TZ}`);
  const tick = async () => {
    try {
      const c = tashkentClock();
      if (c.hour === SEND_HOUR && c.minute === SEND_MIN && lastRunDate !== c.date) {
        lastRunDate = c.date;
        const subs = await getAll();
        console.log(`Scheduler: dispatching to ${subs.length} subscribers`);
        for (const sub of subs) {
          try {
            await sendDigest(sub);
          } catch (e) {
            console.warn(`digest fail ${sub.id}: ${e.description || e.message}`);
            if (e.error_code === 403 || /blocked|deactivated|chat not found/i.test(e.description || '')) {
              await unsubscribe(sub.id);
            }
          }
          await new Promise((r) => setTimeout(r, 35));
        }
      }
    } catch (e) {
      console.error('Scheduler tick failed:', e.message);
    }
  };
  setInterval(tick, 30_000);
  // First check soon after boot too
  setTimeout(tick, 5_000);
}
