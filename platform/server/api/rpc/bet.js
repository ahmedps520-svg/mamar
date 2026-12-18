// Sweatpants vs Dory · the match page's data: kick-off, venue, result and predictions.
// Ahmed's friendly-match site; touches none of the booking tables. Change the match itself in its
// bet_matches row (platform/server/README.md says how): kickoff is UTC ISO, e.g. 2026-11-05T17:00:00.000Z for 20:00 Jeddah.
import crypto from 'node:crypto';
import { one, val, run } from '../lib/db.js';
import { err, txt, ms } from '../lib/core.js';

/** Everything the page shows, in one object (null when the match doesn't exist). */
function state(c, slug, device) {
  const m = one(c.db, 'SELECT * FROM bet_matches WHERE slug = ?', slug);
  if (!m) return null;
  const count = (pick) => val(c.db, 'SELECT count(*) FROM bet_votes WHERE slug = ? AND pick = ?', slug, pick);
  return {
    kickoff: m.kickoff, venue_ar: m.venue_ar, venue_en: m.venue_en,
    status: m.status, score_a: m.score_a, score_b: m.score_b,
    open: m.status === 'upcoming' && (m.kickoff == null || c.now < ms(m.kickoff)),
    votes: { a: count('a'), b: count('b') },
    mine: device ? val(c.db, 'SELECT pick FROM bet_votes WHERE slug = ? AND device = ?', slug, device) : null,
    now: c.nowIso,
  };
}

export function pub_bet_match(c, p) {
  const r = state(c, txt(p.slug), txt(p.device));
  if (!r) err('NOT_FOUND');
  return r;
}

/** One vote per device, changeable until kick-off. */
export function pub_bet_vote(c, p) {
  const slug = txt(p.slug);
  const dev = txt(p.device);
  const pick = txt(p.pick) ?? '';
  // only a hash of the address is kept, for the abuse cap
  const who = c.ip ? crypto.createHash('md5').update(`bet:${c.ip}`).digest('hex') : null;
  if (!dev || !/^[A-Za-z0-9-]{16,64}$/.test(dev) || !['a', 'b'].includes(pick)) err('BAD_INPUT');
  const m = one(c.db, 'SELECT * FROM bet_matches WHERE slug = ?', slug);
  if (!m) err('NOT_FOUND');
  if (m.status !== 'upcoming' || (m.kickoff != null && c.now >= ms(m.kickoff))) err('CLOSED');
  // a whole school on one wifi still gets plenty of room; a script inventing device ids does not
  if (who && !val(c.db, 'SELECT 1 FROM bet_votes WHERE slug = ? AND device = ?', slug, dev)
    && val(c.db, 'SELECT count(*) FROM bet_votes WHERE slug = ? AND who = ?', slug, who) >= 40) err('LIMIT');
  run(c.db, `INSERT INTO bet_votes (slug, device, pick, who, at) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT (slug, device) DO UPDATE SET pick = excluded.pick, at = excluded.at`, slug, dev, pick, who, c.nowIso);
  return state(c, slug, dev);
}
