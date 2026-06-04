import { useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api.js';
import { PRAYERS, computePrayerTimes } from '../lib/prayer.js';
import { hapticImpact, hapticNotify } from '../lib/telegram.js';
import { sfx } from '../lib/sound.js';

const STORAGE = 'qh:region';

const DAILY = [
  { key: 'bomdod', uz: 'bomdod', label: 'Bomdod', accent: '#f59e0b' },
  { key: 'peshin', uz: 'peshin', label: 'Peshin', accent: '#fbbf24' },
  { key: 'asr',    uz: 'asr',    label: 'Asr',    accent: '#fb923c' },
  { key: 'shom',   uz: 'shom',   label: 'Shom',   accent: '#8b5cf6' },
  { key: 'xufton', uz: 'xufton', label: 'Xufton', accent: '#6366f1' },
];

const PRAYER_ICONS = {
  bomdod:  <path d="M4 18h16M6 14a6 6 0 0112 0M12 4v3M5 7l2 2M19 7l-2 2" />,
  quyosh:  <path d="M12 4v2m0 12v2M4 12H2m20 0h-2M6.3 6.3l1.4 1.4m8.6 8.6l1.4 1.4M6.3 17.7l1.4-1.4m8.6-8.6l1.4-1.4M12 8a4 4 0 100 8 4 4 0 000-8z" />,
  peshin:  <path d="M12 3v3m0 12v3M5 12H2m20 0h-3M5.6 5.6L7 7m10 10l1.4 1.4M5.6 18.4L7 17m10-10l1.4-1.4M12 7a5 5 0 100 10 5 5 0 000-10z" />,
  asr:     <path d="M4 18h16M7 14a5 5 0 0110 0M17 10l3-3M7 10L4 7" />,
  shom:    <path d="M3 18h18M5 14l4-8 4 6 3-3 3 5M21 18v1M3 18v1" />,
  xufton:  <path d="M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z M16 5l1 2 2 1-2 1-1 2-1-2-2-1 2-1 1-2z" />,
};

function Icon({ name }) {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor"
      strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      {PRAYER_ICONS[name]}
    </svg>
  );
}

export function PrayerPage() {
  const [regions, setRegions] = useState(null);
  const [regionSlug, setRegionSlug] = useState(() => localStorage.getItem(STORAGE) || 'toshkent');
  const [error, setError] = useState(null);
  const [qaza, setQaza] = useState(null);
  const [, tick] = useState(0);

  useEffect(() => {
    api.regions().then(setRegions).catch((e) => setError(e.message));
    api.qazaMe().then(setQaza).catch(() => {});
  }, []);

  useEffect(() => {
    const i = setInterval(() => tick((x) => x + 1), 30_000);
    return () => clearInterval(i);
  }, []);

  const region = useMemo(() => {
    if (!regions) return null;
    return regions.find((r) => r.slug === regionSlug) || regions.find((r) => r.slug === 'toshkent') || regions[0];
  }, [regions, regionSlug]);

  const computed = useMemo(() => {
    if (!region) return null;
    return computePrayerTimes(region.latitude, region.longitude);
  }, [region]);

  const today = useMemo(
    () => new Intl.DateTimeFormat('uz-UZ', {
      day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Tashkent',
    }).format(new Date()),
    [],
  );

  const countdown = useMemo(() => {
    if (!computed?.nextPrayerTime) return null;
    const diff = computed.nextPrayerTime.getTime() - Date.now();
    if (diff <= 0) return null;
    const h = Math.floor(diff / 3_600_000);
    const m = Math.floor((diff % 3_600_000) / 60_000);
    return `${h}s ${m}d`;
  }, [computed]);

  const nextLabel = computed && computed.nextPrayer !== 'none'
    ? PRAYERS.find((p) => p.key === computed.nextPrayer)?.label
    : null;

  async function setDaily(prayer, status) {
    if (!qaza) return;
    const current = qaza.today?.log?.[prayer] ?? null;
    const next = current === status ? null : status;
    try {
      const updated = await api.qazaDaily({ prayer, status: next });
      setQaza(updated);
      if (next === 'prayed') { hapticNotify('success'); sfx.success(); }
      else if (next === 'missed') { hapticImpact('medium'); sfx.warn(); }
      else { hapticImpact('light'); sfx.toggleOff(); }
    } catch (e) { setError(e.message); sfx.error(); }
  }

  return (
    <div className="page">
      <div className="hero hero--prayer">
        <div className="hero__deco" aria-hidden>
          <svg viewBox="0 0 200 200">
            <circle cx="170" cy="40" r="40" fill="url(#g1)" opacity="0.4"/>
            <circle cx="170" cy="40" r="22" fill="url(#g2)" opacity="0.6"/>
            <defs>
              <radialGradient id="g1"><stop offset="0%" stopColor="#fbbf24"/><stop offset="100%" stopColor="transparent"/></radialGradient>
              <radialGradient id="g2"><stop offset="0%" stopColor="#fde68a"/><stop offset="100%" stopColor="transparent"/></radialGradient>
            </defs>
          </svg>
        </div>
        <div className="hero__top">
          <div>
            <div className="hero__date">{today}</div>
            <div className="hero__city">
              <select
                className="hero__select"
                value={regionSlug}
                onChange={(e) => { setRegionSlug(e.target.value); localStorage.setItem(STORAGE, e.target.value); }}
              >
                {regions
                  ? regions.map((r) => <option key={r.slug} value={r.slug}>{r.name}</option>)
                  : <option>{regionSlug}</option>}
              </select>
            </div>
          </div>
        </div>

        {nextLabel && countdown && (
          <div className="hero__next">
            <div>
              <div className="hero__next-label muted small">Keyingi namoz</div>
              <div className="hero__next-name">{nextLabel}</div>
            </div>
            <div className="hero__next-time">{countdown}</div>
          </div>
        )}
      </div>

      {error && <div className="alert">{error}</div>}

      <div className="section-title">Bugungi vaqtlar</div>
      <div className="prayer-grid">
        {computed && PRAYERS.map((p) => {
          const isNext = p.key === computed.nextPrayer;
          return (
            <div key={p.uz} className={`prayer-card ${isNext ? 'prayer-card--next' : ''}`}>
              <div className="prayer-card__icon"><Icon name={p.uz} /></div>
              <div className="prayer-card__label">{p.label}</div>
              <div className="prayer-card__time">{computed.times[p.uz]}</div>
              {isNext && <div className="prayer-card__badge">Yaqin</div>}
            </div>
          );
        })}
      </div>

      <div className="section-title">Bugungi namozlar
        {qaza?.today && <span className="section-title__sub muted small"> · {qaza.today.date}</span>}
      </div>
      <ul className="daily">
        {DAILY.map((p) => {
          const status = qaza?.today?.log?.[p.key] ?? null;
          return (
            <li key={p.key} className={`daily-row daily-row--${status ?? 'none'}`}>
              <div className="daily-row__name">
                <span className="daily-row__dot" style={{ background: p.accent }}/>
                <span>{p.label}</span>
              </div>
              <div className="daily-row__time">{computed?.times?.[p.uz] ?? '—'}</div>
              <div className="daily-row__actions">
                <button
                  className={`day-btn day-btn--prayed ${status === 'prayed' ? 'is-on' : ''}`}
                  onClick={() => setDaily(p.key, 'prayed')}
                  disabled={!qaza}
                  aria-label="O'qidim"
                >
                  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
                </button>
                <button
                  className={`day-btn day-btn--missed ${status === 'missed' ? 'is-on' : ''}`}
                  onClick={() => setDaily(p.key, 'missed')}
                  disabled={!qaza}
                  aria-label="Qoldirdim"
                >
                  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
