// What a careless network or a malicious visitor could do to a shop, and the limits that stop it.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { openDb } from '../db.js';
import { createApi, gate } from '../../platform/server/api/http.js';
import { openDb as openSqlite } from '../../platform/server/api/lib/sqlite-node.js';
import { SCHEMA_SQL } from '../../platform/server/api/lib/schema.js';
import { callerHash } from '../../platform/server/api/lib/core.js';
import { ownerPayload } from '../../platform/server/api/lib/owner-alert.js';
import { topUpCity } from '../../platform/server/api/lib/prayer-times.js';

const BASE = 'https://mamar-api.test';
const uuid = () => crypto.randomUUID();
let db, app, svc, bid, starts;

const rpc = async (name, args, ip = '192.0.2.1') => {
  const r = await app.handle(new Request(`${BASE}/rpc/${name}`, {
    method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': ip }, body: JSON.stringify(args),
  }));
  const body = await r.json();
  return r.ok ? body : { error: body.code };
};
let n = 0;
const phone = () => `055${String(1000000 + ++n)}`;
const book = (start, extra = {}, ip) => rpc('pub_book', { service_id: svc.id, start, name: 'Test Person', phone: phone(), ...extra }, ip);
const count = () => db.sqlite.get('SELECT count(*) AS n FROM bookings', []).n;

before(async () => {
  db = await openDb();
  app = createApi({ db: db.sqlite, env: {} });
  const biz = await rpc('pub_business', { slug: 'ward-barber' });
  bid = biz.business.id;
  svc = biz.services.find((s) => s.mode === 'staff');
  const days = (await rpc('pub_days', { service_id: svc.id })).days.filter((d) => d.n > 0).slice(2);
  starts = [];
  for (const d of days) starts.push(...(await rpc('pub_slots', { service_id: svc.id, day: d.day })).slots.map((s) => s.t));
});
after(() => db.close());

describe('a lost reply', () => {
  test('asking again with the same request_id returns the same booking', async () => {
    const args = { request_id: uuid(), phone: phone() };
    const was = count();
    const a = await book(starts[0], args);
    const b = await book(starts[0], args);
    assert.ok(a.token);
    assert.deepEqual(b, a);
    assert.equal(count(), was + 1);
    assert.equal((await rpc('pub_booking', { token: b.token })).booking.ref, a.ref);
  });
  test('a refused attempt is not remembered: the same id can book another time', async () => {
    const id = uuid();
    assert.equal((await book('2020-01-01T10:00:00.000Z', { request_id: id })).error, 'TOO_SOON');
    assert.ok((await book(starts[1], { request_id: id })).token);
  });
});

describe('one visitor can not shut the others out', () => {
  test('fake bookings stop at the caller’s own cap, and a real customer still books', async () => {
    let made = 0;
    for (let i = 0; i < 40; i++) if ((await book(starts[2 + i], {}, '203.0.113.9')).token) made++;
    assert.ok(made > 0 && made <= 8, `${made} fakes`);
    assert.ok((await book(starts.at(-1), {}, '198.51.100.20')).token);
  });
  test('one IPv6 home counts as one caller', () => {
    assert.equal(callerHash('2001:db8:1:2::1'), callerHash('2001:0db8:0001:0002:aaaa:bbbb:cccc:dddd'));
    assert.notEqual(callerHash('2001:db8:1:2::1'), callerHash('2001:db8:1:3::1'));
    assert.notEqual(callerHash('192.0.2.1'), callerHash('192.0.2.2'));
  });
  test('a visitor over their own chat cap does not use up the site’s', () => {
    const take = (who) => app.backend.call('svc_chat_take', { who, per_visitor: 3, per_day: 10 }, { role: 'service_role' }).result.ok;
    for (let i = 0; i < 50; i++) take('noisy');
    assert.equal(take('someone-else'), true);
  });
});

describe('the gate in front of the object', () => {
  const post = (path, body, headers = {}) => new Request(`${BASE}${path}`, { method: 'POST', body, headers });
  test('preflights and /health are answered; big bodies are refused; the rest passes', () => {
    assert.equal(gate(new Request(`${BASE}/rpc/pub_book`, { method: 'OPTIONS' })).status, 204);
    assert.equal(gate(new Request(`${BASE}/health`)).status, 200);
    assert.equal(gate(post('/rpc/pub_book', '{}', { 'content-length': '2' })), null);
    assert.equal(gate(post('/rpc/pub_book', '{}', { 'content-length': '900000' })).status, 413);
    assert.equal(gate(post('/upload', 'x', { 'content-length': '900000' })), null);
    assert.equal(gate(post('/auth/logout')), null);
  });
});

describe('the live database', () => {
  test('a database made before a column was added gets it, and keeps its rows', () => {
    const old = SCHEMA_SQL.replace(/,\n  app {8}TEXT NOT NULL DEFAULT 'admin'[^\n]*/, '');
    assert.notEqual(old, SCHEMA_SQL);
    const file = `${process.env.TEMP || '/tmp'}/mamar-old-${process.pid}.sqlite`;
    const raw = new DatabaseSync(file);
    try {
      raw.exec(old);
      raw.exec(`INSERT INTO push_subscriptions (user_id, endpoint, keys) VALUES ('u1', 'https://push.test/1', '{}')`);
      raw.close();
      for (let i = 0; i < 2; i++) {                  // twice: running it again changes nothing
        const up = openSqlite(file);
        assert.deepEqual(up.all('SELECT user_id, app FROM push_subscriptions', []), [{ user_id: 'u1', app: 'admin' }]);
        up.close();
      }
    } finally {
      for (const x of ['', '-wal', '-shm']) { try { process.getBuiltinModule('node:fs').rmSync(file + x); } catch { /* gone */ } }
    }
  });
});

describe('owners hear about their bookings', () => {
  test('booked, moved and cancelled each reach the business’s own phones, and nobody else’s', async () => {
    const s = db.sqlite;
    for (const [u, app0] of [['own-1', 'manage'], ['own-1b', 'admin'], ['stranger', 'manage']]) {
      s.run('INSERT INTO users (id, email) VALUES (?, ?)', [u, `${u}@x.test`]);
      s.run('INSERT INTO push_subscriptions (user_id, endpoint, keys, app) VALUES (?, ?, ?, ?)', [u, `https://push.test/${u}`, '{}', app0]);
      if (u !== 'stranger') s.run('INSERT INTO members (business_id, user_id) VALUES (?, ?)', [bid, u]);
    }
    const call = (name, p) => app.backend.call(name, p, { role: 'anon' });
    const { result: bk, after: a1 } = call('pub_book', { service_id: svc.id, start: starts[60], name: 'Sara', phone: phone() });
    assert.deepEqual(a1, [{ type: 'owner', what: 'booked', booking_id: bk.booking_id }]);
    assert.equal(call('pub_reschedule', { token: bk.token, start: starts[70] }).after[0].what, 'moved');
    assert.equal(call('pub_cancel', { token: bk.token }).after[0].what, 'cancelled');
    const alert = app.backend.call('svc_owner_alert', { booking_id: bk.booking_id }, { role: 'service_role' }).result;
    assert.deepEqual(alert.targets.map((t) => t.endpoint), ['https://push.test/own-1']);
    const en = JSON.parse(ownerPayload('booked', alert, 'en'));
    assert.equal(en.title, 'New booking · Sara');
    assert.match(en.url, /^\/manage\//);
    assert.match(JSON.parse(ownerPayload('booked', alert, 'ar')).title, /^حجز جديد/);
  });
});

describe('payments nobody came back to confirm', () => {
  test('the server asks Moyasar itself and confirms the booking', async () => {
    const s = db.sqlite;
    const { result: bk } = app.backend.call('pub_book', { service_id: svc.id, start: starts[80], name: 'Paid Person', phone: phone() }, { role: 'anon' });
    s.run(`UPDATE bookings SET status = 'expired', due_now_halalas = 5000, moyasar_id = 'pay_123456' WHERE id = ?`, [bk.booking_id]);
    s.run(`INSERT OR REPLACE INTO business_secrets (business_id, moyasar_sk) VALUES (?, 'sk_test_x')`, [bid]);
    const real = globalThis.fetch;
    globalThis.fetch = async (url) => {
      assert.match(String(url), /api\.moyasar\.com\/v1\/payments\/pay_123456$/);
      return Response.json({ status: 'paid', currency: 'SAR', amount: 5000, metadata: { booking_id: bk.booking_id } });
    };
    try { assert.equal(await app.recheckPayments(), 0); } finally { globalThis.fetch = real; }
    assert.deepEqual(s.get('SELECT status, paid_halalas FROM bookings WHERE id = ?', [bk.booking_id]), { status: 'confirmed', paid_halalas: 5000 });
  });
});

describe('small promises', () => {
  test('a cancelled seat can not come back once the seats are sold', async () => {
    const k = await rpc('pub_business', { slug: 'sura-karting' });
    const s = db.sqlite;
    const row = s.get(`SELECT s.id, r.capacity FROM services s JOIN resources r ON r.id = s.resource_id WHERE s.business_id = ? AND s.mode = 'capacity' LIMIT 1`, [k.business.id]);
    const day = (await rpc('pub_days', { service_id: row.id })).days.filter((d) => d.n > 0)[2].day;
    const start = (await rpc('pub_slots', { service_id: row.id, day })).slots[0].t;
    const mk = (qty) => app.backend.call('pub_book', { service_id: row.id, start, qty, name: 'Racer', phone: phone() }, { role: 'anon' }).result;
    const first = mk(1);
    app.backend.call('pub_cancel', { token: first.token }, { role: 'anon' });
    let left = row.capacity;
    while (left > 0) { const q = Math.min(left, 2); mk(q); left -= q; }
    const set = (status) => app.backend.call('own_booking_status', { business_id: k.business.id, booking_id: first.booking_id, status }, { role: 'authenticated', sub: 'boss' });
    s.run(`INSERT INTO users (id, email) VALUES ('boss', 'boss@x.test')`, []);
    s.run('INSERT INTO members (business_id, user_id) VALUES (?, ?)', [k.business.id, 'boss']);
    assert.throws(() => set('confirmed'), { code: 'SLOT_TAKEN' });
  });
  test('Riyadh gets its own prayer times; an unknown city gets none', () => {
    assert.equal(topUpCity(db.sqlite, 'riyadh'), true);
    assert.equal(topUpCity(db.sqlite, 'riyadh'), false);
    assert.equal(topUpCity(db.sqlite, 'atlantis'), false);
  });
});
