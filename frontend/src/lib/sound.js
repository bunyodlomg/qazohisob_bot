/* Lightweight sound effects via Web Audio API.
 * No audio assets — short synthesized tones. Respects user-gesture init. */

let ctx = null;
let muted = false;

try {
  const stored = localStorage.getItem('qh:sound');
  if (stored === 'off') muted = true;
} catch {}

function getCtx() {
  if (muted) return null;
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

function blip({ freq = 600, dur = 80, type = 'sine', gain = 0.06, slideTo = null, delay = 0 }) {
  const c = getCtx();
  if (!c) return;
  const t0 = c.currentTime + delay;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur / 1000);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur / 1000);
  osc.connect(g); g.connect(c.destination);
  osc.start(t0);
  osc.stop(t0 + dur / 1000 + 0.02);
}

export const sfx = {
  click()   { blip({ freq: 800, dur: 40, gain: 0.04 }); },
  tap()     { blip({ freq: 520, dur: 60, gain: 0.05 }); },
  toggleOn(){ blip({ freq: 700, slideTo: 1100, dur: 110, gain: 0.06 }); },
  toggleOff(){ blip({ freq: 700, slideTo: 400, dur: 110, gain: 0.06 }); },
  success() {
    blip({ freq: 660, slideTo: 880, dur: 120, gain: 0.08 });
    blip({ freq: 990, dur: 180, gain: 0.06, delay: 0.12 });
  },
  warn()    { blip({ freq: 380, dur: 160, gain: 0.07, type: 'triangle' }); },
  error()   {
    blip({ freq: 280, dur: 120, gain: 0.07, type: 'sawtooth' });
    blip({ freq: 220, dur: 200, gain: 0.06, type: 'sawtooth', delay: 0.1 });
  },
  align()   {
    blip({ freq: 880, dur: 100, gain: 0.07 });
    blip({ freq: 1320, dur: 140, gain: 0.05, delay: 0.09 });
  },
};

export function setMuted(value) {
  muted = !!value;
  try { localStorage.setItem('qh:sound', muted ? 'off' : 'on'); } catch {}
}
export function isMuted() { return muted; }
