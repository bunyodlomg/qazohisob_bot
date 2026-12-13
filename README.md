# 🕌 Qazo Hisob — @qazohisob_bot

Telegram Mini App va bot — namoz vaqtlari, qibla, qazo hisobi va yaqin masjidlar.

## ✨ Imkoniyatlar

- 📿 **Namoz vaqtlari** — adhan-js orqali lokal hisoblanadi (MuslimWorldLeague + Hanafi), `Asia/Tashkent`. 90+ viloyat (islom.uz API'sidan).
- 🧭 **Qibla** — geolokatsiya + telefon kompasi, har gradusda yengil vibratsiya, topilganda yashil + qattiq vibratsiya + chime ovozi.
- 📊 **Qazo hisobi** — tug'ilgan sana + balog' yoshi + namoz boshlangan sanadan avtomatik qarz hisobi. Kunlik `+ / −` tugmalar, kalendar bo'yicha hodisalar, **tasdiqlash bilan tozalash**.
- 📅 **Bugungi namozlar** — har bir vaqt uchun `o'qildim ✓ / qoldirdim ✗` togglelari, qoldirilganlari qazoga avtomatik qo'shiladi.
- 🕌 **Yaqin masjidlar** — OpenStreetMap Overpass orqali atrofdagi masjidlar, masofa, "Yo'l ko'rsat" Google Maps tugmasi.
- 🔔 **Avto namoz vaqtlari** — bot har kuni 00:05 Toshkent vaqtida obunachilarga namoz vaqtlarini ovozsiz yuboradi (server o'chib qolsa, ertalab 10:00 gacha yetkazadi; botni bloklaganlar avtomatik obunadan chiqariladi).
- 🤖 **Bot menyusi** — bitta xabar ichida tahrirlanadigan ekranlar: keyingi namozgacha qolgan vaqt, bugungi jadval, sahifali shahar tanlash (islom.uz ro'yxati, 16 ta zaxira markaz).
- 🎨 **"Zumrad va oltin" dizayn** — islomiy naqshli yashil-oltin uslub, Telegram temasiga qarab yorug' / qorong'i rejim, hijriy sana, jonli countdown, haptika va ovoz signali.

## 🏗 Tuzilish

```
.
├── bot/         # grammY Telegram bot (long polling)
│   ├── src/index.js          # buyruqlar + inline ekranlar
│   ├── src/prayer.js         # adhan hisoblash + formatlash
│   ├── src/regions.js        # viloyatlar (backend API + zaxira ro'yxat)
│   ├── src/subscribers.js    # foydalanuvchi sozlamalari (JSON, debounced)
│   └── src/scheduler.js      # kunlik digest (catch-up, 429 retry)
│
├── backend/     # Express API + statik frontend
│   ├── src/index.js
│   ├── src/services/
│   │   ├── islomApi.js       # new.islom.uz/api/v1/regions proxy + cache
│   │   └── overpass.js       # OSM Overpass (masjidlar) + cache + fallback
│   ├── src/store/qazaStore.js # JSON file store (data/qaza.json)
│   └── src/routes/{prayer,qaza,qibla,mosques}.js
│
└── frontend/    # React + Vite Mini App
    ├── src/lib/
    │   ├── telegram.js       # init, haptic delegation, theme
    │   ├── sound.js          # Web Audio API
    │   ├── compass.js        # singleton qibla manager
    │   ├── prayer.js         # adhan-js wrapper
    │   └── api.js
    ├── src/components/Icons.jsx
    └── src/pages/{Prayer,Qibla,Qaza,Mosques}Page.jsx
```

## 🚀 Lokal ishga tushirish

```bash
# 1. Bog'lamlarni o'rnatish
npm install

# 2. .env fayllar
cp backend/.env.example backend/.env   # BOT_TOKEN, PORT, CORS_ORIGIN
cp bot/.env.example bot/.env           # BOT_TOKEN, WEBAPP_URL, API_BASE
cp frontend/.env.example frontend/.env # VITE_API_BASE

# 3. Frontendni build qilish (backend buni statik xizmat qiladi)
npm run build:frontend

# 4. Backend + bot ni ishga tushirish
npm run dev:backend    # http://localhost:3000
npm run dev:bot        # long polling

# Yoki uchchalasi parallel (frontend dev server bilan)
npm run dev
```

## 🌐 Public URL (Mini App uchun HTTPS shart)

Telegram Mini App `https://` talab qiladi. Dev paytida:

```bash
# ngrok
ngrok http 3000
# yoki cloudflared
cloudflared tunnel --url http://localhost:3000
```

So'ng `bot/.env`'da `WEBAPP_URL=<public-url>` qo'ying va botni qayta yoqing.

## 🚢 Production: VPS + Netlify

**1. VPS (backend + bot).** Serverga SSH orqali kiring va:

```bash
curl -fsSL https://raw.githubusercontent.com/bunyodlomg/qazohisob_bot/main/deploy/vps-install.sh -o /tmp/qazo-install.sh
sudo bash /tmp/qazo-install.sh --check   # faqat tekshiradi, hech narsani o'zgartirmaydi
sudo bash /tmp/qazo-install.sh           # o'rnatadi (BOT_TOKEN'ni serverning o'zida so'raydi)
```

Skript boshqa loyihalarga tegmaydi: `/opt/qazohisob` papkasi, `qazohisob` foydalanuvchisi, o'z Node.js'i, `qazohisob-backend` va `qazohisob-bot` systemd xizmatlari, 127.0.0.1 dagi bo'sh port va nginx'da bitta yangi sayt (`qazo-api.45-138-158-60.sslip.io`, Let's Encrypt). 80/443 ni nginx'dan boshqa dastur egallagan bo'lsa, hech narsa o'zgartirmasdan to'xtaydi. `--status`, `--uninstall` ham bor; yangilash uchun skriptni qayta ishga tushiring.

**2. Netlify (Mini App).** Netlify'da *Add new site → Import from Git* → shu repo. Sozlamalar `netlify.toml` da: build `npm run build:frontend`, publish `frontend/dist`, `/api/*` VPS'ga proksi qilinadi.

**3. Ulash.** Netlify manzilini (masalan `https://qazohisob.netlify.app`) skriptni qayta ishga tushirib kiriting — bot menyu tugmasi shu manzilni ochadi.

## 🤖 Bot buyruqlari

`/start` menyu · `/namoz` bugungi vaqtlar · `/shahar` shaharni tanlash · `/obuna` kunlik xabar · `/qazo` `/qibla` `/masjid` Mini App bo'limlari · `/help`

## ⚙️ Qo'shimcha sozlamalar (ixtiyoriy)

| O'zgaruvchi | Qayerda | Standart | Tavsif |
|---|---|---|---|
| `INITDATA_MAX_AGE_SECONDS` | backend | `86400` | initData eskirish muddati (`0` — tekshirmaslik) |
| `QAZA_DATA_FILE` | backend | `data/qaza.json` | Qazo ma'lumotlari fayli |
| `QAZA_FLUSH_DELAY_MS` | backend | `400` | Diskka yozishni birlashtirish kechikishi |
| `QAZA_MAX_EVENTS` | backend | `5000` | Har foydalanuvchi uchun hodisalar chegarasi |
| `API_BASE` | bot | `http://127.0.0.1:3000` | Viloyatlar ro'yxati uchun backend manzili |
| `BOT_DATA_FILE` | bot | `data/subscribers.json` | Bot foydalanuvchilari fayli |
| `DIGEST_HOUR` / `DIGEST_MINUTE` | bot | `0` / `5` | Kunlik xabar vaqti (Toshkent) |
| `DIGEST_CATCHUP_UNTIL_HOUR` | bot | `10` | O'tkazib yuborilgan xabarni shu soatgacha yuborish |
| `HOST` | backend | barcha interfeyslar | `127.0.0.1` — API'ni faqat proksi orqali ochish |

## 🤖 BotFather sozlamasi

1. `/newbot` → bot yarating, tokenni `backend/.env` + `bot/.env`'ga qo'ying
2. `/setdomain` → frontend deploy qilingan domen
3. Menu Button va buyruqlar ro'yxati bot ishga tushganda avtomatik o'rnatiladi (`WEBAPP_URL` bo'lsa)

## 📡 API endpointlari

| Yo'l | Tavsif |
|---|---|
| `GET /api/prayer/regions` | islom.uz viloyatlar ro'yxati (kesh) |
| `GET /api/qibla?lat=&lon=` | Qibla azimuti (true north) |
| `GET /api/mosques?lat=&lon=&radius=` | OSM masjidlar, masofa bo'yicha tartiblangan |
| `GET /api/qaza/me` | Foydalanuvchi qaza holati |
| `PUT /api/qaza/me/setup` | birthDate, balighAge, prayingStartDate |
| `POST /api/qaza/me/event` | `{prayer, type, count}` |
| `PUT /api/qaza/me/daily` | `{prayer, status}` |
| `GET /api/qaza/me/calendar?month=YYYY-MM` | oy hodisalari |
| `POST /api/qaza/me/reset` | Hisobni tozalash (setup saqlanadi) |

Telegram `initData` HMAC tekshiruvi `X-Telegram-Init-Data` header orqali (`timingSafeEqual` + `auth_date` muddati).

## 🛠 Texnologiyalar

- **Bot**: [grammY](https://grammy.dev/)
- **Backend**: Express 4, native Node `fs`-based JSON store
- **Frontend**: React 18, Vite 5, [adhan-js](https://github.com/batoulapps/adhan-js)
- **Ma'lumotlar**: [islom.uz](https://islom.uz/) (viloyatlar), [OpenStreetMap Overpass](https://overpass-api.de/) (masjidlar)

## 📜 Litsenziya

MIT
