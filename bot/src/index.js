import 'dotenv/config';
import { Bot, GrammyError, InlineKeyboard } from 'grammy';
import { setCity, subscribe, unsubscribe, get as getUser, flush, flushSync } from './subscribers.js';
import { startScheduler } from './scheduler.js';
import { DEFAULT_SLUG, findRegion, getRegions } from './regions.js';
import { computeDay, formatDate, formatDuration, nextPrayer } from './prayer.js';

const token = process.env.BOT_TOKEN;
const webAppUrl = process.env.WEBAPP_URL?.trim() || '';
if (!token) { console.error('BOT_TOKEN is required'); process.exit(1); }

const bot = new Bot(token);
const PAGE_SIZE = 12;
const COLS = 3;
const HTML = { parse_mode: 'HTML', link_preview_options: { is_disabled: true } };

// ───── Helpers ─────

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function appUrl(path = '') {
  return path ? `${webAppUrl}#${path}` : webAppUrl;
}

async function userRegion(userId) {
  const u = await getUser(userId);
  return findRegion(u?.city ?? DEFAULT_SLUG);
}

/** Edits the message when possible; ignores the harmless "message is not modified" error. */
async function render(ctx, text, extra) {
  if (ctx.callbackQuery?.message) {
    try {
      await ctx.editMessageText(text, { ...HTML, ...extra });
      return;
    } catch (e) {
      if (e instanceof GrammyError && /not modified/i.test(e.description)) return;
      if (!(e instanceof GrammyError && /can't be edited|message to edit not found/i.test(e.description))) throw e;
    }
  }
  await ctx.reply(text, { ...HTML, ...extra });
}

// ───── Messages ─────

function nextLine(region, now = new Date()) {
  const next = nextPrayer(region, now);
  const when = next.tomorrow ? 'ertaga ' : '';
  return `⏳ <b>${next.name}</b>gacha — <b>${formatDuration(next.at - now)}</b> <i>(${when}${next.time})</i>`;
}

function prayerTimesText(region, now = new Date()) {
  const day = computeDay(region, 0, now);
  const next = nextPrayer(region, now);
  const rows = day.map((p) => {
    const isNext = !next.tomorrow && p.key === next.key;
    if (isNext) return `▶️ <b>${p.name} — ${p.time}</b>  · keyingi`;
    const mark = p.prayer && p.at <= now ? '  ✓' : '';
    return `${p.emoji} ${p.name} — <code>${p.time}</code>${mark}`;
  });
  return [
    `🕌 <b>Namoz vaqtlari</b>`,
    `📍 ${esc(region.name)}  ·  ${formatDate(now)}`,
    '',
    ...rows,
    '',
    nextLine(region, now),
  ].join('\n');
}

function welcomeText(firstName, region) {
  return [
    `🌙 <b>Assalomu alaykum${firstName ? `, ${esc(firstName)}` : ''}!</b>`,
    '',
    `<b>Qazo Hisob</b> — namoz vaqtlari, qibla, qazo hisobi va yaqin masjidlar bir joyda.`,
    '',
    `📍 ${esc(region.name)}  ·  ${formatDate()}`,
    nextLine(region),
    '',
    webAppUrl ? '👇 Ilovani ochish uchun pastdagi tugmani bosing.' : '👇 Kerakli bo\'limni tanlang.',
  ].join('\n');
}

const HELP = [
  'ℹ️ <b>Yordam</b>',
  '',
  '/start — bosh menyu',
  '/namoz — bugungi namoz vaqtlari',
  '/shahar — shaharni tanlash',
  '/obuna — har kuni namoz vaqtlarini olish',
  '/qazo — qazo hisobi',
  '/qibla — qibla yo\'nalishi',
  '/masjid — yaqin masjidlar',
  '',
  'Qazo hisobi, qibla kompasi va masjidlar xaritasi ilova ichida ishlaydi.',
].join('\n');

const SECTIONS = {
  qazo: {
    path: '/qaza', button: '📊 Qazo hisobini ochish',
    text: [
      '📊 <b>Qazo hisobi</b>',
      '',
      '• Tug\'ilgan sana va namozni boshlagan sanangizni kiriting — qarz avtomatik hisoblanadi',
      '• Har bir namoz uchun <b>+</b> (qoldirildi) va <b>−</b> (qaytarildi) tugmalari',
      '• Kunlik belgilar va oylik kalendar',
    ].join('\n'),
  },
  qibla: {
    path: '/qibla', button: '🧭 Qiblani topish',
    text: [
      '🧭 <b>Qibla</b>',
      '',
      'Ilova joylashuvingizni aniqlab, telefon kompasi orqali Ka\'ba yo\'nalishini ko\'rsatadi. Yo\'nalish topilganda tebranish va ovoz bilan bildiradi.',
    ].join('\n'),
  },
  masjid: {
    path: '/mosques', button: '🕌 Masjidlarni ko\'rish',
    text: [
      '🕌 <b>Yaqin masjidlar</b>',
      '',
      'Atrofingizdagi masjidlar masofasi bilan, bir bosishda xaritada yo\'l ko\'rsatish. Radius: 1 / 3 / 5 / 10 km.',
    ].join('\n'),
  },
};

function subscriptionText(user, region) {
  if (user?.subscribed) {
    return [
      '🔔 <b>Obuna faol</b>',
      '',
      `Har kuni <b>00:05</b> da <b>${esc(region.name)}</b> uchun namoz vaqtlari ovozsiz yuboriladi.`,
      '',
      'Shaharni o\'zgartirish yoki obunani to\'xtatish uchun tugmalardan foydalaning.',
    ].join('\n');
  }
  return [
    '🔕 <b>Obuna o\'chiq</b>',
    '',
    `Yoqsangiz, har kuni <b>00:05</b> da <b>${esc(region.name)}</b> uchun namoz vaqtlarini ovozsiz yuboramiz.`,
  ].join('\n');
}

// ───── Keyboards ─────

function mainMenu() {
  const kb = new InlineKeyboard();
  if (webAppUrl) kb.webApp('📲 Ilovani ochish', appUrl()).row();
  kb.text('🕌 Namoz vaqtlari', 'm:namoz').text('🔔 Obuna', 'm:obuna').row();
  kb.text('📊 Qazo', 'm:qazo').text('🧭 Qibla', 'm:qibla').text('📍 Masjid', 'm:masjid').row();
  kb.text('🏙 Shahar', 'pick:city:0').text('ℹ️ Yordam', 'm:help');
  return kb;
}

function namozKeyboard() {
  const kb = new InlineKeyboard()
    .text('🔄 Yangilash', 'm:namoz').text('🏙 Shahar', 'pick:city:0').row();
  if (webAppUrl) kb.webApp('📲 Ilovada ochish', appUrl('/prayer')).row();
  kb.text('‹ Menyu', 'm:home');
  return kb;
}

function sectionKeyboard(key) {
  const kb = new InlineKeyboard();
  if (webAppUrl) kb.webApp(SECTIONS[key].button, appUrl(SECTIONS[key].path)).row();
  kb.text('‹ Menyu', 'm:home');
  return kb;
}

function subscriptionKeyboard(user) {
  const kb = new InlineKeyboard();
  if (user?.subscribed) kb.text('🏙 Shaharni o\'zgartirish', 'pick:sub:0').row().text('🔕 Obunani to\'xtatish', 'sub:off');
  else kb.text('🔔 Obunani yoqish', 'sub:on').row().text('🏙 Shaharni tanlash', 'pick:sub:0');
  return kb.row().text('‹ Menyu', 'm:home');
}

async function cityPicker(mode, page, currentSlug) {
  const list = await getRegions();
  const pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
  // Open on the page that contains the current city when no page was requested.
  let p = page;
  if (p < 0) {
    const idx = list.findIndex((r) => r.slug === currentSlug);
    p = idx >= 0 ? Math.floor(idx / PAGE_SIZE) : 0;
  }
  p = Math.min(Math.max(0, p), pages - 1);

  const kb = new InlineKeyboard();
  list.slice(p * PAGE_SIZE, (p + 1) * PAGE_SIZE).forEach((r, i) => {
    kb.text(`${r.slug === currentSlug ? '✅ ' : ''}${r.name}`, `set:${mode}:${r.slug}`);
    if ((i + 1) % COLS === 0) kb.row();
  });
  kb.row();
  if (pages > 1) {
    kb.text(p > 0 ? '‹' : ' ', p > 0 ? `pick:${mode}:${p - 1}` : 'noop')
      .text(`${p + 1} / ${pages}`, 'noop')
      .text(p < pages - 1 ? '›' : ' ', p < pages - 1 ? `pick:${mode}:${p + 1}` : 'noop')
      .row();
  }
  kb.text('‹ Orqaga', mode === 'sub' ? 'm:obuna' : 'm:namoz');
  return kb;
}

// ───── Screens ─────

async function showHome(ctx) {
  const region = await userRegion(ctx.from.id);
  await render(ctx, welcomeText(ctx.from.first_name, region), { reply_markup: mainMenu() });
}

async function showNamoz(ctx) {
  const region = await userRegion(ctx.from.id);
  await render(ctx, prayerTimesText(region), { reply_markup: namozKeyboard() });
}

async function showSubscription(ctx) {
  const user = await getUser(ctx.from.id);
  const region = await findRegion(user?.city ?? DEFAULT_SLUG);
  await render(ctx, subscriptionText(user, region), { reply_markup: subscriptionKeyboard(user) });
}

async function showSection(ctx, key) {
  await render(ctx, SECTIONS[key].text, { reply_markup: sectionKeyboard(key) });
}

async function showPicker(ctx, mode, page = -1) {
  const user = await getUser(ctx.from.id);
  const current = user?.city ?? DEFAULT_SLUG;
  const title = mode === 'sub'
    ? '🏙 <b>Obuna uchun shaharni tanlang</b>'
    : '🏙 <b>Shaharni tanlang</b>\n\nNamoz vaqtlari shu shahar bo\'yicha ko\'rsatiladi.';
  await render(ctx, title, { reply_markup: await cityPicker(mode, page, current) });
}

// ───── Commands ─────

bot.command('start', showHome);
bot.command('help', (ctx) => render(ctx, HELP, { reply_markup: mainMenu() }));
bot.command('namoz', showNamoz);
bot.command('shahar', (ctx) => showPicker(ctx, 'city'));
bot.command('obuna', showSubscription);
bot.command('qazo', (ctx) => showSection(ctx, 'qazo'));
bot.command('qibla', (ctx) => showSection(ctx, 'qibla'));
bot.command('masjid', (ctx) => showSection(ctx, 'masjid'));

// ───── Callbacks ─────

bot.callbackQuery('noop', (ctx) => ctx.answerCallbackQuery());

bot.callbackQuery(/^m:(\w+)$/, async (ctx) => {
  const action = ctx.match[1];
  await ctx.answerCallbackQuery(action === 'namoz' && ctx.callbackQuery.message?.text?.startsWith('🕌') ? { text: 'Yangilandi' } : undefined);
  switch (action) {
    case 'home': return showHome(ctx);
    case 'namoz': return showNamoz(ctx);
    case 'obuna': return showSubscription(ctx);
    case 'help': return render(ctx, HELP, { reply_markup: mainMenu() });
    case 'qazo': case 'qibla': case 'masjid': return showSection(ctx, action);
    default: return undefined;
  }
});

bot.callbackQuery(/^pick:(city|sub):(\d+)$/, async (ctx) => {
  await ctx.answerCallbackQuery();
  await showPicker(ctx, ctx.match[1], Number(ctx.match[2]));
});

bot.callbackQuery(/^set:(city|sub):(.+)$/, async (ctx) => {
  const [, mode, slug] = ctx.match;
  const region = await findRegion(slug);
  if (mode === 'sub') {
    await subscribe(ctx.from.id, region.slug);
    await ctx.answerCallbackQuery({ text: `✅ ${region.name}` });
    return showSubscription(ctx);
  }
  await setCity(ctx.from.id, region.slug);
  await ctx.answerCallbackQuery({ text: `✅ ${region.name}` });
  return showNamoz(ctx);
});

bot.callbackQuery(/^sub:(on|off)$/, async (ctx) => {
  if (ctx.match[1] === 'on') {
    const user = await getUser(ctx.from.id);
    await subscribe(ctx.from.id, user?.city ?? DEFAULT_SLUG);
    await ctx.answerCallbackQuery({ text: '🔔 Obuna yoqildi' });
  } else {
    await unsubscribe(ctx.from.id);
    await ctx.answerCallbackQuery({ text: '🔕 Obuna to\'xtatildi' });
  }
  return showSubscription(ctx);
});

// Old keyboards (before this update) used `city:<slug>` / `sub:<slug>` / `sub:cancel`.
bot.callbackQuery(/^city:(.+)$/, async (ctx) => {
  await setCity(ctx.from.id, (await findRegion(ctx.match[1])).slug);
  await ctx.answerCallbackQuery();
  return showNamoz(ctx);
});
bot.callbackQuery(/^sub:(.+)$/, async (ctx) => {
  if (ctx.match[1] === 'cancel') await unsubscribe(ctx.from.id);
  else await subscribe(ctx.from.id, (await findRegion(ctx.match[1])).slug);
  await ctx.answerCallbackQuery();
  return showSubscription(ctx);
});

// Users who block the bot stop receiving the digest.
bot.on('my_chat_member', async (ctx) => {
  const status = ctx.myChatMember.new_chat_member.status;
  if (ctx.chat.type === 'private' && (status === 'kicked' || status === 'left')) {
    await unsubscribe(ctx.from.id);
  }
});

bot.on('message', (ctx) => render(ctx, 'Bo\'limni tanlang 👇', { reply_markup: mainMenu() }));

bot.catch((err) => {
  const e = err.error;
  console.error(`Bot error (update ${err.ctx?.update?.update_id}):`, e instanceof GrammyError ? e.description : e);
});

// ───── Digest ─────

async function sendDigest(sub) {
  const region = await findRegion(sub.city ?? DEFAULT_SLUG);
  const kb = new InlineKeyboard().text('🔄 Yangilash', 'm:namoz');
  if (webAppUrl) kb.webApp('📲 Ilovani ochish', appUrl('/prayer'));
  await bot.api.sendMessage(sub.id, prayerTimesText(region), {
    ...HTML,
    disable_notification: true,
    reply_markup: kb,
  });
}

// ───── Boot ─────

async function registerCommands() {
  await bot.api.setMyCommands([
    { command: 'start',  description: '🌙 Bosh menyu' },
    { command: 'namoz',  description: '🕌 Bugungi namoz vaqtlari' },
    { command: 'shahar', description: '🏙 Shaharni tanlash' },
    { command: 'obuna',  description: '🔔 Kunlik namoz vaqtlari' },
    { command: 'qazo',   description: '📊 Qazo hisobi' },
    { command: 'qibla',  description: '🧭 Qibla yo\'nalishi' },
    { command: 'masjid', description: '📍 Yaqin masjidlar' },
    { command: 'help',   description: 'ℹ️ Yordam' },
  ]);
  if (webAppUrl) {
    try {
      await bot.api.setChatMenuButton({
        menu_button: { type: 'web_app', text: 'Ilova', web_app: { url: webAppUrl } },
      });
    } catch (e) { console.warn('setChatMenuButton:', e.message); }
  }
}

console.log('Bot starting (long polling)...');
registerCommands().catch((e) => console.warn('registerCommands:', e.message));
getRegions().catch(() => {}); // warm the region cache
const stopScheduler = startScheduler({ sendDigest });

async function shutdown(signal) {
  console.log(`${signal} received, stopping bot...`);
  stopScheduler();
  await bot.stop().catch(() => {});
  await flush();
  process.exit(0);
}
process.once('SIGINT', () => shutdown('SIGINT'));
process.once('SIGTERM', () => shutdown('SIGTERM'));
process.on('exit', flushSync);

bot.start({ allowed_updates: ['message', 'callback_query', 'my_chat_member'] });
