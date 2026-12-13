export function tg() { return window.Telegram?.WebApp; }

const THEME_COLORS = {
  light: { header: '#0b3d2e', bg: '#f5f1e6', bottom: '#fffdf7' },
  dark:  { header: '#06140f', bg: '#071510', bottom: '#0b1d16' },
};

function currentScheme() {
  const wa = tg();
  if (wa?.colorScheme === 'dark' || wa?.colorScheme === 'light') return wa.colorScheme;
  try {
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  } catch { return 'light'; }
}

/** Follows Telegram's light/dark mode (or the OS setting outside Telegram). */
function applyTheme() {
  const wa = tg();
  const scheme = currentScheme();
  document.documentElement.dataset.theme = scheme;
  const c = THEME_COLORS[scheme];
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', c.header);
  try {
    wa?.setHeaderColor?.(c.header);
    wa?.setBackgroundColor?.(c.bg);
    wa?.setBottomBarColor?.(c.bottom);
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
    const el = t.closest('button, .tab, select, [data-haptic]');
    if (!el || el.disabled || el.getAttribute('aria-disabled') === 'true') return;
    hapticImpact('light');
    sfxRef?.tap?.();
  };
  document.addEventListener('pointerdown', trigger, { passive: true, capture: true });
}

/** iOS ignores user-scalable=no in some webviews: block pinch and double-tap zoom. */
function disableZoom() {
  const stop = (e) => e.preventDefault();
  for (const type of ['gesturestart', 'gesturechange', 'dblclick']) {
    document.addEventListener(type, stop, { passive: false });
  }
  document.addEventListener('touchmove', (e) => {
    if (e.touches.length > 1 && e.cancelable) e.preventDefault();
  }, { passive: false });
}

export function initTelegram() {
  disableZoom();
  const wa = tg();
  applyTheme();
  if (wa) {
    wa.ready();
    wa.expand();
    try { wa.requestFullscreen?.(); } catch {}
    try { wa.disableVerticalSwipes?.(); } catch {}
    try { wa.lockOrientation?.(); } catch {}
    wa.onEvent?.('themeChanged', applyTheme);
  } else {
    try { window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener('change', applyTheme); } catch {}
  }
  installHapticDelegation();
}

export function initData() { return tg()?.initData ?? ''; }
export function tgUser() { return tg()?.initDataUnsafe?.user ?? null; }
