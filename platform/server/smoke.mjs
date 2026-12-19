// Mamar API · a quick end-to-end check of a running backend (local `npx wrangler dev`, or the live Worker).
//   node platform/server/smoke.mjs https://mamar-api.<you>.workers.dev [slug]
// Books two test appointments on a demo business (ward-barber by default), checks the second one on the same
// chair is refused, that the live socket rang, then cancels both. Also checks CORS, the match page, sign-in
// and Web Push keys. Leaves no booking behind (both end up cancelled).
const base = (process.argv[2] || 'http://127.0.0.1:8799').replace(/\/$/, '');
const slug = process.argv[3] || 'ward-barber';
let failed = 0;
const ok = (what, cond, extra = '') => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${what}${extra ? `  ${extra}` : ''}`); if (!cond) failed++; };

async function rpc(name, args = {}) {
  const r = await fetch(`${base}/rpc/${name}`, { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://mamar.site' }, body: JSON.stringify(args) });
  const d = await r.json().catch(() => null);
  if (!r.ok) { const e = new Error(d?.code || `HTTP ${r.status}`); e.code = d?.code; throw e; }
  return d;
}

const h = await fetch(`${base}/health`).then((r) => r.json());
ok('health', h.ok, `${h.functions} functions`);

const pre = await fetch(`${base}/rpc/pub_business`, { method: 'OPTIONS', headers: { origin: 'https://haircube.example', 'access-control-request-method': 'POST', 'access-control-request-headers': 'content-type' } });
ok('CORS preflight', pre.status === 204 && pre.headers.get('access-control-allow-origin') === '*');

const biz = await rpc('pub_business', { slug });
const bid = biz.business?.id || biz.id;
const svc = biz.services.find((s) => s.mode === 'staff') || biz.services[0];
ok(`business ${slug}`, !!bid && !!svc, `${biz.services.length} services`);

const days = await rpc('pub_days', { service_id: svc.id });
// a few days out, so the customer's own cancel cutoff doesn't apply
const soon = new Date(Date.now() + 2 * 864e5).toISOString().slice(0, 10);
const day = days.days.find((d) => d.n > 0 && d.day >= soon)?.day;
const sl = await rpc('pub_slots', { service_id: svc.id, day });
const start = sl.slots[0]?.t;
ok('free slot', !!start, `${day} ${start}`);

// live doorbell: listen before booking
let rang = null;
const ws = new WebSocket(`${base.replace(/^http/, 'ws')}/live?b=${bid}`);
const opened = new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error('socket error')); });
const ringing = new Promise((res) => { ws.onmessage = (ev) => { rang = JSON.parse(ev.data); res(); }; });
await opened.then(() => ok('live socket open', true), (e) => ok('live socket open', false, e.message));

const staff = biz.staff?.[0]?.id;
const phone = `0559${String(Date.now()).slice(-6)}`;
const one = await rpc('pub_book', { service_id: svc.id, start, staff_id: staff, name: 'Smoke Test', phone });
ok('booked', !!one.token, one.booking?.ref);
await Promise.race([ringing, new Promise((r) => setTimeout(r, 4000))]);
ok('live socket rang', rang?.b === bid && rang.k.includes('slots'), JSON.stringify(rang));
ws.close();

let second = null;
try {
  second = await rpc('pub_book', { service_id: svc.id, start, staff_id: staff, name: 'Smoke Test', phone: `0558${String(Date.now()).slice(-6)}` });
  ok('same chair, same time refused', !staff, staff ? 'was accepted' : 'no staff choice: another chair took it');
} catch (e) { ok('same chair, same time refused', e.code === 'SLOT_TAKEN', e.code); }

for (const b of [one, second].filter(Boolean)) {
  const c = await rpc('pub_cancel', { token: b.token, reason: 'smoke test' });
  ok('cancelled', c.booking?.status === 'cancelled', b.booking?.ref);
}

const m = await rpc('pub_bet_match', { slug: 'sweatpants-vs-dory' });
ok('match page data', 'votes' in m, `kickoff ${m.kickoff ?? 'not set'}, ${m.status}`);

const otp = await fetch(`${base}/auth/otp`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'nobody@example.com', redirect_to: 'https://mamar.site/manage/' }) });
ok('sign-in link request (unknown address: no email)', otp.ok);
const code = await fetch(`${base}/auth/verify-code`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'nobody@example.com', code: '000000' }) });
ok('sign-in code check (a wrong code is refused)', code.status === 400 || code.status === 429, `${code.status} ${(await code.json().catch(() => ({}))).code}`);

const v = await fetch(`${base}/vapid`).then((r) => r.json());
ok('web push key', /^[A-Za-z0-9_-]{80,}$/.test(v.vapid_public || ''));

console.log(failed ? `\n${failed} check(s) failed` : '\nall good');
process.exit(failed ? 1 : 0);
