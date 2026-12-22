// Mamar API · the owner dashboard API, own_* (was 003_owner.sql).
//
// Every function starts with biz(): owners see only their own businesses, admins see all. Ids in
// nested objects are re-checked against the parent business (owns / needOwns).
import { all, one, val, run, insert, update, rowOut, j } from '../lib/db.js';
import {
  err, ApiError, txt, uuid, int, intOr, bool, num, obj, left, btrim, blank, newId, phone, DAY, iso, ms, riyadhDay, today, at,
  addDays, daysBetween, date, instant, isAdmin, needMember, business, cfg, notification, liveOf,
} from '../lib/core.js';
import { slots, price, bookCore, serviceRow, roomFor, onceOnly } from './booking.js';

// ───────────────────────── helpers ─────────────────────────

/** _biz(): the business named by p.business_id, for its members (and admins) only. */
function biz(c, p) {
  const id = uuid(p.business_id);
  needMember(c, id);
  const b = business(c, id);
  if (!b) err('NOT_FOUND');
  return b;
}

/** _owns(): does this row belong to the business? (a null id passes: "none") */
function owns(c, tbl, rid, bid) {
  if (rid === null || rid === undefined) return true;
  return !!val(c.db, `SELECT 1 FROM ${tbl} WHERE id = ? AND business_id = ?`, rid, bid);
}

/** _need_owns() */
function needOwns(c, tbl, rid, bid) {
  if (!owns(c, tbl, rid, bid)) err('NOT_ALLOWED');
}

/** _booking_row(): one booking as the dashboard sees it. */
export function bookingRow(bk) {
  return {
    id: bk.id, ref: bk.ref, status: bk.status, starts_at: bk.starts_at, ends_at: bk.ends_at,
    busy_until: bk.busy_to, hold_until: bk.hold_until,
    section_id: bk.section_id, service_id: bk.service_id, staff_id: bk.staff_id, resource_id: bk.resource_id,
    qty: bk.qty, service_name_ar: bk.service_name_ar, service_name_en: bk.service_name_en,
    staff_label_ar: bk.staff_label_ar, staff_label_en: bk.staff_label_en,
    name: bk.name, phone: bk.phone, email: bk.email, note: bk.note,
    location: bk.location, address: bk.address, lat: bk.lat, lng: bk.lng,
    price_halalas: bk.price_halalas, discount_halalas: bk.discount_halalas, fee_halalas: bk.fee_halalas,
    total_halalas: bk.total_halalas, due_now_halalas: bk.due_now_halalas, paid_halalas: bk.paid_halalas,
    pay_flag: bk.pay_flag, source: bk.source, lang: bk.lang, created_at: bk.created_at,
    cancel_reason: bk.cancel_reason,
  };
}

const bookingById = (c, id) => bookingRow(one(c.db, 'SELECT * FROM bookings WHERE id = ?', id));

/** p ? 'key' — the key was sent (a JSON null counts; a key JSON never carries does not). */
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k) && o[k] !== undefined;

/** x #>> '{a,b}': the text at a two-step path, or null. */
const path2 = (x, a, b) => {
  const o = x[a];
  return o && typeof o === 'object' && !Array.isArray(o) ? txt(o[b]) : null;
};

// Postgres greatest()/least() skip nulls and are null only when every argument is.
const greatest = (...xs) => { const v = xs.filter((x) => x !== null); return v.length ? Math.max(...v) : null; };
const least = (...xs) => { const v = xs.filter((x) => x !== null); return v.length ? Math.min(...v) : null; };

/** jsonb_strip_nulls() for a flat object. */
const stripNulls = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null));

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** _jmerge(): objects merge key by key, everything else is replaced by b. */
function jmerge(a, b) {
  if (isObject(a) && isObject(b)) {
    const out = {};
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
      out[k] = k in a && k in b ? jmerge(a[k], b[k]) : k in b ? b[k] : a[k];
    }
    return out;
  }
  return b === null || b === undefined ? a : b;
}

/** (x)::int — null stays null; anything that is not a whole number is BAD_INPUT. */
function castInt(v) {
  if (v === null || v === undefined) return null;
  const n = int(v, null);
  if (n === null) err('BAD_INPUT');
  return n;
}

/** A JSON array argument: absent → [], anything but an array (JSON null included) is refused. */
function arrayArg(v) {
  if (v === undefined) return [];
  if (!Array.isArray(v)) err('BAD_INPUT');
  return v;
}

const isExclusion = (e) => /EXCLUSION_VIOLATION/.test(String(e?.message || ''));

/** `exception when check_violation …`: a CHECK / NOT NULL refusal from the database becomes BAD_INPUT. */
function badInputOnConstraint(fn) {
  try {
    return fn();
  } catch (e) {
    if (!(e instanceof ApiError) && /constraint failed/i.test(String(e?.message || ''))) err('BAD_INPUT');
    throw e;
  }
}

// ───────────────────────── who am I ─────────────────────────

export function own_me(c) {
  const adm = isAdmin(c);
  if (!c.uid) err('NOT_ALLOWED');
  return {
    user_id: c.uid,
    email: val(c.db, 'SELECT email FROM users WHERE id = ?', c.uid),
    is_admin: adm,
    businesses: all(c.db, `SELECT id, slug, name_ar, name_en, status, kind, look, is_demo, langs FROM businesses b
        WHERE ? OR EXISTS (SELECT 1 FROM members m WHERE m.business_id = b.id AND m.user_id = ?) ORDER BY name_en`, adm, c.uid)
      .map((b) => rowOut('businesses', b)),
  };
}

export function own_overview(c, p) {
  return overviewOf(c, biz(c, p));
}

/** Everything a dashboard shows about one business (own_overview, and adm_business extends it). */
export function overviewOf(c, b) {
  const cf = cfg(c, b);
  const t0 = today(c);
  return {
    business: {
      id: b.id, slug: b.slug, status: b.status, is_demo: b.is_demo, kind: b.kind,
      name_ar: b.name_ar, name_en: b.name_en, tagline_ar: b.tagline_ar, tagline_en: b.tagline_en,
      phone: b.phone, address_ar: b.address_ar, address_en: b.address_en, maps_url: b.maps_url,
      site_url: b.site_url, instagram: b.instagram, lat: b.lat, lng: b.lng, city: b.city,
      langs: b.langs, look: b.look, theme: b.theme,
      entitlements: b.entitlements, settings: b.settings, moyasar_ready: b.moyasar_pk != null,
      setup_halalas: b.setup_halalas, created_at: b.created_at,
    },
    cfg: cf,
    sections: all(c.db, 'SELECT * FROM sections WHERE business_id = ? ORDER BY sort, id', b.id),
    categories: all(c.db, 'SELECT * FROM categories WHERE business_id = ? ORDER BY sort, id', b.id),
    services: all(c.db, 'SELECT * FROM services WHERE business_id = ? ORDER BY sort, created_at', b.id)
      .map((x) => { const s = rowOut('services', x); return { ...s, price: price(c, s, null, 1, 'shop', cf) }; }),
    staff: all(c.db, 'SELECT * FROM staff WHERE business_id = ? ORDER BY sort, id', b.id).map((x) => rowOut('staff', x)),
    resources: all(c.db, 'SELECT * FROM resources WHERE business_id = ? ORDER BY sort, id', b.id).map((x) => rowOut('resources', x)),
    offers: all(c.db, 'SELECT * FROM offers WHERE business_id = ? ORDER BY created_at DESC', b.id).map((x) => rowOut('offers', x)),
    hours: all(c.db, `SELECT section_id, weekday, open_min, close_min FROM hours WHERE business_id = ?
        ORDER BY weekday, open_min`, b.id),
    special_hours: all(c.db, 'SELECT * FROM special_hours WHERE business_id = ? AND to_date >= ? ORDER BY from_date',
      b.id, addDays(t0, -1)).map((x) => rowOut('special_hours', x)),
    subscription: one(c.db, 'SELECT * FROM subscriptions WHERE business_id = ?', b.id),
    counts: {
      today: val(c.db, `SELECT count(*) FROM bookings WHERE business_id = ? AND status IN ('pending_payment','confirmed','completed')
          AND starts_at >= ? AND starts_at < ?`, b.id, iso(at(t0, 0)), iso(at(addDays(t0, 1), 0))),
      upcoming: val(c.db, `SELECT count(*) FROM bookings WHERE business_id = ? AND status IN ('pending_payment','confirmed')
          AND starts_at >= ?`, b.id, c.nowIso),
      waitlist: val(c.db, `SELECT count(*) FROM waitlist WHERE business_id = ? AND status = 'waiting' AND day >= ?`, b.id, t0),
    },
    live: liveOf(c, b.id),
  };
}

// ───────────────────────── bookings ─────────────────────────

/** p: {business_id, from: 'YYYY-MM-DD', to: 'YYYY-MM-DD'} (Riyadh days, inclusive) */
export function own_bookings(c, p) {
  const b = biz(c, p);
  const d1 = date(p.from) ?? today(c);
  const d2 = date(p.to) ?? d1;
  if (d2 < d1 || daysBetween(d1, d2) > 92) err('BAD_INPUT');
  const t1 = iso(at(d1, 0));
  const t2 = iso(at(addDays(d2, 1), 0));
  return {
    from: d1, to: d2,
    bookings: all(c.db, `SELECT * FROM bookings WHERE business_id = ? AND starts_at >= ? AND starts_at < ?
        AND (? OR status <> 'expired') ORDER BY starts_at`, b.id, t1, t2, bool(p.all, false)).map(bookingRow),
    blocks: all(c.db, `SELECT * FROM blocks WHERE business_id = ? AND during_from < ? AND during_to > ?
        ORDER BY during_from`, b.id, t2, t1)
      .map((x) => ({
        id: x.id, section_id: x.section_id, staff_id: x.staff_id, resource_id: x.resource_id,
        starts_at: x.during_from, ends_at: x.during_to, reason: x.reason,
      })),
  };
}

/** Free times as the owner sees them (no notice/horizon/prayer limits), with the free staff. */
export function own_slots(c, p) {
  const b = biz(c, p);
  const sid = uuid(p.service_id);
  needOwns(c, 'services', sid, b.id);
  return {
    slots: slots(c, {
      svc: sid, day: date(p.day), section: uuid(p.section_id), staff: uuid(p.staff_id), qty: int(p.qty, 1),
      loc: txt(p.location) ?? 'shop', ignore: uuid(p.ignore), owner: true,
    }).map((x) => ({ t: iso(x.st), end: iso(x.en), n: x.left, staff_ids: x.staffIds })),
  };
}

/** Walk-ins and phone bookings. force = take it even if nothing is free (staff stays unassigned). */
export function own_booking_create(c, p) {
  const b = biz(c, p);
  const vPhone = phone(txt(p.phone));
  const s = serviceRow(one(c.db, 'SELECT * FROM services WHERE id = ? AND business_id = ?', uuid(p.service_id), b.id));
  if (!s) err('NOT_FOUND');
  needOwns(c, 'staff', uuid(p.staff_id), b.id);
  if ((txt(p.phone) ?? '') !== '' && !vPhone) err('BAD_PHONE');
  const start = instant(p.start);
  const walkin = bool(p.walkin, false);
  const force = bool(p.force, false);
  if (start === null) {
    // No time: nothing can match it (SLOT_TAKEN); forced, Postgres refused the NOT NULL column.
    if (!force) err('SLOT_TAKEN');
    err('BAD_INPUT');
  }
  return onceOnly(c, `own:${b.id}`, p.request_id, () => bookCore(c, s, b, cfg(c, b), start, uuid(p.section_id), uuid(p.staff_id), int(p.qty, 1), txt(p.location) ?? 'shop', {
    name: left(btrim(txt(p.name) ?? ''), 80),
    phone: vPhone,
    note: left(blank(p.note), 500),
    address: txt(p.address),
    lang: txt(p.lang) ?? 'ar',
  }, walkin ? 'walkin' : 'owner', true, force));
}

export function own_booking_status(c, p) {
  const b = biz(c, p);
  const st = txt(p.status);
  // A missing status slips past `not in` in SQL too; the NOT NULL column then refuses it.
  if (st !== null && !['confirmed', 'completed', 'no_show', 'cancelled'].includes(st)) err('BAD_INPUT');
  const id = uuid(p.booking_id);
  const patch = { status: st };
  if (st === 'cancelled') {
    patch.cancelled_at = c.nowIso;
    patch.cancel_reason = left(txt(p.reason), 200) ?? 'owner';
  }
  if (st === 'confirmed') {
    patch.hold_until = null;
    // Bringing a cancelled booking back: its seats may have been sold since (chairs are guarded by a trigger).
    const bk = one(c.db, 'SELECT * FROM bookings WHERE id = ? AND business_id = ?', id, b.id);
    if (bk && bk.resource_id && ['cancelled', 'expired', 'no_show'].includes(bk.status) && bk.ends_at > c.nowIso && !roomFor(c, bk)) {
      err('SLOT_TAKEN');
    }
  }
  let r;
  try {
    r = update(c.db, 'bookings', patch, 'id = ? AND business_id = ?', id, b.id);
  } catch (e) {
    if (isExclusion(e)) err('SLOT_TAKEN');
    throw e;
  }
  if (!Number(r.changes)) err('NOT_FOUND');
  return bookingById(c, id);
}

/** Bulk cancel (spam waves): p: {business_id, booking_ids: [...]} */
export function own_booking_bulk_cancel(c, p) {
  const b = biz(c, p);
  const ids = arrayArg(p.booking_ids).map((x) => uuid(x)).filter((x) => x !== null);
  const r = run(c.db, `UPDATE bookings SET status = 'cancelled', cancelled_at = ?, cancel_reason = 'owner_bulk'
      WHERE business_id = ? AND status IN ('pending_payment','confirmed') AND id IN (SELECT value FROM json_each(?))`,
  c.nowIso, b.id, JSON.stringify(ids));
  return { cancelled: Number(r.changes) };
}

export function own_booking_move(c, p) {
  const b = biz(c, p);
  const start = instant(p.start);
  const want = uuid(p.staff_id);
  const force = bool(p.force, false);
  const bk = one(c.db, 'SELECT * FROM bookings WHERE id = ? AND business_id = ?', uuid(p.booking_id), b.id);
  if (!bk) err('NOT_FOUND');
  needOwns(c, 'staff', want, b.id);
  if (start === null) {
    // No time: nothing can match it (SLOT_TAKEN); forced, Postgres refused the NOT NULL column.
    if (!force) err('SLOT_TAKEN');
    err('BAD_INPUT');
  }
  const day = riyadhDay(start);
  const args = { svc: bk.service_id, section: bk.section_id, staff: want, qty: bk.qty, loc: bk.location, ignore: bk.id, owner: true };
  const cand = [...slots(c, { ...args, day }), ...slots(c, { ...args, day: addDays(day, -1) })].find((x) => x.st === start);
  if (!cand && !force) err('SLOT_TAKEN');

  const ids = cand?.staffIds ?? null;
  let sid;
  if (bk.staff_id == null && bk.resource_id != null) sid = null;
  else if (!ids) sid = force ? null : bk.staff_id;
  else if (want && ids.includes(want)) sid = want;
  else if (bk.staff_id != null && ids.includes(bk.staff_id)) sid = bk.staff_id;
  else sid = ids[0];
  const st = sid ? one(c.db, 'SELECT label_ar, label_en FROM staff WHERE id = ?', sid) : null;
  const len0 = ms(bk.ends_at) - ms(bk.starts_at);
  const tail = ms(bk.busy_to) - ms(bk.ends_at);
  try {
    update(c.db, 'bookings', {
      starts_at: iso(start), ends_at: iso(start + len0), busy_from: iso(start), busy_to: iso(start + len0 + tail),
      staff_id: sid, staff_label_ar: st?.label_ar ?? null, staff_label_en: st?.label_en ?? null,
    }, 'id = ?', bk.id);
  } catch (e) {
    if (isExclusion(e)) err('SLOT_TAKEN');
    throw e;
  }
  return bookingById(c, bk.id);
}

// ───────────────────────── blocks ─────────────────────────

export function own_block_upsert(c, p) {
  const b = biz(c, p);
  const x = obj(p.block);
  let id = uuid(x.id);
  const from = instant(x.starts_at);
  const to = instant(x.ends_at);
  if (from === null || to === null || to <= from || to - from > 120 * DAY) err('BAD_INPUT');
  const sec = uuid(x.section_id);
  const staff = uuid(x.staff_id);
  const res = uuid(x.resource_id);
  needOwns(c, 'sections', sec, b.id);
  needOwns(c, 'staff', staff, b.id);
  needOwns(c, 'resources', res, b.id);
  const row = {
    section_id: sec, staff_id: staff, resource_id: res, during_from: iso(from), during_to: iso(to),
    reason: left(txt(x.reason) ?? '', 120),
  };
  if (id === null) {
    id = newId();
    insert(c.db, 'blocks', { id, business_id: b.id, ...row, created_at: c.nowIso });
  } else if (!Number(update(c.db, 'blocks', row, 'id = ? AND business_id = ?', id, b.id).changes)) {
    err('NOT_FOUND');
  }
  return { id };
}

export function own_block_delete(c, p) {
  const b = biz(c, p);
  const r = run(c.db, 'DELETE FROM blocks WHERE id = ? AND business_id = ?', uuid(p.id), b.id);
  return { ok: Number(r.changes) > 0 };
}

// ───────────────────────── catalogue: live prices ─────────────────────────

export function own_service_upsert(c, p) {
  const b = biz(c, p);
  const x = obj(p.service);
  let id = uuid(x.id);
  const mode = txt(x.mode) ?? 'staff';
  const res = uuid(x.resource_id);
  const loc = txt(x.location) ?? 'shop';
  const limit = intOr(b.entitlements.max_services, 15);
  const active = bool(x.active, true);
  const activeCount = () => val(c.db, 'SELECT count(*) FROM services WHERE business_id = ? AND active = 1', b.id);

  if (btrim((txt(x.name_ar) ?? '') + (txt(x.name_en) ?? '')) === '') err('BAD_NAME');
  if (!['staff', 'capacity'].includes(mode) || (mode === 'capacity' && res === null)) err('BAD_INPUT');
  if (!['shop', 'mobile', 'both'].includes(loc)) err('BAD_INPUT');
  if (loc !== 'shop' && !bool(b.entitlements.home_service, false)) err('FEATURE_OFF');
  needOwns(c, 'resources', res, b.id);
  needOwns(c, 'sections', uuid(x.section_id), b.id);
  needOwns(c, 'categories', uuid(x.category_id), b.id);

  if (id === null) {
    if (activeCount() >= limit) err('LIMIT_SERVICES', { limit });
    id = newId();
    insert(c.db, 'services', { id, business_id: b.id, name_ar: '', name_en: '', created_at: c.nowIso });
  } else if (!owns(c, 'services', id, b.id)) {
    err('NOT_FOUND');
  } else if (active && !val(c.db, 'SELECT active FROM services WHERE id = ?', id) && activeCount() >= limit) {
    // switching an archived service back on counts against the package too
    err('LIMIT_SERVICES', { limit });
  }

  update(c.db, 'services', {
    section_id: uuid(x.section_id),
    category_id: uuid(x.category_id),
    name_ar: left(btrim(txt(x.name_ar) ?? ''), 80),
    name_en: left(btrim(txt(x.name_en) ?? ''), 80),
    desc_ar: left(btrim(txt(x.desc_ar) ?? ''), 300),
    desc_en: left(btrim(txt(x.desc_en) ?? ''), 300),
    duration_min: least(720, greatest(5, int(x.duration_min, 30))),
    buffer_min: least(240, greatest(0, int(x.buffer_min, 0))),
    step_min: least(240, greatest(5, int(x.step_min, 15))),
    mode,
    resource_id: mode === 'capacity' ? res : null,
    max_qty: mode === 'capacity' ? least(50, greatest(1, int(x.max_qty, 1))) : 1,
    per_person: mode === 'capacity' && bool(x.per_person, false),
    price_halalas: greatest(0, int(x.price_halalas, 0)),
    price_from: bool(x.price_from, false),
    location: loc,
    active,
    sort: int(x.sort, 0),
  }, 'id = ?', id);
  return { id };
}

export function own_service_delete(c, p) {
  const b = biz(c, p);
  const id = uuid(p.id);
  if (val(c.db, 'SELECT 1 FROM bookings WHERE service_id = ? AND business_id = ?', id, b.id)) {
    run(c.db, 'UPDATE services SET active = 0 WHERE id = ? AND business_id = ?', id, b.id);
    return { ok: true, archived: true };
  }
  const r = run(c.db, 'DELETE FROM services WHERE id = ? AND business_id = ?', id, b.id);
  return { ok: Number(r.changes) > 0 };
}

export function own_category_upsert(c, p) {
  const b = biz(c, p);
  const x = obj(p.category);
  let id = uuid(x.id);
  const sec = uuid(x.section_id);
  needOwns(c, 'sections', sec, b.id);
  const row = {
    section_id: sec, name_ar: left(txt(x.name_ar) ?? '', 60), name_en: left(txt(x.name_en) ?? '', 60), sort: int(x.sort, 0),
  };
  if (id === null) {
    id = newId();
    insert(c.db, 'categories', { id, business_id: b.id, ...row });
  } else if (!Number(update(c.db, 'categories', row, 'id = ? AND business_id = ?', id, b.id).changes)) {
    err('NOT_FOUND');
  }
  return { id };
}

export function own_category_delete(c, p) {
  const b = biz(c, p);
  const r = run(c.db, 'DELETE FROM categories WHERE id = ? AND business_id = ?', uuid(p.id), b.id);
  return { ok: Number(r.changes) > 0 };
}

export function own_offer_upsert(c, p) {
  const b = biz(c, p);
  const x = obj(p.offer);
  let id = uuid(x.id);
  const kind = txt(x.kind) ?? 'percent';
  const value = greatest(0, int(x.value, 0));
  let svcs = null;
  let days = null;
  if (!['percent', 'amount', 'banner'].includes(kind)) err('BAD_INPUT');
  if (kind === 'percent' && (value < 1 || value > 90)) err('BAD_INPUT');
  if (btrim((txt(x.title_ar) ?? '') + (txt(x.title_en) ?? '')) === '') err('BAD_NAME');
  if (Array.isArray(x.service_ids) && x.service_ids.length > 0) {
    svcs = x.service_ids.map((e) => uuid(e));
    if (svcs.some((u) => !owns(c, 'services', u, b.id) || u === null)) err('NOT_ALLOWED');
  }
  if (Array.isArray(x.weekdays) && x.weekdays.length > 0) {
    // array_agg(distinct …): sorted, no repeats, null when nothing matched
    const ds = [...new Set(x.weekdays.map(txt).filter((e) => e !== null && /^[0-6]$/.test(e)).map(Number))].sort((a, z) => a - z);
    days = ds.length ? ds : null;
  }
  if (id === null) {
    id = newId();
    insert(c.db, 'offers', { id, business_id: b.id, kind, created_at: c.nowIso });
  } else if (!owns(c, 'offers', id, b.id)) {
    err('NOT_FOUND');
  }
  update(c.db, 'offers', {
    kind, value: kind === 'banner' ? 0 : value, service_ids: j(svcs),
    title_ar: left(txt(x.title_ar) ?? '', 80), title_en: left(txt(x.title_en) ?? '', 80),
    starts_at: iso(instant(x.starts_at)), ends_at: iso(instant(x.ends_at)),
    weekdays: j(days), active: bool(x.active, true),
  }, 'id = ?', id);
  return { id };
}

export function own_offer_delete(c, p) {
  const b = biz(c, p);
  const r = run(c.db, 'DELETE FROM offers WHERE id = ? AND business_id = ?', uuid(p.id), b.id);
  return { ok: Number(r.changes) > 0 };
}

// ───────────────────────── hours ─────────────────────────

/** p: {business_id, section_id, hours: [{weekday, open_min, close_min}, …]} replaces that section's week. */
export function own_hours_set(c, p) {
  const b = biz(c, p);
  const sec = uuid(p.section_id);
  if (sec === null || !owns(c, 'sections', sec, b.id)) err('NOT_ALLOWED');
  run(c.db, 'DELETE FROM hours WHERE section_id = ?', sec);
  badInputOnConstraint(() => {
    for (const h0 of arrayArg(p.hours)) {
      const h = obj(h0);
      insert(c.db, 'hours', {
        business_id: b.id, section_id: sec,
        weekday: castInt(h.weekday), open_min: castInt(h.open_min), close_min: castInt(h.close_min),
      });
    }
  });
  return { ok: true };
}

export function own_special_hours_upsert(c, p) {
  const b = biz(c, p);
  const x = obj(p.item);
  let id = uuid(x.id);
  needOwns(c, 'sections', uuid(x.section_id), b.id);
  // coalesce(x -> 'ranges', '[]'): absent is "closed"; a JSON null is not an array
  const ranges = x.ranges === undefined ? [] : x.ranges;
  if (!Array.isArray(ranges)) err('BAD_INPUT');
  for (const r of ranges) {
    const a = castInt(Array.isArray(r) ? r[0] : null);
    const z = castInt(Array.isArray(r) ? r[1] : null);
    // SQL three-valued logic: a comparison with a missing end is never "true"
    if ((a !== null && (a < 0 || a > 1439)) || (a !== null && z !== null && z <= a) || (z !== null && z > 2880)) err('BAD_INPUT');
  }
  badInputOnConstraint(() => {
    if (id === null) {
      id = newId();
      insert(c.db, 'special_hours', { id, business_id: b.id, from_date: date(x.from_date), to_date: date(x.to_date) });
    } else if (!owns(c, 'special_hours', id, b.id)) {
      err('NOT_FOUND');
    }
    update(c.db, 'special_hours', {
      section_id: uuid(x.section_id), from_date: date(x.from_date), to_date: date(x.to_date),
      ranges: j(ranges), label_ar: left(txt(x.label_ar) ?? '', 60), label_en: left(txt(x.label_en) ?? '', 60),
    }, 'id = ?', id);
  });
  return { id };
}

export function own_special_hours_delete(c, p) {
  const b = biz(c, p);
  const r = run(c.db, 'DELETE FROM special_hours WHERE id = ? AND business_id = ?', uuid(p.id), b.id);
  return { ok: Number(r.changes) > 0 };
}

// ───────────────────────── staff & resources ─────────────────────────

export function own_staff_upsert(c, p) {
  const b = biz(c, p);
  const x = obj(p.item);
  let id = uuid(x.id);
  let svcs = null;
  needOwns(c, 'sections', uuid(x.section_id), b.id);
  if (btrim((txt(x.label_ar) ?? '') + (txt(x.label_en) ?? '')) === '') err('BAD_NAME');
  if (Array.isArray(x.services)) {
    // array_agg over an empty array is null: "every service"
    svcs = x.services.length ? x.services.map((e) => uuid(e)) : null;
    if (svcs && svcs.some((u) => u === null || !owns(c, 'services', u, b.id))) err('NOT_ALLOWED');
  }
  if (id === null) {
    id = newId();
    insert(c.db, 'staff', { id, business_id: b.id });
  } else if (!owns(c, 'staff', id, b.id)) {
    err('NOT_FOUND');
  }
  update(c.db, 'staff', {
    section_id: uuid(x.section_id), label_ar: left(txt(x.label_ar) ?? '', 40), label_en: left(txt(x.label_en) ?? '', 40),
    services: j(svcs), active: bool(x.active, true), sort: int(x.sort, 0),
  }, 'id = ?', id);
  return { id };
}

export function own_staff_delete(c, p) {
  const b = biz(c, p);
  const id = uuid(p.id);
  if (val(c.db, 'SELECT 1 FROM bookings WHERE staff_id = ?', id)) {
    run(c.db, 'UPDATE staff SET active = 0 WHERE id = ? AND business_id = ?', id, b.id);
    return { ok: true, archived: true };
  }
  const r = run(c.db, 'DELETE FROM staff WHERE id = ? AND business_id = ?', id, b.id);
  return { ok: Number(r.changes) > 0 };
}

export function own_resource_upsert(c, p) {
  const b = biz(c, p);
  const x = obj(p.item);
  let id = uuid(x.id);
  needOwns(c, 'sections', uuid(x.section_id), b.id);
  if (id === null) {
    id = newId();
    insert(c.db, 'resources', { id, business_id: b.id });
  } else if (!owns(c, 'resources', id, b.id)) {
    err('NOT_FOUND');
  }
  update(c.db, 'resources', {
    section_id: uuid(x.section_id), label_ar: left(txt(x.label_ar) ?? '', 40), label_en: left(txt(x.label_en) ?? '', 40),
    capacity: least(500, greatest(1, int(x.capacity, 1))), active: bool(x.active, true), sort: int(x.sort, 0),
  }, 'id = ?', id);
  return { id };
}

export function own_resource_delete(c, p) {
  const b = biz(c, p);
  const id = uuid(p.id);
  if (val(c.db, 'SELECT 1 FROM services WHERE resource_id = ?', id) || val(c.db, 'SELECT 1 FROM bookings WHERE resource_id = ?', id)) {
    run(c.db, 'UPDATE resources SET active = 0 WHERE id = ? AND business_id = ?', id, b.id);
    return { ok: true, archived: true };
  }
  const r = run(c.db, 'DELETE FROM resources WHERE id = ? AND business_id = ?', id, b.id);
  return { ok: Number(r.changes) > 0 };
}

// ───────────────────────── settings & profile ─────────────────────────
// Owners tune only what Ahmed sold them (entitlements); everything else is ignored.

export function own_settings_update(c, p) {
  const b = biz(c, p);
  const e = obj(b.entitlements);
  const x = obj(p.settings);
  const ch = {};
  if (has(x, 'notice_min')) ch.notice_min = least(2880, greatest(0, int(x.notice_min, 60)));
  if (has(x, 'horizon_days')) ch.horizon_days = least(90, greatest(1, int(x.horizon_days, 30)));
  if (has(x, 'hijri')) ch.hijri = bool(x.hijri, true);
  if (has(x, 'max_per_phone')) ch.max_per_phone = least(10, greatest(1, int(x.max_per_phone, 3)));
  const email = path2(x, 'customer', 'email');
  if (has(x, 'customer') && ['off', 'optional', 'required'].includes(email)) ch.customer = { email };
  if (has(x, 'staff_choice') && bool(e.staff_choice, false)) ch.staff_choice = bool(x.staff_choice, true);
  // A number left out of the patch stays as it was. (On Postgres, greatest() skipped the null, so leaving
  // one out reset it to its floor: saving the home fee wiped the travel time.)
  const clamp = (v, lo, hi) => (v === null ? null : Math.min(hi, Math.max(lo, v)));
  if (has(x, 'prayer') && bool(e.prayer, false)) {
    ch.prayer = stripNulls({
      on: bool(path2(x, 'prayer', 'on')),
      fajr: bool(path2(x, 'prayer', 'fajr')),
      before_min: clamp(int(path2(x, 'prayer', 'before_min'), null), 0, 30),
      after_min: clamp(int(path2(x, 'prayer', 'after_min'), null), 5, 60),
      jumuah_min: clamp(int(path2(x, 'prayer', 'jumuah_min'), null), 15, 120),
    });
  }
  if (has(x, 'payment') && bool(e.payments, false)) {
    const mode = path2(x, 'payment', 'mode');
    const kind = path2(x, 'payment', 'deposit_kind');
    ch.payment = stripNulls({
      mode: ['shop', 'deposit', 'full'].includes(mode) ? mode : null,
      deposit_kind: ['percent', 'amount'].includes(kind) ? kind : null,
      deposit_value: clamp(int(path2(x, 'payment', 'deposit_value'), null), 0, Infinity),
    });
  }
  if (has(x, 'self_manage') && bool(e.self_manage, false)) {
    ch.self_manage = { cutoff_hours: least(72, greatest(0, int(path2(x, 'self_manage', 'cutoff_hours'), 3))) };
  }
  if (has(x, 'home') && bool(e.home_service, false)) {
    ch.home = stripNulls({
      fee_halalas: clamp(int(path2(x, 'home', 'fee_halalas'), null), 0, 100000),
      travel_min: clamp(int(path2(x, 'home', 'travel_min'), null), 0, 180),
    });
  }
  update(c.db, 'businesses', { settings: j(jmerge(b.settings, ch)) }, 'id = ?', b.id);
  const nb = business(c, b.id);
  return { settings: nb.settings, cfg: cfg(c, nb) };
}

export function own_profile_update(c, p) {
  const b = biz(c, p);
  const x = obj(p.profile);
  const vPhone = phone(txt(x.phone));
  if ((txt(x.phone) ?? '') !== '' && !vPhone) err('BAD_PHONE');
  const keep = (k, f) => (has(x, k) ? { [k]: f(txt(x[k])) } : {});
  const trimmed = (n) => (s) => (s === null ? null : left(btrim(s), n));   // btrim(null) is null: NOT NULL refuses it
  const cut = (n) => (s) => left(s, n);
  const cutOrNull = (n) => (s) => (s === null || s === '' ? null : left(s, n));
  update(c.db, 'businesses', {
    ...keep('name_ar', trimmed(80)),
    ...keep('name_en', trimmed(80)),
    ...keep('tagline_ar', cut(140)),
    ...keep('tagline_en', cut(140)),
    ...(has(x, 'phone') ? { phone: vPhone } : {}),
    ...keep('address_ar', cut(200)),
    ...keep('address_en', cut(200)),
    ...keep('maps_url', cutOrNull(300)),
    ...keep('site_url', cutOrNull(300)),
    ...keep('instagram', cutOrNull(60)),
    ...(has(x, 'lat') ? { lat: num(x.lat) } : {}),
    ...(has(x, 'lng') ? { lng: num(x.lng) } : {}),
    updated_at: c.nowIso,                      // the UPDATE runs (and rings the doorbell) even with nothing to change
  }, 'id = ?', b.id);
  return { ok: true };
}

// ───────────────────────── waitlist ─────────────────────────

export function own_waitlist(c, p) {
  const b = biz(c, p);
  return {
    items: all(c.db, `SELECT w.*, s.name_ar AS service_name_ar, s.name_en AS service_name_en
        FROM waitlist w LEFT JOIN services s ON s.id = w.service_id
        WHERE w.business_id = ? AND w.day >= ? AND w.status IN ('waiting','contacted')
        ORDER BY w.day, w.created_at`, b.id, addDays(today(c), -1))
      .map((w) => ({
        id: w.id, service_id: w.service_id, service_name_ar: w.service_name_ar, service_name_en: w.service_name_en,
        day: w.day, part: w.part, qty: w.qty, name: w.name, phone: w.phone, status: w.status, created_at: w.created_at,
      })),
  };
}

export function own_waitlist_update(c, p) {
  const b = biz(c, p);
  const st = txt(p.status);
  // As in SQL, a missing status slips past the check and the NOT NULL column refuses it.
  if (st !== null && !['waiting', 'contacted', 'booked', 'removed'].includes(st)) err('BAD_INPUT');
  const r = update(c.db, 'waitlist', { status: st }, 'id = ? AND business_id = ?', uuid(p.id), b.id);
  return { ok: Number(r.changes) > 0 };
}

// ───────────────────────── billing (care plans) ─────────────────────────

export function own_billing(c, p) {
  const b = biz(c, p);
  return {
    subscription: one(c.db, 'SELECT * FROM subscriptions WHERE business_id = ?', b.id) ?? { status: 'none' },
    plans: all(c.db, 'SELECT * FROM plans ORDER BY sort')
      .map((x) => ({ ...x, yearly_saving_halalas: x.monthly_halalas * 12 - x.yearly_halalas })),
    setup_halalas: b.setup_halalas,
  };
}

/** An owner asks to start, switch or stop a care plan. Ahmed confirms it (adm_plan_set) once paid. */
export function own_plan_request(c, p) {
  const b = biz(c, p);
  const code0 = txt(p.plan_code);
  const code = code0 === 'none' ? null : code0;
  const iv = txt(p.interval) ?? 'monthly';
  if (code !== null && !val(c.db, 'SELECT 1 FROM plans WHERE code = ?', code)) err('BAD_INPUT');
  if (!['monthly', 'yearly'].includes(iv)) err('BAD_INPUT');
  run(c.db, `INSERT INTO subscriptions (business_id, status, updated_at) VALUES (?, 'none', ?)
    ON CONFLICT (business_id) DO NOTHING`, b.id, c.nowIso);
  update(c.db, 'subscriptions', { requested_code: code ?? 'none', requested_interval: iv, requested_at: c.nowIso },
    'business_id = ?', b.id);
  let pl = null;
  let amount = 0;
  if (code !== null) {
    pl = one(c.db, 'SELECT * FROM plans WHERE code = ?', code);
    amount = iv === 'yearly' ? pl.yearly_halalas : pl.monthly_halalas;
  }
  const sar = Math.trunc(amount / 100);   // integer division, as in SQL
  notification(c, {
    kind: 'plan_request',
    title_ar: `طلب تغيير الباقة · ${b.name_ar || b.name_en}`,
    title_en: `Plan change request · ${b.name_en || b.name_ar}`,
    body_ar: (pl?.name_ar ?? 'بدون باقة') + (code === null ? '' : ` · ${sar} ر.س`),
    body_en: (pl?.name_en ?? 'No plan') + (code === null ? '' : ` · ${sar} SAR / ${iv}`),
    url: `/admin/#/businesses/${b.id}`,
    ref_id: b.id,
  });
  return own_billing(c, p);
}

// ───────────────────────── push subscriptions ─────────────────────────

export function own_push_subscribe(c, p) {
  if (!c.uid) err('NOT_ALLOWED');
  const endpoint = txt(p.endpoint) ?? '';
  const keys = obj(p.keys);
  if (!/^https:\/\//.test(endpoint) || txt(keys.p256dh) === null || txt(keys.auth) === null) err('BAD_INPUT');
  run(c.db, `INSERT INTO push_subscriptions (id, user_id, endpoint, keys, lang, ua, created_at, app) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT (endpoint) DO UPDATE SET user_id = excluded.user_id, keys = excluded.keys, lang = excluded.lang, ua = excluded.ua, app = excluded.app`,
  newId(), c.uid, endpoint, j(p.keys), txt(p.lang) === 'en' ? 'en' : 'ar', left(txt(p.ua) ?? '', 200), c.nowIso,
  txt(p.app) === 'manage' ? 'manage' : 'admin');
  return { ok: true };
}

export function own_push_unsubscribe(c, p) {
  const r = run(c.db, 'DELETE FROM push_subscriptions WHERE endpoint = ? AND user_id = ?', txt(p.endpoint), c.uid);
  return { ok: Number(r.changes) > 0 };
}

/**
 * What the server needs to tell a business about one booking: the booking, and the phones of its members that
 * turned alerts on in the owner app. Read when the push is sent, so someone removed from the business hears nothing.
 */
export function svc_owner_alert(c, p) {
  const bk = one(c.db, 'SELECT * FROM bookings WHERE id = ?', uuid(p.booking_id));
  if (!bk) err('NOT_FOUND');
  return {
    booking: bookingRow(bk),
    business: one(c.db, 'SELECT id, slug, name_ar, name_en FROM businesses WHERE id = ?', bk.business_id),
    targets: all(c.db, `SELECT s.endpoint, s.keys, s.lang FROM push_subscriptions s
        JOIN members m ON m.user_id = s.user_id AND m.business_id = ? WHERE s.app = 'manage'`, bk.business_id)
      .map((t) => rowOut('push_subscriptions', t)),
  };
}

/** Fix a customer's details on a booking (typo in the name, a new phone, a note from the call). */
export function own_booking_edit(c, p) {
  const b = biz(c, p);
  const vPhone = phone(txt(p.phone));
  if (has(p, 'phone') && (txt(p.phone) ?? '') !== '' && !vPhone) err('BAD_PHONE');
  const id = uuid(p.booking_id);
  const r = update(c.db, 'bookings', {
    ...(has(p, 'name') ? { name: left(btrim(txt(p.name) ?? ''), 80) } : {}),
    ...(has(p, 'phone') ? { phone: vPhone } : {}),
    ...(has(p, 'email') ? { email: blank(p.email)?.toLowerCase() ?? null } : {}),
    ...(has(p, 'note') ? { note: left(blank(p.note), 500) } : {}),
    updated_at: c.nowIso,                      // the UPDATE runs even with nothing to change, as in SQL
  }, 'id = ? AND business_id = ?', id, b.id);
  if (!Number(r.changes)) err('NOT_FOUND');
  return bookingById(c, id);
}
