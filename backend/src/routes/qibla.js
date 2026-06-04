import { Router } from 'express';

export const qiblaRouter = Router();

// Kaaba (Makka) koordinatalari
const KAABA_LAT = 21.4225;
const KAABA_LON = 39.8262;

function toRad(deg) {
  return (deg * Math.PI) / 180;
}
function toDeg(rad) {
  return (rad * 180) / Math.PI;
}

// Buyuk doira bo'yicha boshlanish azimutini hisoblash (true north dan)
function qiblaBearing(lat, lon) {
  const φ1 = toRad(lat);
  const φ2 = toRad(KAABA_LAT);
  const Δλ = toRad(KAABA_LON - lon);
  const y = Math.sin(Δλ) * Math.cos(φ2);
  const x =
    Math.cos(φ1) * Math.sin(φ2) -
    Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ);
  const θ = Math.atan2(y, x);
  return (toDeg(θ) + 360) % 360;
}

qiblaRouter.get('/', (req, res) => {
  const lat = Number(req.query.lat);
  const lon = Number(req.query.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    return res.status(400).json({ error: 'lat & lon required' });
  }
  const bearing = qiblaBearing(lat, lon);
  res.json({
    bearing,
    kaaba: { lat: KAABA_LAT, lon: KAABA_LON },
    from: { lat, lon },
  });
});
