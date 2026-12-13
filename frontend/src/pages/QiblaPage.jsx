import { useEffect, useRef, useState } from 'react';
import { qiblaBearing } from '../lib/prayer.js';
import { hapticImpact, hapticNotify } from '../lib/telegram.js';
import { sfx } from '../lib/sound.js';
import { getCompassStatus, requestCompass, subscribeCompass } from '../lib/compass.js';
import { StarMark } from '../components/Icons.jsx';

const ALIGN_THRESHOLD = 4;

function angleDelta(a, b) {
  return ((a - b + 540) % 360) - 180;
}

export function QiblaPage() {
  const [bearing, setBearing] = useState(null);
  const [heading, setHeading] = useState(null);
  const [status, setStatus] = useState(getCompassStatus());
  const [error, setError] = useState(null);
  const [aligned, setAligned] = useState(false);

  const prevHeadingRef = useRef(null);
  const wasAlignedRef = useRef(false);

  useEffect(() => {
    if (!('geolocation' in navigator)) {
      setError('Geolokatsiya qo\'llab-quvvatlanmaydi');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => setBearing(qiblaBearing(pos.coords.latitude, pos.coords.longitude)),
      (e) => setError(e.message || 'Joylashuv rad etildi'),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }, []);

  useEffect(() => {
    const unsub = subscribeCompass((h) => setHeading(h));
    return unsub;
  }, []);

  async function handleEnable() {
    const s = await requestCompass();
    setStatus(s);
    if (s === 'denied') setError("Kompas uchun ruxsat berilmadi");
  }

  useEffect(() => {
    if (bearing == null || heading == null) return;
    const prev = prevHeadingRef.current;
    if (prev != null && Math.abs(angleDelta(heading, prev)) >= 1) hapticImpact('light');
    prevHeadingRef.current = heading;

    const delta = Math.abs(angleDelta(bearing, heading));
    const isAligned = delta <= ALIGN_THRESHOLD;
    setAligned(isAligned);
    if (isAligned && !wasAlignedRef.current) {
      hapticNotify('success');
      hapticImpact('heavy');
      sfx.align();
    }
    wasAlignedRef.current = isAligned;
  }, [heading, bearing]);

  const rotation = bearing != null && heading != null ? bearing - heading : 0;
  const needsPerm = status !== 'ready';

  return (
    <div className={`page qibla-page ${aligned ? 'qibla-page--aligned' : ''}`}>
      <header className="page-head">
        <div>
          <div className="page-head__eyebrow">Ka'ba yo'nalishi</div>
          <h1 className="page-head__title">Qibla</h1>
        </div>
        {bearing != null && <span className="pill pill--gold">{Math.round(bearing)}°</span>}
      </header>

      {error && <div className="alert">{error}</div>}

      <div className="qibla-stage">
        <div className="qibla-rose">
          {['Sh', 'Shq', 'J', "G'"].map((dir, i) => (
            <div key={dir} className="qibla-rose__cardinal"
              style={{ transform: `translate(-50%, -50%) rotate(${i * 90 - (heading || 0)}deg) translateY(-118px) rotate(${-(i * 90 - (heading || 0))}deg)` }}>
              {dir}
            </div>
          ))}
          <div
            className="qibla-needle"
            style={{ transform: `translate(-50%, -100%) rotate(${rotation}deg)`, transformOrigin: '50% 100%' }}
          />
          <div className="qibla-ticks" aria-hidden />
          <div className="qibla-center">
            <StarMark size={34} className="qibla-kaaba" />
          </div>
        </div>

        <div className="qibla-readout">
          {bearing == null
            ? <span>Joylashuv aniqlanmoqda…</span>
            : aligned
              ? <span className="qibla-readout--ok">Qibla topildi</span>
              : heading == null
                ? <span>{needsPerm ? 'Kompasni yoqing' : 'Telefonni gorizontal tuting'}</span>
                : <span>{Math.round(angleDelta(bearing, heading))}°</span>
          }
        </div>
      </div>

      {needsPerm && (
        <button className="btn btn--lg" onClick={handleEnable}>Kompasni yoqish</button>
      )}
      <p className="footnote">Telefonni tekis ushlang va metall buyumlardan uzoqroq turing. Yo'nalish topilganda telefon tebranadi.</p>
    </div>
  );
}
