#!/usr/bin/env bash
# ════════════════════════════════════════════════════════════════════
#  Qazo Hisob — VPS o'rnatish skripti (backend API + Telegram bot)
#
#  Boshqa loyihalarga tegmaslik uchun:
#    • alohida papka:          /opt/qazohisob  (app, node, data, env)
#    • alohida foydalanuvchi:  qazohisob (login qila olmaydi)
#    • o'z Node.js'i:          /opt/qazohisob/node  (tizim Node'iga tegmaydi)
#    • systemd xizmatlari:     qazohisob-backend, qazohisob-bot  (pm2 ro'yxatiga tegmaydi)
#    • API faqat 127.0.0.1 da, bo'sh portda (avval tekshiriladi)
#    • nginx: faqat bitta yangi sayt fayli qo'shiladi, `nginx -t` o'tmasa o'chiriladi
#
#  Foydalanish (root yoki sudo bilan):
#    bash vps-install.sh --check       # faqat o'qiydi: hech narsani o'zgartirmaydi
#    bash vps-install.sh               # o'rnatish yoki yangilash (data va .env saqlanadi)
#    bash vps-install.sh --status      # xizmatlar holati va oxirgi loglar
#    bash vps-install.sh --uninstall   # xizmatlar va nginx saytini olib tashlaydi (data qoladi)
#
#  Ixtiyoriy o'zgaruvchilar:
#    QAZO_BRANCH=main                          # qaysi branch o'rnatiladi
#    QAZO_API_HOST=qazo-api.45-138-158-60.sslip.io
#    QAZO_PORT=3107                            # band bo'lsa 3100–3199 dan bo'shi tanlanadi
#    QAZO_SKIP_NGINX=1                         # nginx/HTTPS qismini o'tkazib yuborish
# ════════════════════════════════════════════════════════════════════
set -Eeuo pipefail

REPO="bunyodlomg/qazohisob_bot"
BRANCH="${QAZO_BRANCH:-main}"
APP_USER="qazohisob"
BASE="/opt/qazohisob"
APP_DIR="$BASE/app"
NODE_DIR="$BASE/node"
DATA_DIR="$BASE/data"
ENV_DIR="$BASE/env"
PORT_STATE="$BASE/.port"
NODE_MAJOR="20"
API_HOST="${QAZO_API_HOST:-qazo-api.45-138-158-60.sslip.io}"
WANT_PORT="${QAZO_PORT:-3107}"
SITE_NAME="qazohisob-api"
UNITS=(qazohisob-backend qazohisob-bot)

c_g=$'\e[32m'; c_y=$'\e[33m'; c_r=$'\e[31m'; c_b=$'\e[1m'; c_0=$'\e[0m'
say()  { printf '%s\n' "${c_b}==>${c_0} $*"; }
ok()   { printf '%s\n' "  ${c_g}✓${c_0} $*"; }
warn() { printf '%s\n' "  ${c_y}!${c_0} $*"; }
die()  { printf '%s\n' "${c_r}✗ $*${c_0}" >&2; exit 1; }
trap 'die "Xato: ${BASH_COMMAND} (qator $LINENO). Sababini tuzatib, skriptni qayta ishga tushirish mumkin (data va .env saqlanadi)."' ERR

MODE="install"
case "${1:-}" in
  --check) MODE="check" ;;
  --status) MODE="status" ;;
  --uninstall) MODE="uninstall" ;;
  ""|--install) MODE="install" ;;
  -h|--help) sed -n '2,26p' "$0"; exit 0 ;;
  *) die "Noma'lum parametr: $1 (--check | --status | --uninstall)" ;;
esac

[[ $EUID -eq 0 ]] || die "Root kerak: sudo bash $0 ${1:-}"
command -v systemctl >/dev/null || die "systemd topilmadi — bu skript systemd'li Linux uchun."

port_busy() { ss -Hltn "( sport = :$1 )" 2>/dev/null | grep -q .; }
listener_of() { ss -Hltnp "( sport = :$1 )" 2>/dev/null | grep -o 'users:(("[^"]*"' | head -1 | sed 's/users:(("//;s/"//'; }
nginx_site_path() {
  if [[ -d /etc/nginx/sites-available && -d /etc/nginx/sites-enabled ]] && grep -rqs 'sites-enabled' /etc/nginx/nginx.conf; then
    echo "/etc/nginx/sites-available/$SITE_NAME"
  else
    echo "/etc/nginx/conf.d/$SITE_NAME.conf"
  fi
}

# ─────────────────────────── 1. Tekshiruv (faqat o'qish) ───────────────────────────
inspect() {
  say "Server holati (faqat o'qilmoqda)"
  . /etc/os-release 2>/dev/null && ok "OS: ${PRETTY_NAME:-unknown}, arxitektura: $(uname -m)"
  ok "Bo'sh disk ($BASE uchun): $(df -h /opt | awk 'NR==2{print $4}'), RAM: $(free -h | awk '/Mem:/{print $7}') bo'sh"

  if command -v node >/dev/null; then ok "Tizim Node.js: $(node -v) — unga tegilmaydi"; else ok "Tizimda Node.js yo'q — o'z Node'imiz ishlatiladi"; fi
  if command -v pm2 >/dev/null; then ok "pm2 bor — uning ro'yxatiga tegilmaydi (systemd ishlatiladi)"; fi
  if command -v docker >/dev/null; then
    ok "docker bor, ishlayotgan konteynerlar: $(docker ps -q 2>/dev/null | wc -l)"
  fi

  echo; say "Tinglayotgan portlar"
  ss -Hltnp 2>/dev/null | awk '{print $4, $6}' | sed 's/users:((//;s/,pid=.*//' | sort -u | sed 's/^/    /'

  echo; say "80/443 portlari"
  for p in 80 443; do
    if port_busy "$p"; then ok "$p: $(listener_of "$p")"; else ok "$p: bo'sh"; fi
  done
  if command -v nginx >/dev/null; then
    ok "nginx o'rnatilgan, yangi sayt fayli: $(nginx_site_path)"
    if nginx -T 2>/dev/null | grep -qE "server_name[^;]*\b${API_HOST//./\\.}\b" && [[ ! -f "$(nginx_site_path)" ]]; then
      warn "$API_HOST boshqa nginx konfigida allaqachon bor — to'qnashuv!"
    fi
  else
    warn "nginx o'rnatilmagan"
  fi
  command -v certbot >/dev/null && ok "certbot bor" || warn "certbot o'rnatilmagan"

  echo; say "Qazo hisob holati"
  if [[ -d $BASE ]]; then ok "$BASE bor (yangilash rejimi, data va .env saqlanadi)"; else ok "$BASE yo'q (yangi o'rnatish)"; fi
  for u in "${UNITS[@]}"; do
    if systemctl list-unit-files "$u.service" >/dev/null 2>&1 && systemctl cat "$u" >/dev/null 2>&1; then
      ok "$u: $(systemctl is-active "$u" 2>/dev/null || true)"
    fi
  done
  ok "Tanlanadigan port: $(pick_port)"
  ok "API manzili: https://$API_HOST  (branch: $BRANCH)"
}

pick_port() {
  if [[ -f $PORT_STATE ]]; then cat "$PORT_STATE"; return; fi
  local p="$WANT_PORT"
  if ! port_busy "$p"; then echo "$p"; return; fi
  for p in $(seq 3100 3199); do port_busy "$p" || { echo "$p"; return; }; done
  die "3100–3199 oralig'ida bo'sh port topilmadi. QAZO_PORT=... bilan bering."
}

# Returns: nginx | none | other:<name>
web_front() {
  local who80 who443
  who80=$(port_busy 80 && listener_of 80 || echo "")
  who443=$(port_busy 443 && listener_of 443 || echo "")
  if [[ -z $who80 && -z $who443 ]]; then echo none; return; fi
  for w in "$who80" "$who443"; do
    [[ -z $w || $w == nginx* ]] || { echo "other:$w"; return; }
  done
  echo nginx
}

# ─────────────────────────── 2. Status / uninstall ───────────────────────────
if [[ $MODE == status ]]; then
  for u in "${UNITS[@]}"; do systemctl --no-pager status "$u" | head -5 || true; echo; done
  journalctl -u qazohisob-backend -u qazohisob-bot -n 30 --no-pager || true
  port=$(cat "$PORT_STATE" 2>/dev/null || echo "")
  [[ -n $port ]] && curl -fsS "http://127.0.0.1:$port/health" && echo
  exit 0
fi

if [[ $MODE == uninstall ]]; then
  say "Qazo hisob xizmatlarini olib tashlash (data $DATA_DIR saqlanadi)"
  for u in "${UNITS[@]}"; do
    systemctl disable --now "$u" 2>/dev/null || true
    rm -f "/etc/systemd/system/$u.service"
  done
  systemctl daemon-reload
  site=$(nginx_site_path)
  if [[ -f $site ]]; then
    rm -f "$site" "/etc/nginx/sites-enabled/$SITE_NAME"
    nginx -t && systemctl reload nginx
    ok "nginx sayti olib tashlandi"
  fi
  ok "Tayyor. To'liq o'chirish uchun: rm -rf $BASE && userdel $APP_USER"
  exit 0
fi

inspect
FRONT=$(web_front)
if [[ ${QAZO_SKIP_NGINX:-0} != 1 && $FRONT == other:* ]]; then
  warn "80/443 portlarini nginx emas, '${FRONT#other:}' egallagan."
  warn "Unga tegmaslik uchun nginx qismi bajarilmaydi. QAZO_SKIP_NGINX=1 bilan ishga tushiring"
  warn "va $API_HOST -> 127.0.0.1:$(pick_port) proksini o'sha dasturda o'zingiz qo'shing."
  [[ $MODE == check ]] && exit 0
  die "To'xtatildi: hech narsa o'zgartirilmadi."
fi
if [[ $MODE == check ]]; then
  echo; ok "Tekshiruv tugadi. Hech narsa o'zgartirilmadi. O'rnatish uchun: sudo bash $0"
  exit 0
fi

echo
read -r -p "Davom etamizmi? Yuqoridagi holatga ko'ra o'rnatiladi [y/N]: " ans
[[ $ans =~ ^[Yy]$ ]] || die "Bekor qilindi: hech narsa o'zgartirilmadi."

PORT=$(pick_port)
[[ $PORT =~ ^[0-9]+$ ]] || die "Bo'sh port topilmadi: $PORT"

# ─────────────────────────── 3. Foydalanuvchi va papkalar ───────────────────────────
say "Foydalanuvchi va papkalar"
if ! id "$APP_USER" >/dev/null 2>&1; then
  useradd --system --home-dir "$BASE" --no-create-home --shell /usr/sbin/nologin "$APP_USER"
  ok "$APP_USER foydalanuvchisi yaratildi"
else ok "$APP_USER bor"; fi
install -d -m 755 -o root -g root "$BASE"
install -d -m 750 -o "$APP_USER" -g "$APP_USER" "$DATA_DIR"
install -d -m 750 -o root -g "$APP_USER" "$ENV_DIR"
echo "$PORT" > "$PORT_STATE"

# ─────────────────────────── 4. Node.js (faqat shu loyiha uchun) ───────────────────────────
say "Node.js $NODE_MAJOR (faqat $NODE_DIR ichida)"
case "$(uname -m)" in
  x86_64) ARCH=x64 ;; aarch64|arm64) ARCH=arm64 ;; *) die "Arxitektura qo'llanmaydi: $(uname -m)" ;;
esac
if [[ ! -x $NODE_DIR/bin/node ]] || [[ $("$NODE_DIR/bin/node" -v) != v$NODE_MAJOR.* ]]; then
  tmp=$(mktemp -d)
  base_url="https://nodejs.org/dist/latest-v$NODE_MAJOR.x"
  curl -fsSL "$base_url/SHASUMS256.txt" -o "$tmp/SHASUMS256.txt"
  file=$(grep -oE "node-v[0-9.]+-linux-$ARCH\.tar\.xz" "$tmp/SHASUMS256.txt" | head -1)
  [[ -n $file ]] || die "Node tarball topilmadi"
  curl -fsSL "$base_url/$file" -o "$tmp/$file"
  (cd "$tmp" && grep " $file\$" SHASUMS256.txt | sha256sum -c - >/dev/null) || die "Node checksum mos kelmadi"
  rm -rf "$NODE_DIR.new" && mkdir -p "$NODE_DIR.new"
  tar -xJf "$tmp/$file" -C "$NODE_DIR.new" --strip-components=1
  rm -rf "$NODE_DIR" && mv "$NODE_DIR.new" "$NODE_DIR"
  rm -rf "$tmp"
fi
ok "Node $("$NODE_DIR/bin/node" -v)"
export PATH="$NODE_DIR/bin:$PATH"

# ─────────────────────────── 5. Kod ───────────────────────────
say "Kodni yuklash: $REPO ($BRANCH)"
tmp=$(mktemp -d)
curl -fsSL "https://codeload.github.com/$REPO/tar.gz/refs/heads/$BRANCH" -o "$tmp/src.tgz" \
  || die "Branch yuklanmadi: $BRANCH"
mkdir -p "$tmp/src" && tar -xzf "$tmp/src.tgz" -C "$tmp/src" --strip-components=1
[[ -f $tmp/src/backend/src/index.js && -f $tmp/src/bot/src/index.js ]] || die "Arxivda backend/bot topilmadi"
(cd "$tmp/src" && npm ci --omit=dev --no-audit --no-fund -w backend -w bot >/dev/null)
chown -R root:"$APP_USER" "$tmp/src" && chmod -R g+rX,o-rwx "$tmp/src"
rm -rf "$APP_DIR.old"
[[ -d $APP_DIR ]] && mv "$APP_DIR" "$APP_DIR.old"
mv "$tmp/src" "$APP_DIR"
rm -rf "$tmp"
ok "Kod: $APP_DIR (oldingi versiya: $APP_DIR.old)"

# ─────────────────────────── 6. .env fayllar ───────────────────────────
say "Sozlamalar ($ENV_DIR)"
getv() { [[ -f $1 ]] && grep -E "^$2=" "$1" | tail -1 | cut -d= -f2- || true; }
BOT_TOKEN_CUR=$(getv "$ENV_DIR/backend.env" BOT_TOKEN)
WEBAPP_CUR=$(getv "$ENV_DIR/bot.env" WEBAPP_URL)
if [[ -z $BOT_TOKEN_CUR ]]; then
  read -r -s -p "BotFather bergan BOT_TOKEN (ekranda ko'rinmaydi): " BOT_TOKEN_IN; echo
  [[ $BOT_TOKEN_IN =~ ^[0-9]+:[A-Za-z0-9_-]{30,}$ ]] || die "BOT_TOKEN formati noto'g'ri"
  BOT_TOKEN_CUR=$BOT_TOKEN_IN
else ok "BOT_TOKEN saqlangan (o'zgarmaydi)"; fi
read -r -p "Mini App manzili (Netlify, masalan https://qazohisob.netlify.app) [${WEBAPP_CUR:-hozircha yo‘q}]: " WEBAPP_IN
WEBAPP_URL=${WEBAPP_IN:-$WEBAPP_CUR}
[[ -z $WEBAPP_URL || $WEBAPP_URL =~ ^https://[^[:space:]]+$ ]] || die "Mini App manzili https:// bilan boshlanishi kerak"

umask 027
cat > "$ENV_DIR/backend.env" <<EOF
NODE_ENV=production
HOST=127.0.0.1
PORT=$PORT
BOT_TOKEN=$BOT_TOKEN_CUR
QAZA_DATA_FILE=$DATA_DIR/qaza.json
INITDATA_MAX_AGE_SECONDS=86400
${WEBAPP_URL:+CORS_ORIGIN=${WEBAPP_URL%/}}
EOF
cat > "$ENV_DIR/bot.env" <<EOF
NODE_ENV=production
BOT_TOKEN=$BOT_TOKEN_CUR
API_BASE=http://127.0.0.1:$PORT
BOT_DATA_FILE=$DATA_DIR/subscribers.json
${WEBAPP_URL:+WEBAPP_URL=$WEBAPP_URL}
EOF
chown root:"$APP_USER" "$ENV_DIR"/*.env && chmod 640 "$ENV_DIR"/*.env
umask 022
ok "backend.env va bot.env yozildi (faqat root va $APP_USER o'qiy oladi)"

# ─────────────────────────── 7. systemd ───────────────────────────
say "systemd xizmatlari"
write_unit() {
  local name=$1 dir=$2 envf=$3 after=$4
  cat > "/etc/systemd/system/$name.service" <<EOF
[Unit]
Description=Qazo Hisob — $name
After=network-online.target $after
Wants=network-online.target

[Service]
Type=simple
User=$APP_USER
Group=$APP_USER
WorkingDirectory=$APP_DIR/$dir
EnvironmentFile=$ENV_DIR/$envf
ExecStart=$NODE_DIR/bin/node src/index.js
Restart=always
RestartSec=3
TimeoutStopSec=15
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ProtectHome=true
ReadWritePaths=$DATA_DIR
MemoryMax=512M

[Install]
WantedBy=multi-user.target
EOF
}
write_unit qazohisob-backend backend backend.env ""
write_unit qazohisob-bot bot bot.env "qazohisob-backend.service"
systemctl daemon-reload
systemctl enable qazohisob-backend qazohisob-bot >/dev/null 2>&1
systemctl restart qazohisob-backend
for _ in $(seq 1 20); do curl -fsS "http://127.0.0.1:$PORT/health" >/dev/null 2>&1 && break; sleep 0.5; done
curl -fsS "http://127.0.0.1:$PORT/health" >/dev/null || {
  journalctl -u qazohisob-backend -n 30 --no-pager
  die "Backend ishga tushmadi (loglar yuqorida)"
}
ok "qazohisob-backend ishlayapti: 127.0.0.1:$PORT"
systemctl restart qazohisob-bot
sleep 3
systemctl is-active --quiet qazohisob-bot || { journalctl -u qazohisob-bot -n 30 --no-pager; die "Bot ishga tushmadi (loglar yuqorida)"; }
ok "qazohisob-bot ishlayapti"
rm -rf "$APP_DIR.old"

# ─────────────────────────── 8. nginx + HTTPS ───────────────────────────
if [[ ${QAZO_SKIP_NGINX:-0} == 1 ]]; then
  warn "nginx qismi o'tkazib yuborildi. $API_HOST -> http://127.0.0.1:$PORT proksini o'zingiz qo'shing."
else
  say "nginx: https://$API_HOST"
  if ! command -v nginx >/dev/null; then
    [[ $FRONT == none ]] || die "nginx yo'q, lekin 80/443 band"
    read -r -p "nginx o'rnatilmagan, 80/443 bo'sh. nginx va certbot o'rnatilsinmi? [y/N]: " a
    [[ $a =~ ^[Yy]$ ]] || die "nginx o'rnatilmadi. API 127.0.0.1:$PORT da ishlayapti; proksini keyin qo'shing."
    apt-get update -qq && apt-get install -y -qq nginx
  fi
  site=$(nginx_site_path)
  if [[ ! -f $site ]] || ! grep -q "managed-by-qazohisob" "$site"; then
    [[ -f $site ]] && die "$site mavjud va bu skriptniki emas — tegilmadi."
    cat > "$site" <<EOF
# managed-by-qazohisob — Qazo Hisob API (boshqa saytlarga ta'sir qilmaydi)
server {
    listen 80;
    listen [::]:80;
    server_name $API_HOST;

    client_max_body_size 64k;

    location / {
        proxy_pass http://127.0.0.1:$PORT;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_read_timeout 30s;
    }
}
EOF
    [[ $site == /etc/nginx/sites-available/* ]] && ln -sf "$site" "/etc/nginx/sites-enabled/$SITE_NAME"
  else
    sed -i -E "s#proxy_pass http://127\.0\.0\.1:[0-9]+;#proxy_pass http://127.0.0.1:$PORT;#" "$site"
  fi
  if ! nginx -t 2>/tmp/qazo-nginx-test; then
    cat /tmp/qazo-nginx-test
    rm -f "$site" "/etc/nginx/sites-enabled/$SITE_NAME"
    die "nginx -t o'tmadi — yangi fayl olib tashlandi, boshqa saytlar o'zgarmadi."
  fi
  systemctl reload nginx
  ok "nginx sayti qo'shildi: $site"

  if ! grep -q "ssl_certificate" "$site"; then
    if ! command -v certbot >/dev/null; then
      read -r -p "HTTPS uchun certbot o'rnatilsinmi (apt: certbot python3-certbot-nginx)? [y/N]: " a
      [[ $a =~ ^[Yy]$ ]] && apt-get install -y -qq certbot python3-certbot-nginx
    fi
    if command -v certbot >/dev/null; then
      say "Let's Encrypt sertifikati ($API_HOST). certbot savollariga o'zingiz javob berasiz."
      certbot --nginx -d "$API_HOST" --redirect || warn "Sertifikat olinmadi. Keyin: certbot --nginx -d $API_HOST"
    else
      warn "certbot yo'q — API hozircha faqat http orqali. Netlify uchun HTTPS kerak."
    fi
  fi
  if curl -fsS --max-time 10 "https://$API_HOST/health" >/dev/null 2>&1; then
    ok "https://$API_HOST/health ishlayapti"
  else
    warn "https://$API_HOST/health hali javob bermadi (firewall'da 80/443 ochiqligini tekshiring)"
  fi
fi

echo
say "Tayyor"
cat <<EOF
  Backend:   127.0.0.1:$PORT  (systemd: qazohisob-backend)
  Bot:       systemd: qazohisob-bot
  API:       https://$API_HOST
  Ma'lumot:  $DATA_DIR
  Holat:     sudo bash $0 --status
  Yangilash: skriptni qayta ishga tushiring (data va .env saqlanadi)

  Eslatma: bot boshqa joyda (masalan kompyuteringizda) ham ishlayotgan bo'lsa,
  o'shasini o'chiring — bitta token bilan ikkita bot ishlay olmaydi.
EOF
[[ -z $WEBAPP_URL ]] && echo "  Netlify manzili tayyor bo'lgach, skriptni qayta ishga tushirib Mini App manzilini kiriting."
exit 0
