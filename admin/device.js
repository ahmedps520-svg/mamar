// Mamar admin — things that belong to this device: the chime, Web Push, the app badge.
import { pushClient } from '../platform/push.js';

export { isStandalone, isIOS } from '../platform/push.js';
export const { registerSW, pushState, subscribePush, refreshPushLang, unsubscribePush } = pushClient('admin');

/* ---------- chime (WebAudio, a soft two-note bell) ---------- */

const CHIME_KEY = 'mamar-admin-chime';
let ctx = null;

export function chimeOn() {
  try { return localStorage.getItem(CHIME_KEY) !== 'off'; } catch { return true; }
}
export function setChime(on) {
  try { localStorage.setItem(CHIME_KEY, on ? 'on' : 'off'); } catch { /* private mode */ }
}

/** Browsers only allow audio after a tap: create the context on the first one. */
export function primeAudio() {
  const unlock = () => {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = ctx || new AC();
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    } catch { /* no audio on this device */ }
  };
  for (const ev of ['pointerdown', 'keydown']) document.addEventListener(ev, unlock, { capture: true, passive: true });
}

/** Play the chime (silently does nothing before the first tap or when turned off). */
export function chime({ force = false } = {}) {
  if (!force && !chimeOn()) return;
  if (!ctx || ctx.state === 'closed') return;
  try {
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    const t0 = ctx.currentTime + 0.02;
    const out = ctx.createGain();
    out.gain.value = 0.22;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 5200;
    out.connect(lp).connect(ctx.destination);
    // E6 then B5: a small, warm "ding-dong" with a soft octave partial.
    [[1318.5, 0], [987.8, 0.16]].forEach(([f, dt]) => {
      for (const [mult, amp, len] of [[1, 1, 1.4], [2, 0.18, 0.6], [3.01, 0.06, 0.3]]) {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = 'sine';
        o.frequency.value = f * mult;
        g.gain.setValueAtTime(0.0001, t0 + dt);
        g.gain.exponentialRampToValueAtTime(amp, t0 + dt + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dt + len);
        o.connect(g).connect(out);
        o.start(t0 + dt);
        o.stop(t0 + dt + len + 0.05);
      }
    });
  } catch { /* audio unavailable */ }
}

/* ---------- app icon badge ---------- */

export function setAppBadge(n) {
  try {
    if (n > 0) navigator.setAppBadge?.(n)?.catch?.(() => {});
    else navigator.clearAppBadge?.()?.catch?.(() => {});
  } catch { /* unsupported */ }
}
