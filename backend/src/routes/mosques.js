import { Router } from 'express';
import { nearbyMosques } from '../services/overpass.js';

export const mosquesRouter = Router();

mosquesRouter.get('/', async (req, res, next) => {
  try {
    const lat = Number.parseFloat(req.query.lat);
    const lon = Number.parseFloat(req.query.lon);
    const radius = Math.min(20000, Math.max(300, Number(req.query.radius) || 3000));
    if (!(Math.abs(lat) <= 90) || !(Math.abs(lon) <= 180)) {
      return res.status(400).json({ error: 'lat & lon required' });
    }
    const { items, beyond } = await nearbyMosques(lat, lon, radius);
    res.json({ count: beyond ? 0 : items.length, radius, beyond, items: items.slice(0, 50) });
  } catch (e) { next(e); }
});
