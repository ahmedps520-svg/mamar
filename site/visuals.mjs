// Small drawn examples for the services whose real screens belong to a client. Pure HTML; site.css plays them while
// they're on screen (site.js adds .play). Decorative (aria-hidden), apart from the chat's "try it" button.
import { I } from './lib.mjs';

const T = (lang, ar, en) => (lang === 'ar' ? ar : en);

export function visual(kind, lang) {
  return ({ staff, ios, chat, video, care })[kind](lang);
}

// Staff roles, never names: an illustrative attendance board (labelled as an example).
function staff(lang) {
  const rows = [
    [T(lang, 'هـ', 'E'), T(lang, 'مهندس موقع', 'Site engineer'), T(lang, 'المشروع · جدة', 'Project site · Jeddah'), '7:52', 'ok', T(lang, 'حاضر', 'In')],
    [T(lang, 'ش', 'S'), T(lang, 'مشرف تنفيذ', 'Site supervisor'), T(lang, 'المشروع · مكة', 'Project site · Makkah'), '8:21', 'late', T(lang, 'متأخر', 'Late')],
    [T(lang, 'ح', 'A'), T(lang, 'محاسب', 'Accountant'), T(lang, 'المكتب الرئيسي', 'Head office'), '7:58', 'ok', T(lang, 'حاضر', 'In')],
    [T(lang, 'ر', 'P'), T(lang, 'مدير مشروع', 'Project manager'), T(lang, 'المشروع · جدة', 'Project site · Jeddah'), '7:45', 'ok', T(lang, 'حاضر', 'In')],
  ];
  return `<div class="v v-staff" aria-hidden="true">
  <div class="v-staff__hd"><b>${T(lang, 'حضور اليوم', 'Today’s attendance')}</b><small>${T(lang, 'مثال', 'Example')}</small><span class="pill"><i class="live"></i>${T(lang, 'مباشر', 'Live')}</span></div>
  <div class="v-staff__stats">
    <div><small>${T(lang, 'حاضرون', 'In')}</small><b class="ok">38</b></div>
    <div><small>${T(lang, 'متأخرون', 'Late')}</small><b class="late">3</b></div>
    <div><small>${T(lang, 'لم يسجّلوا', 'Not yet')}</small><b>4</b></div>
  </div>
  <ul class="v-staff__list">${rows.map(([av, who, where, t, st, label], i) => `<li style="--i:${i}"><span class="av">${av}</span><span class="who"><b>${who}</b><small>${I.pin}${where}</small></span><span class="t" dir="ltr">${t}</span><span class="st st--${st}">${label}</span></li>`).join('')}</ul>
  <div class="v-staff__toast">${I.check}<span>${T(lang, 'تم تسجيل الحضور · 7:58 ص · بالموقع والصورة', 'Checked in · 7:58 AM · location and photo')}</span></div>
</div>`;
}

// iPhone apps: the store listing (Get → Open), a push notification, a payment. A fictional café, labelled as an example.
function ios(lang) {
  const n = T(lang, 'مقهى الحي', 'Corner Café');
  return `<div class="v v-ios" aria-hidden="true">
  <div class="v-ios__store"><span class="v-ios__icon">${T(lang, 'ح', 'C')}</span><div><b>${n}</b><small>App Store · ${T(lang, 'مثال', 'Example')}</small></div><span class="v-ios__get"><em>${T(lang, 'تحميل', 'GET')}</em><em>${T(lang, 'فتح', 'OPEN')}</em></span></div>
  <div class="v-ios__acct"><span class="av">${T(lang, 'أ', 'A')}</span><div><b>${T(lang, 'مرحباً بعودتك', 'Welcome back')}</b><small>${T(lang, 'حسابك وطلباتك السابقة', 'Your account and past orders')}</small></div></div>
  <div class="v-ios__note"><span class="v-ios__icon sm">${T(lang, 'ح', 'C')}</span><div><b>${n}<small>${T(lang, 'الآن', 'now')}</small></b><span>${T(lang, 'طلبك جاهز للاستلام', 'Your order is ready for pickup')}</span></div></div>
  <div class="v-ios__pay">${I.check}<span>${T(lang, 'تم الدفع داخل التطبيق · 24 ر.س', 'Paid in the app · 24 SAR')}</span></div>
</div>`;
}

function chat(lang) {
  return `<div class="v v-chat">
  <div class="v-chat__hd" aria-hidden="true"><span class="v-chat__av">${I.chat}</span><b>${T(lang, 'مساعد ورد للحلاقة', 'Ward Barbers assistant')}</b><span class="online"><i class="live"></i>${T(lang, 'متصل', 'Online')}</span></div>
  <div class="v-chat__log" aria-hidden="true">
    <p class="b me m1">${T(lang, 'كم سعر قص الشعر؟', 'How much is a haircut?')}</p>
    <div class="slot"><p class="b bot typing t1"><i></i><i></i><i></i></p>
    <p class="b bot m2">${T(lang, 'قص الشعر 60 ر.س ويأخذ 30 دقيقة تقريباً. أبحث لك عن وقت اليوم؟', 'A haircut is 60 SAR and takes about 30 minutes. Shall I find you a time today?')}</p></div>
    <p class="b me m3">${T(lang, 'إيه، بعد المغرب', 'Yes, after Maghrib')}</p>
  </div>
  <button class="v-chat__in" type="button" data-open-chat><span>${T(lang, 'جرّب المساعد الحقيقي…', 'Try the real assistant…')}</span><span class="v-chat__send">${I.send}</span></button>
</div>`;
}

function video(lang) {
  return `<div class="v v-video" aria-hidden="true">
  <div class="v-video__phone">
    <video muted loop playsinline preload="none" poster="/assets/media/ad-booking.webp" data-src="/assets/media/ad-booking.mp4"></video>
    <div class="v-video__rail"><span><svg viewBox="0 0 24 24"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/></svg></span><span>${I.chat}</span><span>${I.send}</span></div>
    <div class="v-video__cap"><b>Mamar</b><span>${T(lang, 'إعلان نظام الحجز', 'Booking system ad')}</span></div>
  </div>
</div>`;
}

function care(lang) {
  const items = T(lang, ['الاستضافة', 'التحديثات', 'الصيانة', 'الدعم المباشر'], ['Hosting', 'Updates', 'Maintenance', 'Live support']);
  return `<div class="v v-care" aria-hidden="true">
  <div class="v-care__hd"><b>${T(lang, 'حالة موقعك', 'Your site')}</b><span class="ok"><i class="live live--ok"></i>${T(lang, 'كل شيء يعمل', 'All running')}</span></div>
  <ul class="v-care__list">${items.map((x, i) => `<li style="--i:${i}"><span class="tick">${I.check}</span>${x}</li>`).join('')}</ul>
  <div class="v-care__up"><span>${T(lang, 'مثال لآخر 30 يوماً', 'Example: last 30 days')}</span><div class="upt">${'<i></i>'.repeat(30)}</div></div>
</div>`;
}
