// The one place mamar.site gets its prices from: the Mamar Booking price sheet.
//
// At build time we ask the live API for the sheet (pub_price_sheet: a public, read-only call: no sign-in
// header is sent, so the server never records a user, and the function only SELECTs price_items and plans).
// If the API can't be reached we fall back to the seed the API itself is prepared from
// (platform/server/seed/demo.json → prepare() in platform/server/worker.js imports its price_items and plans).
// MAMAR_PRICES=seed skips the network and uses the seed.
import fs from 'node:fs';

const API = 'https://mamar-api.alfikr.workers.dev/rpc/pub_price_sheet';
const SEED = new URL('../platform/server/seed/demo.json', import.meta.url);
const NEED = ['base_standard', 'look_custom', 'langs_both', 'staff_choice', 'prayer', 'hijri'];

const usable = (s) => s && Array.isArray(s.items) && Array.isArray(s.plans) && s.plans.length
  && NEED.every((k) => s.items.some((i) => i.key === k && (i.amount_halalas === null || Number.isFinite(i.amount_halalas))));

async function live() {
  if (process.env.MAMAR_PRICES === 'seed') return null;
  try {
    const r = await fetch(API, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}', signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const s = await r.json();
    if (!usable(s)) throw new Error('unexpected shape');
    return s;
  } catch (e) {
    console.warn(`prices: the live price sheet is unavailable (${e.message}), so the seed is used`);
    return null;
  }
}

function seed() {
  const d = JSON.parse(fs.readFileSync(SEED, 'utf8'));
  return {
    items: d.price_items.filter((i) => i.active !== false).sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0)),
    plans: [...d.plans].sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0)),
  };
}

const fromApi = await live();
export const SHEET = fromApi || seed();
export const PRICE_SOURCE = fromApi ? 'live price sheet' : 'seed (platform/server/seed/demo.json)';

const byKey = new Map(SHEET.items.map((i) => [i.key, i]));
/** The sheet row for a key (throws if it's missing, so a renamed key breaks the build instead of the copy). */
export function item(key) {
  const it = byKey.get(key);
  if (!it) throw new Error(`price sheet has no "${key}"`);
  return it;
}
/** Riyals for a key, or null when the sheet says "priced on request". */
export const sar = (key) => (item(key).amount_halalas == null ? null : item(key).amount_halalas / 100);
/** 3999 → "3,999" (Latin digits in both languages, as on the rest of the site). */
export const nf = (n) => Number(n).toLocaleString('en-US');
