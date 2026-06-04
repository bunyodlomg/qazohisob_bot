import crypto from 'node:crypto';

const PRAYER_NAMES = ['bomdod', 'peshin', 'asr', 'shom', 'xufton'];
export { PRAYER_NAMES };

function parseInitData(initData) {
  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  params.delete('hash');
  const dataCheckString = [...params.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`)
    .join('\n');
  return { hash, dataCheckString, params };
}

export function verifyInitData(initData, botToken) {
  if (!initData || !botToken) return null;
  const { hash, dataCheckString, params } = parseInitData(initData);
  if (!hash) return null;

  const secretKey = crypto
    .createHmac('sha256', 'WebAppData')
    .update(botToken)
    .digest();
  const computed = crypto
    .createHmac('sha256', secretKey)
    .update(dataCheckString)
    .digest('hex');

  if (computed !== hash) return null;

  const userRaw = params.get('user');
  if (!userRaw) return null;
  try {
    return JSON.parse(userRaw);
  } catch {
    return null;
  }
}

export function telegramAuth(req, res, next) {
  const initData =
    req.header('X-Telegram-Init-Data') ||
    req.header('x-telegram-init-data') ||
    '';

  // Dev mode: allow ?devUserId=123 when not in production
  if (process.env.NODE_ENV !== 'production' && req.query.devUserId) {
    req.tgUser = {
      id: Number(req.query.devUserId),
      first_name: 'Dev',
      username: 'dev',
    };
    return next();
  }

  const user = verifyInitData(initData, process.env.BOT_TOKEN);
  if (!user) return res.status(401).json({ error: 'Invalid initData' });
  req.tgUser = user;
  next();
}
