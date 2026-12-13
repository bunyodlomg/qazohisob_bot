import { Router } from 'express';
import { getRegions } from '../services/islomApi.js';

export const prayerRouter = Router();

prayerRouter.get('/regions', async (_req, res, next) => {
  try {
    const data = await getRegions();
    // Region list changes rarely: let the Mini App / CDN cache it.
    res.set('Cache-Control', 'public, max-age=3600, stale-while-revalidate=86400');
    res.json(data);
  } catch (e) {
    next(e);
  }
});
