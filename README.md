# 🕌 Qazo Hisob — @qazohisob_bot

Telegram Mini App va bot — namoz vaqtlari, qibla, qazo hisobi va yaqin masjidlar.

## ✨ Imkoniyatlar

- 📿 **Namoz vaqtlari** — adhan-js orqali lokal hisoblanadi (MuslimWorldLeague + Hanafi), `Asia/Tashkent`. 90+ viloyat (islom.uz API'sidan).
- 🧭 **Qibla** — geolokatsiya + telefon kompasi, har gradusda yengil vibratsiya, topilganda yashil + qattiq vibratsiya + chime ovozi.
- 📊 **Qazo hisobi** — tug'ilgan sana + balog' yoshi + namoz boshlangan sanadan avtomatik qarz hisobi. Kunlik `+ / −` tugmalar, kalendar bo'yicha hodisalar, **tasdiqlash bilan tozalash**.
- 📅 **Bugungi namozlar** — har bir vaqt uchun `o'qildim ✓ / qoldirdim ✗` togglelari, qoldirilganlari qazoga avtomatik qo'shiladi.
- 🕌 **Yaqin masjidlar** — OpenStreetMap Overpass orqali atrofdagi masjidlar, masofa, "Yo'l ko'rsat" Google Maps tugmasi.
- 🔔 **Avto namoz vaqtlari** — bot har kuni 00:05 Toshkent vaqtida obunachilarga namoz vaqtlarini yuboradi.
- 🎨 **Modern UI** — light tema, indigo→violet aksent, glassmorphism, ovoz signali (Web Audio), Telegram Mini App fullscreen + haptika.

## 🏗 Tuzilish

```
.
├── bot/         # grammY Telegram bot (long polling)
│   ├── src/index.js          # buyruqlar + inline keyboards
│   ├── src/subscribers.js    # JSON store
│   └── src/scheduler.js      # kunlik digest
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
    └── src/pages/{Prayer,Qibla,Qaza,Mosques}Page.jsx
```

## 🚀 Lokal ishga tushirish

```bash
# 1. Bog'lamlarni o'rnatish
npm install

# 2. .env fayllar
cp backend/.env.example backend/.env   # BOT_TOKEN, PORT, NAMOZ_API_BASE
cp bot/.env.example bot/.env           # BOT_TOKEN, WEBAPP_URL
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

## 🤖 BotFather sozlamasi

1. `/newbot` → bot yarating, tokenni `backend/.env` + `bot/.env`'ga qo'ying
2. `/setdomain` → frontend deploy qilingan domen
3. Menu Button avtomatik ro'yxatga olinadi (kod ichida `setChatMenuButton`)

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

Telegram `initData` HMAC tekshiruvi `X-Telegram-Init-Data` header orqali.

## 🛠 Texnologiyalar

- **Bot**: [grammY](https://grammy.dev/)
- **Backend**: Express 4, native Node `fs`-based JSON store
- **Frontend**: React 18, Vite 5, [adhan-js](https://github.com/batoulapps/adhan-js)
- **Ma'lumotlar**: [islom.uz](https://islom.uz/) (viloyatlar), [OpenStreetMap Overpass](https://overpass-api.de/) (masjidlar)

## 📜 Litsenziya

MIT
