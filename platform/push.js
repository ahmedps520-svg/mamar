// Mamar — Web Push for the installable apps (/admin/ and /manage/): one service worker, one subscription per app.
import { rpc, vapidPublicKey, ApiError } from './api.js';

export const isStandalone = () => window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;
export const isIOS = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const swSupported = () => 'serviceWorker' in navigator;
/** On iPhone this is true only inside the Home Screen app. */
export const pushSupported = () => swSupported() && 'PushManager' in window && 'Notification' in window;

function keyBytes(b64) {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  return Uint8Array.from(atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
}

/** app: 'admin' | 'manage'. The app lives at /<app>/ and its worker at /<app>/sw.js. */
export function pushClient(app) {
  const scope = `/${app}/`;

  /** Register the worker, and look for a new one whenever the app comes back to the screen (phones rarely reload it). */
  async function registerSW() {
    if (!swSupported()) return null;
    const reg = await navigator.serviceWorker.register(`${scope}sw.js`, { scope }).catch(() => null);
    if (reg) document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
    return reg;
  }

  async function currentSubscription() {
    if (!pushSupported()) return null;
    const reg = await navigator.serviceWorker.getRegistration(scope);
    return reg ? reg.pushManager.getSubscription() : null;
  }

  /** 'unsupported' | 'denied' | 'on' | 'off' */
  async function pushState() {
    if (!pushSupported()) return 'unsupported';
    if (Notification.permission === 'denied') return 'denied';
    const sub = await currentSubscription().catch(() => null);
    return sub && Notification.permission === 'granted' ? 'on' : 'off';
  }

  async function save(sub, lang) {
    const j = sub.toJSON();
    await rpc('own_push_subscribe', { endpoint: j.endpoint, keys: j.keys, lang, ua: navigator.userAgent.slice(0, 200), app });
  }

  /** Ask permission (call it from a tap), subscribe with the server's VAPID key and register the endpoint. */
  async function subscribePush(lang) {
    if (!pushSupported()) throw new ApiError('PUSH_UNSUPPORTED');
    const perm = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
    if (perm !== 'granted') throw new ApiError('PUSH_DENIED');
    await navigator.serviceWorker.register(`${scope}sw.js`, { scope }).catch(() => null);
    const reg = await navigator.serviceWorker.ready;
    const key = await vapidPublicKey();
    if (!key) throw new ApiError('NOT_CONFIGURED');
    const appKey = keyBytes(key);
    let sub = await reg.pushManager.getSubscription();
    // A subscription made with an older key can't be reused.
    if (sub && sub.options?.applicationServerKey) {
      const old = new Uint8Array(sub.options.applicationServerKey);
      if (old.length !== appKey.length || old.some((v, i) => v !== appKey[i])) { await sub.unsubscribe(); sub = null; }
    }
    if (!sub) {
      try {
        sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: appKey });
      } catch (e) {
        throw new ApiError('PUSH_FAILED', e?.message || String(e));
      }
    }
    await save(sub, lang);
    return sub;
  }

  /** Keep the server's copy in the current language (pushes arrive in it). */
  async function refreshPushLang(lang) {
    const sub = await currentSubscription().catch(() => null);
    if (sub && Notification.permission === 'granted') await save(sub, lang).catch(() => {});
  }

  /** Before signing out: this device should stop hearing about the account. */
  async function unsubscribePush() {
    const sub = await currentSubscription();
    if (!sub) return;
    await rpc('own_push_unsubscribe', { endpoint: sub.endpoint }).catch(() => {});
    await sub.unsubscribe().catch(() => {});
  }

  return { registerSW, pushState, subscribePush, refreshPushLang, unsubscribePush };
}
