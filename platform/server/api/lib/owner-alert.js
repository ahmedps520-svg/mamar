// Mamar API · the push a business's owner gets when a customer books, cancels or moves a booking.
const TITLES = {
  booked: { ar: 'حجز جديد', en: 'New booking' },
  cancelled: { ar: 'أُلغي حجز', en: 'Booking cancelled' },
  moved: { ar: 'تغيّر موعد حجز', en: 'Booking moved' },
};

const when = (iso, ar) => new Date(iso).toLocaleString(ar ? 'ar-EG-u-ca-gregory' : 'en-GB-u-ca-gregory', {
  timeZone: 'Asia/Riyadh', weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit', hour12: true,
});

/** what: 'booked' | 'cancelled' | 'moved' → the JSON payload manage/sw.js shows. */
export function ownerPayload(what, { booking: bk, business: b }, lang) {
  const ar = lang !== 'en';
  const pick = (a, e) => (ar ? a || e : e || a) || '';
  return JSON.stringify({
    title: `${TITLES[what][ar ? 'ar' : 'en']} · ${bk.name || pick('عميل', 'Customer')}`,
    body: [pick(bk.service_name_ar, bk.service_name_en), when(bk.starts_at, ar), pick(bk.staff_label_ar, bk.staff_label_en)]
      .filter(Boolean).join(' · '),
    url: `/manage/?b=${b.id}#/bookings`, tag: `booking-${bk.id}`, lang: ar ? 'ar' : 'en',
  });
}
