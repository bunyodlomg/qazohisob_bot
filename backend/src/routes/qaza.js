import { Router } from 'express';
import { telegramAuth } from '../middleware/telegramAuth.js';
import {
  ALL_KEYS,
  addEvent,
  getCalendar,
  getMe,
  reset,
  setDaily,
  setGoal,
  setSetup,
} from '../store/qazaStore.js';

export const qazaRouter = Router();

qazaRouter.get('/me', telegramAuth, async (req, res, next) => {
  try { res.json(await getMe(req.tgUser)); } catch (e) { next(e); }
});

qazaRouter.put('/me/setup', telegramAuth, async (req, res, next) => {
  try {
    const { birthDate, balighAge, prayingStartDate } = req.body ?? {};
    const isoOk = (s) => !s || /^\d{4}-\d{2}-\d{2}$/.test(s);
    if (!isoOk(birthDate) || !isoOk(prayingStartDate)) {
      return res.status(400).json({ error: 'sana YYYY-MM-DD formatda bo\'lishi kerak' });
    }
    res.json(await setSetup(req.tgUser, { birthDate, balighAge, prayingStartDate }));
  } catch (e) { next(e); }
});

qazaRouter.put('/me/goal', telegramAuth, async (req, res, next) => {
  try { res.json(await setGoal(req.tgUser, req.body?.goal ?? null)); } catch (e) { next(e); }
});

qazaRouter.post('/me/event', telegramAuth, async (req, res, next) => {
  try {
    const { prayer, type, count, date } = req.body ?? {};
    res.json(await addEvent(req.tgUser, { prayer, type, count: Number(count) || 1, date }));
  } catch (e) { next(e); }
});

qazaRouter.put('/me/daily', telegramAuth, async (req, res, next) => {
  try {
    const { date, prayer, status } = req.body ?? {};
    const normalized = status === 'null' ? null : status;
    res.json(await setDaily(req.tgUser, { date, prayer, status: normalized }));
  } catch (e) { next(e); }
});

qazaRouter.get('/me/calendar', telegramAuth, async (req, res, next) => {
  try {
    res.json(await getCalendar(req.tgUser, String(req.query.month ?? '')));
  } catch (e) { next(e); }
});

qazaRouter.post('/me/reset', telegramAuth, async (req, res, next) => {
  try { res.json(await reset(req.tgUser)); } catch (e) { next(e); }
});

export { ALL_KEYS };
