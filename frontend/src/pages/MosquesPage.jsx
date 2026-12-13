import { useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import { getLocation } from '../lib/location.js';

function fmtDistance(m) {
  if (m < 1000) return `${m} m`;
  return `${(m / 1000).toFixed(m < 10_000 ? 1 : 0)} km`;
}

function openMap(lat, lon, name) {
  const url = `https://www.google.com/maps/search/?api=1&query=${lat},${lon}`;
  const tg = window.Telegram?.WebApp;
  if (tg?.openLink) tg.openLink(url, { try_instant_view: false });
  else window.open(url, '_blank');
}

const MosqueIcon = () => (
  <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor"
    strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 2c1.5 2 4 3 4 6v2H8V8c0-3 2.5-4 4-6z"/>
    <path d="M6 22V11h12v11"/>
    <path d="M10 22v-4a2 2 0 014 0v4"/>
    <path d="M3 22V14a3 3 0 016 0v8M15 22v-8a3 3 0 016 0v8"/>
  </svg>
);

const ArrowIcon = () => (
  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor"
    strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <line x1="5" y1="12" x2="19" y2="12"/>
    <polyline points="12 5 19 12 12 19"/>
  </svg>
);

const LocateIcon = () => (
  <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor"
    strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="10" r="3"/>
    <path d="M12 21s-7-6.5-7-12a7 7 0 0114 0c0 5.5-7 12-7 12z"/>
  </svg>
);

export function MosquesPage() {
  const [items, setItems] = useState(null);
  const [error, setError] = useState(null);
  const [radius, setRadius] = useState(3000);
  const [coords, setCoords] = useState(null);

  const [beyond, setBeyond] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    getLocation({ fresh: attempt > 0 })
      .then((p) => { if (alive) setCoords({ lat: p.lat, lon: p.lon }); })
      .catch((e) => { if (alive) setError(e.message); });
    return () => { alive = false; };
  }, [attempt]);

  useEffect(() => {
    if (!coords) return undefined;
    let alive = true; // ignore answers for a radius the user already left
    setItems(null);
    setError(null);
    api.mosques(coords.lat, coords.lon, radius)
      .then((r) => { if (alive) { setItems(r.items); setBeyond(r.beyond); } })
      .catch((e) => { if (alive) setError(e.message); });
    return () => { alive = false; };
  }, [coords, radius]);

  function retry() {
    setError(null);
    setCoords(null);
    setAttempt((n) => n + 1);
  }

  return (
    <div className="page">
      <div className="mosq-head">
        <div>
          <div className="mosq-head__eyebrow">Atrofingiz</div>
          <h1 className="mosq-head__title">Yaqin masjidlar</h1>
        </div>
        {coords && (
          <div className="mosq-head__loc">
            <LocateIcon />
            <span>{coords.lat.toFixed(3)}, {coords.lon.toFixed(3)}</span>
          </div>
        )}
      </div>

      <div className="mosq-filters">
        {[1000, 3000, 5000, 10000].map((r) => (
          <button key={r}
            className={`mosq-chip ${r === radius ? 'is-active' : ''}`}
            onClick={() => setRadius(r)}>
            {fmtDistance(r)}
          </button>
        ))}
      </div>

      {error && (
        <>
          <div className="alert" role="alert">{error}</div>
          <button className="btn" onClick={retry}>Qayta urinish</button>
        </>
      )}
      {!coords && !error && <div className="muted">Joylashuv aniqlanmoqda…</div>}
      {coords && !items && !error && (
        <>
          <div className="skeleton skeleton--mosque"/>
          <div className="skeleton skeleton--mosque" style={{ marginTop: 10 }}/>
          <div className="skeleton skeleton--mosque" style={{ marginTop: 10 }}/>
        </>
      )}

      {items && items.length > 0 && (
        <div className="mosq-meta muted small">
          {beyond ? "Bu radiusda masjid topilmadi. Eng yaqinlari:" : `${items.length} ta masjid topildi`}
        </div>
      )}

      {items && items.length === 0 && (
        <div className="empty">
          <div className="empty__icon"><MosqueIcon /></div>
          <div className="empty__title">Bu radiusda masjid topilmadi</div>
          <div className="empty__sub muted small">Radiusni kattalashtiring</div>
        </div>
      )}

      {items && items.length > 0 && (
        <ul className="mosq-list">
          {items.map((m, idx) => (
            <li key={m.id} className="mosq-card">
              <div className="mosq-card__avatar"><MosqueIcon /></div>
              <div className="mosq-card__body">
                <div className="mosq-card__name">{m.name}</div>
                {m.address && <div className="mosq-card__addr">{m.address}</div>}
                {idx === 0 && <span className="mosq-card__tag">Eng yaqin</span>}
              </div>
              <div className="mosq-card__side">
                <div className="mosq-card__dist">{fmtDistance(m.distance)}</div>
                <button className="mosq-card__route" onClick={() => openMap(m.lat, m.lon, m.name)}>
                  Yo'l <ArrowIcon />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {items && <p className="footnote">Ma'lumot: © OpenStreetMap ishtirokchilari</p>}
    </div>
  );
}
