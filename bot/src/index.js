import 'dotenv/config';
import { Bot, InlineKeyboard } from 'grammy';
import { CalculationMethod, Coordinates, Madhab, PrayerTimes } from 'adhan';
import { subscribe, unsubscribe, get as getSub } from './subscribers.js';
import { startScheduler } from './scheduler.js';

const token = process.env.BOT_TOKEN;
const webAppUrl = process.env.WEBAPP_URL;
if (!token) { console.error('BOT_TOKEN is required'); process.exit(1); }

const bot = new Bot(token);

const CITIES = [
  { slug: 'toshkent',  name: 'Toshkent',  lat: 41.3111, lon: 69.2797 },
  { slug: 'samarqand', name: 'Samarqand', lat: 39.6542, lon: 66.9597 },
  { slug: 'buxoro',    name: 'Buxoro',    lat: 39.7747, lon: 64.4286 },
  { slug: 'andijon',   name: 'Andijon',   lat: 40.7821, lon: 72.3442 },
  { slug: 'namangan',  name: 'Namangan',  lat: 41.0011, lon: 71.6726 },
  { slug: 'fargona',   name: "Farg'ona",  lat: 40.3894, lon: 71.7864 },
  { slug: 'nukus',     name: 'Nukus',     lat: 42.4630, lon: 59.6166 },
  { slug: 'xiva',      name: 'Xiva',      lat: 41.3784, lon: 60.3636 },
  { slug: 'termiz',    name: 'Termiz',    lat: 37.2242, lon: 67.2783 },
  { slug: 'qarshi',    name: 'Qarshi',    lat: 38.8606, lon: 65.7892 },
  { slug: 'navoiy',    name: 'Navoiy',    lat: 40.0844, lon: 65.3792 },
];
const cityBySlug = (slug) => CITIES.find((c) => c.slug === slug) ?? CITIES[0];

const timeFmt = new Intl.DateTimeFormat('en-GB', {
  hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Tashkent',
});
const dateFmt = new Intl.DateTimeFormat('uz-UZ', {
  day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Tashkent',
});

function computeForCity(citySlug, when = new Date()) {
  const city = cityBySlug(citySlug);
  const params = CalculationMethod.MuslimWorldLeague();
  params.madhab = Madhab.Hanafi;
  const pt = new PrayerTimes(new Coordinates(city.lat, city.lon), when, params);
  return {
    city,
    bomdod: timeFmt.format(pt.fajr),
    quyosh: timeFmt.format(pt.sunrise),
    peshin: timeFmt.format(pt.dhuhr),
    asr:    timeFmt.format(pt.asr),
    shom:   timeFmt.format(pt.maghrib),
    xufton: timeFmt.format(pt.isha),
  };
}

function escape(s) {
  return String(s).replace(/[_*[\]()~\`>#+\-=|{}.!\\]/g, (c) => `\\${c}`);
}

function namozMessage(citySlug) {
  const t = computeForCity(citySlug);
  return `📿 *${escape(t.city.name)}* — ${escape(dateFmt.format(new Date()))}

🌅 Bomdod    \`${t.bomdod}\`
☀️ Quyosh    \`${t.quyosh}\`
🌞 Peshin    \`${t.peshin}\`
🌇 Asr       \`${t.asr}\`
🌆 Shom      \`${t.shom}\`
🌙 Xufton    \`${t.xufton}\``;
}

function appButton(label = '📲 Ilovani ochish', path = '') {
  const kb = new InlineKeyboard();
  if (webAppUrl) kb.webApp(label, path ? `${webAppUrl}#${path}` : webAppUrl);
  return kb;
}

function cityKeyboard(currentSlug, action) {
  const kb = new InlineKeyboard();
  CITIES.forEach((c, i) => {
    kb.text(`${c.slug === currentSlug ? '✓ ' : ''}${c.name}`, `${action}:${c.slug}`);
    if ((i + 1) % 3 === 0) kb.row();
  });
  if (CITIES.length % 3) kb.row();
  if (action === 'sub') kb.text('🔕 Obunani bekor qilish', 'sub:cancel');
  else if (webAppUrl) kb.webApp('📲 Ilovani ochish', webAppUrl);
  return kb;
}

const WELCOME = `🕌 *Assalomu alaykum\\!*

*Qazo Hisob* — sizning yo'ldoshingiz:

📿 Namoz vaqtlari
🧭 Qibla yo'nalishi
📊 Qazo hisobi va kalendar
🕌 Yaqin masjidlar

Tugmani bosing va ilovani oching\\.`;

const HELP = `📋 *Buyruqlar*

/start — boshlash va ilovani ochish
/namoz — bugungi namoz vaqtlari
/qibla — qibla yo'nalishi haqida
/qazo — qazo hisobi
/masjid — yaqin masjidlar
/obuna — har kuni namoz vaqtlarini olish
/help — yordam

📲 Ilovani ochish uchun /start dagi tugmani bosing\\.`;

const QIBLA = `🧭 *Qibla*

Qibla — Makka shahridagi *Ka'baga* yo'nalish\\. Ilovada:

• Joylashuvingiz aniqlanadi
• Telefon kompasi orqali real vaqt yo'nalish
• Topganda yashil chiziq va vibratsiya bilan tasdiq

📲 Ilovani ochib qibla yo'nalishini aniqlang\\.`;

const QAZO = `📊 *Qazo hisobi*

• Tug'ilgan va namozni boshlagan sanangizni kiriting
• Qazo qarzi avtomatik hisoblanadi
• \`−\` — qazoni o'qib qaytarsangiz
• \`+\` — yangi qazo qo'shish
• Kalendarda har kungi holat ko'rinadi`;

const MASJID = `🕌 *Yaqin masjidlar*

OpenStreetMap orqali atrofdagi masjidlar:

• Nomi va manzili
• Sizdan masofa
• "Yo'l ko'rsat" tugmasi orqali xaritada ochish

Radius: 1 / 3 / 5 / 10 km\\.`;

function subscriptionStatusText(sub) {
  if (!sub) {
    return `🔔 *Avto namoz vaqtlari*

Har kuni *00:05* da bugungi namoz vaqtlarini avtomatik yuboramiz\\.

Shaharni tanlash uchun pastdagi tugmani bosing\\.`;
  }
  const city = cityBySlug(sub.city).name;
  return `🔔 *Obunada turibsiz*

Har kuni *00:05* da *${escape(city)}* uchun namoz vaqtlari yuboriladi\\.

Shaharni o'zgartirish yoki bekor qilish uchun pastdagi tugmalardan birini tanlang\\.`;
}

// ───── Komandalar ─────

bot.command('start', async (ctx) => {
  await ctx.reply(WELCOME, { parse_mode: 'MarkdownV2', reply_markup: appButton() });
});

bot.command('help', async (ctx) => {
  await ctx.reply(HELP, { parse_mode: 'MarkdownV2' });
});

bot.command('namoz', async (ctx) => {
  const sub = await getSub(ctx.from.id);
  const slug = sub?.city ?? 'toshkent';
  await ctx.reply(namozMessage(slug), {
    parse_mode: 'MarkdownV2',
    reply_markup: cityKeyboard(slug, 'city'),
  });
});

bot.command('qibla', async (ctx) => {
  await ctx.reply(QIBLA, { parse_mode: 'MarkdownV2', reply_markup: appButton('🧭 Qibla bo\'limi', '/qibla') });
});
bot.command('qazo', async (ctx) => {
  await ctx.reply(QAZO, { parse_mode: 'MarkdownV2', reply_markup: appButton('📊 Qazo bo\'limi', '/qaza') });
});
bot.command('masjid', async (ctx) => {
  await ctx.reply(MASJID, { parse_mode: 'MarkdownV2', reply_markup: appButton('🕌 Masjid bo\'limi', '/mosques') });
});

bot.command('obuna', async (ctx) => {
  const sub = await getSub(ctx.from.id);
  const slug = sub?.city ?? 'toshkent';
  if (!sub) await subscribe(ctx.from.id, slug);
  await ctx.reply(subscriptionStatusText(sub ?? { city: slug }), {
    parse_mode: 'MarkdownV2',
    reply_markup: cityKeyboard(slug, 'sub'),
  });
});

bot.callbackQuery(/^city:(.+)$/, async (ctx) => {
  const slug = ctx.match[1];
  await ctx.answerCallbackQuery();
  try {
    await ctx.editMessageText(namozMessage(slug), {
      parse_mode: 'MarkdownV2',
      reply_markup: cityKeyboard(slug, 'city'),
    });
  } catch {}
});

bot.callbackQuery(/^sub:(.+)$/, async (ctx) => {
  const choice = ctx.match[1];
  if (choice === 'cancel') {
    await unsubscribe(ctx.from.id);
    await ctx.answerCallbackQuery({ text: 'Obuna bekor qilindi' });
    try {
      await ctx.editMessageText('🔕 *Obuna bekor qilindi*\n\nQayta obuna bo\'lish uchun /obuna buyrug\'ini yuboring\\.', { parse_mode: 'MarkdownV2' });
    } catch {}
    return;
  }
  await subscribe(ctx.from.id, choice);
  const city = cityBySlug(choice).name;
  await ctx.answerCallbackQuery({ text: `${city} tanlandi` });
  try {
    await ctx.editMessageText(subscriptionStatusText({ city: choice }), {
      parse_mode: 'MarkdownV2',
      reply_markup: cityKeyboard(choice, 'sub'),
    });
  } catch {}
});

async function registerCommands() {
  await bot.api.setMyCommands([
    { command: 'start',  description: '🕌 Boshlash va ilovani ochish' },
    { command: 'namoz',  description: '📿 Bugungi namoz vaqtlari' },
    { command: 'qibla',  description: '🧭 Qibla yo\'nalishi' },
    { command: 'qazo',   description: '📊 Qazo hisobi' },
    { command: 'masjid', description: '🕌 Yaqin masjidlar' },
    { command: 'obuna',  description: '🔔 Avto namoz vaqtlari obunasi' },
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

async function sendDigest(sub) {
  await bot.api.sendMessage(sub.id, namozMessage(sub.city), { parse_mode: 'MarkdownV2' });
}

bot.catch((err) => console.error('Bot error', err));

console.log('Bot starting (long polling)...');
registerCommands().catch((e) => console.warn('registerCommands:', e.message));
startScheduler({ sendDigest });
bot.start();
