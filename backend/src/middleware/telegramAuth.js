import crypto from 'node:crypto';

const PRAYER_NAMES = ['bomdod', 'peshin', 'asr', 'shom', 'xufton'];
export { PRAYER_NAMES };

// initData older than this is rejected (default 24h). 0 disables the check.
const MAX_AGE_SECONDS = Number(process.env.INITDATA_MAX_AGE_SECONDS ?? 86_400);

// The HMAC secret depends only on the bot token, so derive it once per token.
let cachedToken = null;
let cachedSecret = null;
function secretFor(botToken) {
  if (botToken !== cachedToken) {
    cachedToken = botToken;
    cachedSecret = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
  }
  return cachedSecret;
}

function parseInitData(initData) {
  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  params.delete('hash');
  const dataCheckString = [...params.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${k}=${v}`)
    .join('\n');
  return { hash, dataCheckString, params };
}

export function verifyInitData(initData, botToken, now = Date.now()) {
  if (!initData || !botToken) return null;
  const { hash, dataCheckString, params } = parseInitData(initData);
  if (!hash || !/^[0-9a-f]{64}$/i.test(hash)) return null;

  const computed = crypto
    .createHmac('sha256', secretFor(botToken))
    .update(dataCheckString)
    .digest();
  const given = Buffer.from(hash, 'hex');
  if (given.length !== computed.length || !crypto.timingSafeEqual(given, computed)) return null;

  if (MAX_AGE_SECONDS > 0) {
    const authDate = Number(params.get('auth_date'));
    if (!Number.isFinite(authDate) || now / 1000 - authDate > MAX_AGE_SECONDS) return null;
  }

  const userRaw = params.get('user');
  if (!userRaw) return null;
  try {
    const user = JSON.parse(userRaw);
    return user && Number.isFinite(Number(user.id)) ? user : null;
  } catch {
    return null;
  }
}

export function telegramAuth(req, res, next) {
  // Dev mode: allow ?devUserId=123 when not in production
  if (process.env.NODE_ENV !== 'production' && req.query.devUserId) {
    req.tgUser = { id: Number(req.query.devUserId), first_name: 'Dev', username: 'dev' };
    return next();
  }

  const initData = req.get('X-Telegram-Init-Data') || '';
  const user = verifyInitData(initData, process.env.BOT_TOKEN);
  if (!user) {
    return res.status(401).json({ error: "Sessiya eskirgan. Ilovani Telegram ichida qayta oching." });
  }
  req.tgUser = user;
  next();
}
