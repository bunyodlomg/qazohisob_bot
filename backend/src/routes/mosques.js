import { Router } from 'express';
import { nearbyMosques } from '../services/overpass.js';

export const mosquesRouter = Router();

mosquesRouter.get('/', async (req, res, next) => {
  try {
    const lat = Number(req.query.lat);
    const lon = Number(req.query.lon);
    const radius = Math.min(20000, Math.max(300, Number(req.query.radius) || 3000));
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
      return res.status(400).json({ error: 'lat & lon required' });
    }
    const list = await nearbyMosques(lat, lon, radius);
    res.json({ count: list.length, radius, items: list.slice(0, 50) });
  } catch (e) { next(e); }
});
