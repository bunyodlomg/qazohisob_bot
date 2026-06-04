export function tg() { return window.Telegram?.WebApp; }

function applyTheme() {
  const wa = tg();
  // App is light-mode by design. Telegram's reported colorScheme is ignored.
  document.documentElement.dataset.theme = 'light';
  try {
    wa?.setHeaderColor?.('#ffffff');
    wa?.setBackgroundColor?.('#f5f7fb');
    wa?.setBottomBarColor?.('#ffffff');
  } catch {}
}

const HAPTIC_DEBOUNCE = { light: 60, medium: 80, heavy: 100, soft: 60, rigid: 60 };
const lastByStyle = Object.fromEntries(Object.keys(HAPTIC_DEBOUNCE).map((k) => [k, 0]));

export function hapticImpact(style = 'light') {
  const now = Date.now();
  const dbnc = HAPTIC_DEBOUNCE[style] ?? 60;
  if (now - lastByStyle[style] < dbnc) return;
  lastByStyle[style] = now;
  try { tg()?.HapticFeedback?.impactOccurred(style); } catch {}
  try {
    if (!tg()) navigator.vibrate?.(style === 'heavy' ? 60 : style === 'medium' ? 30 : 10);
  } catch {}
}

let lastNotify = 0;
export function hapticNotify(type = 'success') {
  const now = Date.now();
  if (now - lastNotify < 150) return;
  lastNotify = now;
  try { tg()?.HapticFeedback?.notificationOccurred(type); } catch {}
  try {
    if (!tg()) navigator.vibrate?.([30, 50, 30]);
  } catch {}
}

let lastSelect = 0;
export function hapticSelection() {
  const now = Date.now();
  if (now - lastSelect < 50) return;
  lastSelect = now;
  try { tg()?.HapticFeedback?.selectionChanged(); } catch {}
  try { if (!tg()) navigator.vibrate?.(5); } catch {}
}

/* Global delegation — every button / tab / select tap feels alive. */
function installHapticDelegation() {
  if (typeof document === 'undefined') return;
  // Dynamic import so circular deps aren't an issue.
  let sfxRef = null;
  import('./sound.js').then((m) => { sfxRef = m.sfx; }).catch(() => {});

  const trigger = (e) => {
    const t = e.target;
    if (!t) return;
    const el = t.closest('button, .tab, .cal-cell, .chip-tag, .mosq-chip, .segmented__btn, .icon-btn, .day-btn, .big-chip, .qz-btn, .chip, select, [data-haptic]');
    if (!el || el.disabled || el.getAttribute('aria-disabled') === 'true') return;
    hapticImpact('light');
    sfxRef?.tap?.();
  };
  document.addEventListener('pointerdown', trigger, { passive: true, capture: true });
}

export function initTelegram() {
  const wa = tg();
  applyTheme();
  if (wa) {
    wa.ready();
    wa.expand();
    try { wa.requestFullscreen?.(); } catch {}
    try { wa.disableVerticalSwipes?.(); } catch {}
    try { wa.lockOrientation?.(); } catch {}
    wa.onEvent?.('themeChanged', applyTheme);
  }
  installHapticDelegation();
}

export function initData() { return tg()?.initData ?? ''; }
export function tgUser() { return tg()?.initDataUnsafe?.user ?? null; }
