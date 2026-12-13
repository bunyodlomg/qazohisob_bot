import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import { prayerRouter } from './routes/prayer.js';
import { qazaRouter } from './routes/qaza.js';
import { qiblaRouter } from './routes/qibla.js';
import { mosquesRouter } from './routes/mosques.js';
import { flush, flushSync } from './store/qazaStore.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();

app.disable('x-powered-by');
app.set('trust proxy', true);
app.use(cors({ origin: process.env.CORS_ORIGIN?.split(',').map((s) => s.trim()) ?? '*' }));
app.use(express.json({ limit: '16kb' }));

app.get('/health', (_, res) => res.json({ ok: true, uptime: Math.round(process.uptime()) }));

app.use('/api/prayer', prayerRouter);
app.use('/api/qaza', (_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); }, qazaRouter);
app.use('/api/qibla', qiblaRouter);
app.use('/api/mosques', mosquesRouter);
app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));

const frontendDist = path.resolve(__dirname, '../../frontend/dist');
if (fs.existsSync(frontendDist)) {
  // Vite emits content-hashed files under /assets — cache them for a year.
  app.use('/assets', express.static(path.join(frontendDist, 'assets'), {
    immutable: true,
    maxAge: '365d',
    fallthrough: false,
  }));
  // Everything else (index.html etc.) must be revalidated so new deploys show up immediately.
  app.use(express.static(frontendDist, {
    index: false,
    setHeaders: (res) => res.setHeader('Cache-Control', 'no-cache'),
  }));
  app.get('*', (_req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(frontendDist, 'index.html'));
  });
  console.log(`Serving frontend from ${frontendDist}`);
}

app.use((err, _req, res, _next) => {
  const status = err.status ?? err.statusCode ?? 500;
  if (status >= 500) console.error(err);
  res.status(status).json({ error: status >= 500 && process.env.NODE_ENV === 'production' ? 'Server xatosi' : err.message });
});

const port = Number(process.env.PORT ?? 3000);
// HOST=127.0.0.1 keeps the API private behind a reverse proxy (nginx).
const host = process.env.HOST || undefined;
const server = app.listen(port, host, () => console.log(`API listening on ${host ?? '*'}:${port}`));

let shuttingDown = false;
async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`${signal} received, shutting down...`);
  server.close();
  try { await flush(); } catch {}
  process.exit(0);
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('exit', flushSync);
