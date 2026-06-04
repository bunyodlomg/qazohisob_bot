import { Router } from 'express';
import { getRegions } from '../services/islomApi.js';

export const prayerRouter = Router();

prayerRouter.get('/regions', async (_req, res, next) => {
  try {
    const data = await getRegions();
    res.json(data);
  } catch (e) {
    next(e);
  }
});
