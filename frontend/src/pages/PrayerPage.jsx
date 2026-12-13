import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, cachedRegions } from '../lib/api.js';
import {
  computeSchedule, formatCountdown, formatTime, gregorianLabel, hijriLabel, tashkentDate,
} from '../lib/prayer.js';
import { hapticImpact, hapticNotify } from '../lib/telegram.js';
import { sfx } from '../lib/sound.js';
import { Icon, StarMark } from '../components/Icons.jsx';

const STORAGE = 'qh:region';
const DEFAULT_SLUG = 'toshkent';
const FALLBACK_REGION = { slug: DEFAULT_SLUG, name: 'Toshkent', latitude: 41.3111, longitude: 69.2797 };

function readSlug() {
  try { return localStorage.getItem(STORAGE) || DEFAULT_SLUG; } catch { return DEFAULT_SLUG; }
}

/** Ticks every `ms` while the page is visible, and right away when it becomes visible again. */
function useNow(ms) {
  const [now, setNow] = useState(() => new Date());
  const refresh = useCallback(() => setNow(new Date()), []);
  useEffect(() => {
    let id = null;
    const start = () => { stop(); setNow(new Date()); id = setInterval(() => setNow(new Date()), ms); };
    const stop = () => { if (id) clearInterval(id); id = null; };
    const onVis = () => (document.hidden ? stop() : start());
    start();
    document.addEventListener('visibilitychange', onVis);
    return () => { stop(); document.removeEventListener('visibilitychange', onVis); };
  }, [ms]);
  return [now, refresh];
}

/** Live countdown lives in its own component so only it re-renders every second. */
const Countdown = memo(function Countdown({ target, from, onElapsed }) {
  const [now] = useNow(1000);
  const left = target - now;
  const total = Math.max(1, target - from);
  const pct = Math.min(100, Math.max(0, ((total - left) / total) * 100));
  const elapsedRef = useRef(false);
  useEffect(() => {
    if (left <= 0 && !elapsedRef.current) { elapsedRef.current = true; onElapsed?.(); }
    if (left > 0) elapsedRef.current = false;
  }, [left, onElapsed]);
  return (
    <>
      <div className="hero__countdown" aria-live="off">{formatCountdown(left)}</div>
      <div className="hero__progress" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
        <div className="hero__progress-fill" style={{ width: `${pct}%` }} />
      </div>
    </>
  );
});

export function PrayerPage() {
  const [regions, setRegions] = useState(() => cachedRegions());
  const [regionSlug, setRegionSlug] = useState(readSlug);
  const [error, setError] = useState(null);
  const [qaza, setQaza] = useState(null);
  const [pending, setPending] = useState(null);
  const [now, refreshNow] = useNow(20_000);
  const dayKey = tashkentDate(now);

  useEffect(() => {
    api.regions().then(setRegions).catch((e) => { if (!regions) setError(e.message); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Reload today's log on first open and whenever the Tashkent date rolls over.
  useEffect(() => {
    api.qazaMe().then(setQaza).catch(() => {});
  }, [dayKey]);

  const region = useMemo(() => {
    const list = regions ?? [];
    return list.find((r) => r.slug === regionSlug)
      ?? list.find((r) => r.slug === DEFAULT_SLUG)
      ?? list[0]
      ?? FALLBACK_REGION;
  }, [regions, regionSlug]);

  const schedule = useMemo(
    () => computeSchedule(region.latitude, region.longitude, now),
    [region, now],
  );
  const dates = useMemo(() => ({ greg: gregorianLabel(now), hijri: hijriLabel(now) }), [dayKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const onElapsed = useCallback(() => { refreshNow(); hapticNotify('success'); }, [refreshNow]);

  const log = qaza?.today?.date === dayKey ? qaza.today.log : {};
  const doneCount = Object.values(log).filter((s) => s === 'prayed').length;

  function changeRegion(slug) {
    setRegionSlug(slug);
    try { localStorage.setItem(STORAGE, slug); } catch {}
  }

  async function setDaily(prayer, status) {
    if (!qaza || pending) return;
    const current = log[prayer] ?? null;
    const next = current === status ? null : status;
    const before = qaza;
    // Optimistic: flip the toggle immediately, roll back if the server refuses.
    setQaza({ ...qaza, today: { ...qaza.today, log: { ...qaza.today.log, [prayer]: next } } });
    setPending(prayer);
    if (next === 'prayed') { hapticNotify('success'); sfx.success(); }
    else if (next === 'missed') { hapticImpact('medium'); sfx.warn(); }
    else { hapticImpact('light'); sfx.toggleOff(); }
    try {
      setQaza(await api.qazaDaily({ prayer, status: next, date: dayKey }));
      setError(null);
    } catch (e) {
      setQaza(before);
      setError(e.message);
      sfx.error();
    } finally {
      setPending(null);
    }
  }

  const { today, next, prev, tomorrow } = schedule;

  return (
    <div className="page page--prayer">
      <section className="hero">
        <div className="hero__pattern" aria-hidden />
        <div className="hero__head">
          <label className="city-select">
            <Icon name="pin" size={16} />
            <select value={region.slug} onChange={(e) => changeRegion(e.target.value)} aria-label="Shahar">
              {(regions ?? [region]).map((r) => <option key={r.slug} value={r.slug}>{r.name}</option>)}
            </select>
            <Icon name="chevronDown" size={14} stroke={2.2} />
          </label>
          <StarMark size={26} className="hero__mark" />
        </div>

        <div className="hero__dates">
          <span>{dates.greg.weekday}, {dates.greg.date}</span>
          {dates.hijri && <span className="hero__hijri">{dates.hijri}</span>}
        </div>

        <div className="hero__next">
          <div className="hero__next-label">{tomorrow ? 'Ertangi' : 'Keyingi'} namoz</div>
          <div className="hero__next-row">
            <div className="hero__next-name">{next.label}</div>
            <div className="hero__next-time">{formatTime(next.at)}</div>
          </div>
          <Countdown key={next.at.getTime()} target={next.at} from={prev.at} onElapsed={onElapsed} />
        </div>
      </section>

      {error && <div className="alert" role="alert">{error}</div>}

      <div className="section-head">
        <h2 className="section-title">Bugungi namozlar</h2>
        {qaza && <span className="pill pill--gold">{doneCount} / 5 o'qildi</span>}
      </div>

      <ul className="timeline">
        {today.map((p) => {
          const isNext = !tomorrow && p.key === next.key;
          const started = p.at <= now;
          const status = p.prayer ? log[p.uz] ?? null : null;
          const cls = [
            'tl-row',
            !p.prayer && 'tl-row--sun',
            isNext && 'tl-row--next',
            started && !isNext && 'tl-row--past',
            status && `tl-row--${status}`,
          ].filter(Boolean).join(' ');
          return (
            <li key={p.key} className={cls}>
              <span className="tl-row__icon"><Icon name={p.uz} /></span>
              <span className="tl-row__name">
                {p.label}
                {isNext && <span className="tl-row__badge">Keyingi</span>}
              </span>
              <span className="tl-row__time">{p.time}</span>
              {p.prayer ? (
                <span className="tl-row__actions">
                  <button
                    className={`day-btn day-btn--prayed ${status === 'prayed' ? 'is-on' : ''}`}
                    onClick={() => setDaily(p.uz, 'prayed')}
                    disabled={!qaza || pending === p.uz}
                    aria-pressed={status === 'prayed'}
                    aria-label={`${p.label}: o'qidim`}
                  ><Icon name="check" size={17} stroke={2.6} /></button>
                  <button
                    className={`day-btn day-btn--missed ${status === 'missed' ? 'is-on' : ''}`}
                    onClick={() => setDaily(p.uz, 'missed')}
                    disabled={!qaza || pending === p.uz}
                    aria-pressed={status === 'missed'}
                    aria-label={`${p.label}: qoldirdim`}
                  ><Icon name="close" size={17} stroke={2.6} /></button>
                </span>
              ) : <span className="tl-row__actions tl-row__actions--empty" />}
            </li>
          );
        })}
      </ul>

      <p className="footnote">
        Qoldirilgan namozlar qazo hisobiga avtomatik qo'shiladi. Vaqtlar Hanafiy mazhabi bo'yicha hisoblangan.
      </p>
    </div>
  );
}
