// Mamar API · the website assistant's daily caps and "talk to a person" (was 007/008_chat*.sql).
// The admin side (adm_chat_*) lives in admin.js.
import { val, run, insert } from '../lib/db.js';
import { err, txt, intOr, left, btrim, phone, newId, riyadhDay, addDays, iso, notification } from '../lib/core.js';

/**
 * Count one message for the visitor (a SHA-256 of their IP, never the IP) and one for the whole site,
 * per Jeddah day, and say whether both are still under their caps. Rows older than a week go.
 */
export function svc_chat_take(c, p) {
  const d = riyadhDay(c.now);
  const who = left(txt(p.who) ?? '', 80);
  if (who === '' || who === '*') err('BAD_INPUT');
  const bump = (w) => val(c.db, `INSERT INTO chat_usage (day, who, n) VALUES (?, ?, 1)
    ON CONFLICT (day, who) DO UPDATE SET n = n + 1 RETURNING n`, d, w);
  // Only a visitor still under their own cap counts toward the site's, so nobody can use it up for everyone.
  const mine = bump(who);
  const under = mine <= intOr(p.per_visitor, 25);
  const total = under ? bump('*') : null;
  run(c.db, 'DELETE FROM chat_usage WHERE day < ?', addDays(d, -7));
  return { ok: under && total <= intOr(p.per_day, 600), mine, total };
}

/** The "talk to a person" form: stored with the last few chat turns, and Ahmed is notified. */
export function svc_chat_contact(c, p) {
  const name = left(btrim((txt(p.name) ?? '').replace(/\s+/g, ' ')), 80);
  const ph = phone(txt(p.phone));
  const msg = left(btrim(txt(p.message)), 1000);
  const lang = txt(p.lang) === 'en' ? 'en' : 'ar';
  const who = left(txt(p.who) ?? '', 80);
  if (name === '' || !ph) err('BAD_INPUT');
  const since = iso(c.now - 864e5);
  if (val(c.db, `SELECT count(*) FROM chat_contacts WHERE created_at > ? AND ((? <> '' AND who = ?) OR phone = ?)`, since, who, who, ph) >= 3
    || val(c.db, 'SELECT count(*) FROM chat_contacts WHERE created_at > ?', since) >= 200) err('RATE_LIMITED');
  // keep at most the last 8 turns, each trimmed, as plain {role, content}
  const tr = (Array.isArray(p.transcript) ? p.transcript : []).slice(-8).map((e) => ({
    role: e && e.role === 'assistant' ? 'assistant' : 'user',
    content: left(txt(e?.content) ?? '', 500),
  }));
  const id = newId();
  insert(c.db, 'chat_contacts', { id, name, phone: ph, message: msg, lang, transcript: JSON.stringify(tr), who, created_at: c.nowIso });
  const short = left(msg, 140) || null;
  notification(c, {
    kind: 'chat_contact', title_ar: `رسالة من محادثة الموقع · ${name}`, title_en: `Website chat message · ${name}`,
    body_ar: `${short ?? 'يريد التحدث معك'} · ${ph}`, body_en: `${short ?? 'Would like to talk to you'} · ${ph}`,
    url: '/admin/#/chat', ref_id: id,
  });
  return { ok: true };
}

