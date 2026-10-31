// Real-concurrency check against ForgeBase (run after any change to the booking code):
//   node scripts/race.mjs                      uses platform/forgebase/project.json
//   node scripts/race.mjs <project-url> <anon-key> [service_id] [start ISO]
// Fires 30 bookings at the same slot in parallel. With the demo karting service (10 karts, party of 1)
// exactly 10 must succeed and 20 must get SLOT_TAKEN — proof the server refuses double booking under
// real parallel load. The test bookings are cancelled again at the end (through their manage links).
import fs from 'node:fs';
const proj = JSON.parse(fs.readFileSync(new URL('../../platform/forgebase/project.json', import.meta.url), 'utf8'));
const [url = proj.url, key = proj.anon_key, service = '5d000000-0000-4000-8000-000000000021', startArg] = process.argv.slice(2);

// A dropped connection (the tunnel refusing a burst of new TLS handshakes) counts as 'network', not as a booking result.
const call = (name, p) => fetch(`${url}/functions/v1/api/rpc/${name}`, {
  method: 'POST', headers: { apikey: key, authorization: `Bearer ${key}`, 'content-type': 'application/json' },
  body: JSON.stringify(p),
}).then(async (r) => ({ ok: r.ok, body: await r.json() }), (e) => ({ ok: false, network: true, body: { code: 'NETWORK', detail: e.cause?.code || e.message } }));

let start = startArg;
if (!start) {
  const days = (await call('pub_days', { service_id: service })).body.days.filter((d) => d.n > 0);
  const slots = (await call('pub_slots', { service_id: service, day: days[days.length - 1].day })).body.slots;
  start = slots[0].t;
}
console.log('slot', start);
const results = await Promise.all(Array.from({ length: 30 }, (_, i) => call('pub_book', {
  service_id: service, start, name: `Race ${i}`, phone: `+9665${String(10000000 + i).padStart(8, '0')}`, source: 'web',
})));
const ok = results.filter((r) => r.ok);
const taken = results.filter((r) => !r.ok && r.body?.code === 'SLOT_TAKEN').length;
const net = results.filter((r) => r.network).length;
console.log(`succeeded ${ok.length} · SLOT_TAKEN ${taken} · dropped connections ${net} · other ${30 - ok.length - taken - net}`);
for (const r of results.filter((x) => !x.ok && !x.network && x.body?.code !== 'SLOT_TAKEN')) console.log('  other:', JSON.stringify(r.body));
// Tidy up: the demo karting business lets customers cancel with their manage token.
let cancelled = 0;
for (const r of ok) if ((await call('pub_cancel', { token: r.body.token, reason: 'race test' })).ok) cancelled++;
console.log(`cancelled ${cancelled} of ${ok.length} test bookings`);
