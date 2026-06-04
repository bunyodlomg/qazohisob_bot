// Compass singleton — survives tab navigation in the Mini App so the
// device-orientation permission is only requested once per session.

let status = 'idle';          // 'idle' | 'ready' | 'denied'
let heading = null;
let attached = false;
const subs = new Set();

function broadcast() { for (const fn of subs) fn(heading); }

function onOrient(event) {
  const h = event.webkitCompassHeading != null
    ? event.webkitCompassHeading
    : event.alpha != null && event.absolute
      ? (360 - event.alpha) % 360
      : null;
  if (h != null) {
    heading = h;
    broadcast();
  }
}

function attach() {
  if (attached) return;
  attached = true;
  window.addEventListener('deviceorientationabsolute', onOrient, true);
  window.addEventListener('deviceorientation', onOrient, true);
}

function needsExplicitPermission() {
  const DOE = window.DeviceOrientationEvent;
  return DOE && typeof DOE.requestPermission === 'function';
}

export async function requestCompass() {
  if (status === 'ready') return 'ready';
  if (!needsExplicitPermission()) {
    attach();
    status = 'ready';
    return 'ready';
  }
  try {
    const state = await window.DeviceOrientationEvent.requestPermission();
    if (state === 'granted') {
      attach();
      status = 'ready';
      try { sessionStorage.setItem('qh:compass', '1'); } catch {}
      return 'ready';
    }
    status = 'denied';
    return 'denied';
  } catch (e) {
    status = 'denied';
    return 'denied';
  }
}

export function getCompassStatus() { return status; }

export function subscribeCompass(fn) {
  subs.add(fn);
  if (heading != null) fn(heading);
  return () => subs.delete(fn);
}

// Eager attach for browsers that don't need permission, and resume from a
// session where we already received the user's grant.
if (typeof window !== 'undefined') {
  if (!needsExplicitPermission()) {
    attach();
    status = 'ready';
  } else {
    try {
      if (sessionStorage.getItem('qh:compass') === '1') {
        attach();
        status = 'ready';
      }
    } catch {}
  }
}
