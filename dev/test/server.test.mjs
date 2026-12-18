// The HTTP side of the backend (platform/server/api/http.js) — what runs in the Durable Object on Cloudflare —
// over an in-memory SQLite: emailed sign-in links end to end (through a fake mail server), sessions, logos,
// the live doorbell, CORS, and Web Push encryption checked against an independent decrypter.
import { test, describe, before } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { openDb } from '../db.js';
import { createApi } from '../../platform/server/api/http.js';
import { encrypt, vapidAuth, generateVapidKeys, b64u } from '../../platform/server/api/lib/webpush.js';
import { message } from '../../platform/server/api/lib/smtp.js';

const require = createRequire(import.meta.url);
const ece = require('http_ece');
const BASE = 'https://mamar-api.test';
const WARD = 'b0000000-0000-4000-8000-000000000001';

/** A pretend SMTP server: answers like Gmail and keeps every message it is given. */
function fakeSmtp(outbox, { refuseAuth = false } = {}) {
  return async () => {
    const enc = new TextEncoder();
    let push;
    const readable = new ReadableStream({ start(c) { push = (s) => c.enqueue(enc.encode(s)); push('220 smtp.test ready\r\n'); } });
    let buf = '';
    let inData = false;
    const writable = new WritableStream({
      write(chunk) {
        buf += new TextDecoder().decode(chunk);
        for (;;) {
          if (inData) {
            const end = buf.indexOf('\r\n.\r\n');
            if (end < 0) return;
            outbox.push(buf.slice(0, end));
            buf = buf.slice(end + 5);
            inData = false;
            push('250 queued\r\n');
            continue;
          }
          const i = buf.indexOf('\r\n');
          if (i < 0) return;
          const line = buf.slice(0, i);
          buf = buf.slice(i + 2);
          if (line.startsWith('EHLO')) push('250-smtp.test\r\n250 AUTH PLAIN LOGIN\r\n');
          else if (line.startsWith('AUTH')) push(refuseAuth ? '535 5.7.8 bad credentials\r\n' : '235 ok\r\n');
          else if (line === 'DATA') { inData = true; push('354 go ahead\r\n'); }
          else if (line === 'QUIT') push('221 bye\r\n');
          else push('250 ok\r\n');
        }
      },
    });
    return { readable, writable, close() {} };
  };
}

/** The text part of a sent message, decoded. */
function textOf(raw) {
  const m = /Content-Type: text\/plain; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n([A-Za-z0-9+/=\r\n]+)/.exec(raw);
  return Buffer.from(m[1].replace(/\r\n/g, ''), 'base64').toString('utf8');
}

let db, app, outbox, pings;
const ENV = { GMAIL_USER: 'mamar.sender@gmail.test', GMAIL_APP_PASSWORD: 'app-password' };
const req = (path, { method = 'GET', body, token, headers = {} } = {}) => app.handle(new Request(`${BASE}${path}`, {
  method,
  headers: { ...(body && !(body instanceof Uint8Array) ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers },
  body: body instanceof Uint8Array ? body : body ? JSON.stringify(body) : undefined,
}));
const rpc = async (name, args, token) => {
  const r = await req(`/rpc/${name}`, { method: 'POST', body: args ?? {}, token });
  return { status: r.status, body: await r.json() };
};

/** Ask for a link, open it, return the session from the redirect. */
async function signIn(email, back = 'https://mamar.site/admin/') {
  const before = outbox.length;
  const r = await req('/auth/otp', { method: 'POST', body: { email, redirect_to: back } });
  assert.equal(r.status, 200);
  assert.equal(outbox.length, before + 1, 'one email sent');
  const link = /https:\/\/\S+\/auth\/verify\?token=[0-9a-f]+/.exec(textOf(outbox.at(-1)))[0];
  const v = await app.handle(new Request(link));
  assert.equal(v.status, 302);
  const loc = new URL(v.headers.get('location'));
  assert.equal(`${loc.origin}${loc.pathname}`, back);
  return { link, ...Object.fromEntries(new URLSearchParams(loc.hash.slice(1))) };
}

before(async () => {
  db = await openDb();
  outbox = [];
  pings = [];
  for (let i = 0; i < 10; i++) db.sqlite.run(`INSERT INTO admin_emails (email) VALUES ('boss${i || ''}@mamar.test')`, []);
  app = createApi({ db: db.sqlite, env: ENV, open: fakeSmtp(outbox), onPing: (b, k) => pings.push([b, ...k]), ip: '203.0.113.9' });
});

describe('sign-in by emailed link', () => {
  test('an admin address gets a link; opening it signs in, and the API knows them as admin', async () => {
    const s = await signIn('Boss@Mamar.test');
    assert.ok(s.access_token && s.refresh_token && +s.expires_at > Date.now() / 1000);
    const raw = outbox.at(-1);
    assert.match(raw, /^To: <boss@mamar\.test>/m);
    assert.match(raw, /^From: Mamar <mamar\.sender@gmail\.test>/m);
    const me = await rpc('own_me', {}, s.access_token);
    assert.equal(me.status, 200);
    assert.equal(me.body.is_admin, true);
  });

  test('a link works once; a second open comes back with otp_expired', async () => {
    const s = await signIn('boss1@mamar.test');
    const again = await app.handle(new Request(s.link));
    assert.match(again.headers.get('location'), /#error=access_denied&error_code=otp_expired$/);
  });

  test('an address Mamar doesn\'t know gets "ok" but no email', async () => {
    const before = outbox.length;
    const r = await req('/auth/otp', { method: 'POST', body: { email: 'stranger@example.com' } });
    assert.equal(r.status, 200);
    assert.equal(outbox.length, before);
  });

  test('an invited owner signs in and becomes a member of their business', async () => {
    const admin = await signIn('boss2@mamar.test');
    const inv = await rpc('adm_attach_owner', { business_id: WARD, email: 'owner@ward.example' }, admin.access_token);
    assert.equal(inv.status, 200, JSON.stringify(inv.body));
    const o = await signIn('owner@ward.example', 'https://mamar.site/manage/');
    const ov = await rpc('own_overview', { business_id: WARD }, o.access_token);
    assert.equal(ov.status, 200, JSON.stringify(ov.body));
    const me = await rpc('own_me', {}, o.access_token);
    assert.equal(me.body.is_admin, false);
  });

  test('links only return to mamar.site or localhost', async () => {
    const s = await signIn('boss3@mamar.test', 'http://localhost:5600/admin/');
    assert.ok(s.access_token);
    const before = outbox.length;
    await req('/auth/otp', { method: 'POST', body: { email: 'boss3@mamar.test', redirect_to: 'https://evil.example/steal' } });
    const link = /https:\/\/\S+\/auth\/verify\?token=[0-9a-f]+/.exec(textOf(outbox[before]))[0];
    const v = await app.handle(new Request(link));
    assert.match(v.headers.get('location'), /^https:\/\/mamar\.site\/#access_token=/);
  });

  test('refresh gives a new access token; sign-out ends the session everywhere', async () => {
    const s = await signIn('boss4@mamar.test');
    const r = await req('/auth/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: s.refresh_token } });
    assert.equal(r.status, 200);
    const fresh = await r.json();
    assert.equal((await rpc('own_me', {}, fresh.access_token)).status, 200);
    assert.equal((await req('/auth/logout', { method: 'POST', token: fresh.access_token })).status, 204);
    assert.equal((await rpc('own_me', {}, s.access_token)).status, 401);
    assert.equal((await req('/auth/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: s.refresh_token } })).status, 401);
  });

  test('a forged token is refused; a token that isn\'t ours (old ForgeBase anon key) counts as signed out', async () => {
    const s = await signIn('boss5@mamar.test');
    const [h, b] = s.access_token.split('.');
    const claims = JSON.parse(Buffer.from(b, 'base64url'));
    const forged = `${h}.${Buffer.from(JSON.stringify({ ...claims, sub: crypto.randomUUID() })).toString('base64url')}.${s.access_token.split('.')[2]}`;
    assert.equal((await rpc('own_me', {}, forged)).status, 401);
    const oldKey = `x.${Buffer.from(JSON.stringify({ iss: 'forgebase', role: 'anon' })).toString('base64url')}.y`;
    assert.equal((await rpc('pub_business', { slug: 'ward-barber' }, oldKey)).status, 200);
  });

  test('too many requests for one address are refused', async () => {
    let last;
    for (let i = 0; i < 6; i++) last = await req('/auth/otp', { method: 'POST', body: { email: 'flood@example.com' } });
    assert.equal(last.status, 429);
  });

  test('when the mail server refuses, the request says EMAIL_FAILED', async () => {
    const broken = createApi({ db: db.sqlite, env: ENV, open: fakeSmtp([], { refuseAuth: true }), ip: '198.51.100.1' });
    const r = await broken.handle(new Request(`${BASE}/auth/otp`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'boss6@mamar.test' }) }));
    assert.equal(r.status, 502);
    assert.equal((await r.json()).code, 'EMAIL_FAILED');
  });
});

describe('http', () => {
  test('CORS on answers and errors, preflight answered', async () => {
    const pre = await req('/rpc/pub_business', { method: 'OPTIONS' });
    assert.equal(pre.status, 204);
    assert.equal(pre.headers.get('access-control-allow-origin'), '*');
    const bad = await req('/rpc/pub_nothing', { method: 'POST', body: {} });
    assert.equal(bad.status, 404);
    assert.equal(bad.headers.get('access-control-allow-origin'), '*');
    assert.equal((await req('/rpc/svc_notification', { method: 'POST', body: {} })).status, 403);
  });

  test('the old /api prefix still works', async () => {
    const r = await req('/api/rpc/pub_business', { method: 'POST', body: { slug: 'ward-barber' } });
    assert.equal(r.status, 200);
  });

  test('a booking rings the business\'s live channel', async () => {
    const biz = (await rpc('pub_business', { slug: 'ward-barber' })).body;
    const svc = biz.services[0];
    const days = (await rpc('pub_days', { service_id: svc.id })).body.days.filter((d) => d.n > 0);
    const slot = (await rpc('pub_slots', { service_id: svc.id, day: days.at(-1).day })).body.slots[0];
    pings.length = 0;
    const b = await rpc('pub_book', { service_id: svc.id, start: slot.t, name: 'Live Test', phone: '0551234567' });
    assert.equal(b.status, 200, JSON.stringify(b.body));
    assert.deepEqual(pings, [[WARD, 'slots']]);
  });

  test('logos: admins upload, anyone reads them back from /files', async () => {
    const admin = await signIn('boss7@mamar.test');
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3, 4]);
    const up = await req(`/upload?business_id=${WARD}`, { method: 'POST', body: png, token: admin.access_token, headers: { 'content-type': 'image/png' } });
    assert.equal(up.status, 200);
    const { url } = await up.json();
    assert.ok(url.startsWith(`${BASE}/files/${WARD}/`));
    const got = await app.handle(new Request(url));
    assert.equal(got.headers.get('content-type'), 'image/png');
    assert.deepEqual(new Uint8Array(await got.arrayBuffer()), png);
    const anon = await req('/upload', { method: 'POST', body: png, headers: { 'content-type': 'image/png' } });
    assert.equal(anon.status, 403);
  });

  test('Shatha only answers the Uslub site', async () => {
    const r = await req('/shatha', { method: 'POST', body: { messages: [{ role: 'user', content: 'hi' }] }, headers: { origin: 'https://evil.example' } });
    assert.equal(r.status, 403);
    const ok = await req('/shatha', { method: 'POST', body: { messages: [{ role: 'user', content: 'hi' }] }, headers: { origin: 'https://ahmedps520-svg.github.io' } });
    assert.equal(ok.status, 503);   // no ANTHROPIC_API_KEY in the tests
  });
});

describe('web push', () => {
  test('payloads decrypt with an independent RFC 8291 implementation', async () => {
    const ua = crypto.createECDH('prime256v1');
    ua.generateKeys();
    const auth = crypto.randomBytes(16);
    const body = await encrypt({ p256dh: b64u.encode(ua.getPublicKey()), auth: b64u.encode(auth) }, 'مرحبا · hello');
    const plain = ece.decrypt(Buffer.from(body), { version: 'aes128gcm', privateKey: ua, authSecret: auth.toString('base64url') });
    assert.equal(plain.toString('utf8'), 'مرحبا · hello');
  });

  test('the VAPID header verifies against our public key', async () => {
    const keys = await generateVapidKeys();
    const h = await vapidAuth('https://fcm.googleapis.com/fcm/send/abc', keys, 'mailto:contact@mamar.site');
    const [, t, k] = /^vapid t=(\S+), k=(\S+)$/.exec(h);
    assert.equal(k, keys.publicKey);
    const [head, body, sig] = t.split('.');
    assert.equal(JSON.parse(Buffer.from(body, 'base64url')).aud, 'https://fcm.googleapis.com');
    const pub = await crypto.subtle.importKey('raw', b64u.decode(keys.publicKey), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    assert.ok(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pub, b64u.decode(sig), new TextEncoder().encode(`${head}.${body}`)));
  });
});

test('email: Arabic subjects are encoded, bodies are base64 (no line can end the message early)', () => {
  const raw = message({ from: 'a@b.test', fromName: 'Mamar', to: 'c@d.test', subject: 'رابط الدخول إلى ممر · Your Mamar sign-in link', text: '.\r\n.', html: '<p>.</p>' });
  assert.match(raw, /^Subject: =\?UTF-8\?B\?/m);
  assert.ok(!/\r\n\.\r\n/.test(raw));
  const words = [...raw.matchAll(/=\?UTF-8\?B\?([^?]+)\?=/g)].map((m) => Buffer.from(m[1], 'base64').toString('utf8'));
  assert.equal(words.join(''), 'رابط الدخول إلى ممر · Your Mamar sign-in link');
});
