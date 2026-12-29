// Shared pieces for every page: <head> (SEO), header, footer, floating buttons, the quiz dialog, icons.
import { SITE, WA, WA_SHOW, EMAIL, wa, NAV, SERVICES, PRICE, PLANS, nf, startUrl } from './content.mjs';

export const pick = (lang) => (o) => (o == null ? '' : typeof o === 'string' ? o : o[lang]);
export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export const base = (lang) => (lang === 'en' ? '/en' : '');
export const homeUrl = (lang) => `${base(lang)}/`;
export const serviceUrl = (lang, slug) => `${base(lang)}/services/${slug}/`;
export const other = (lang) => (lang === 'ar' ? 'en' : 'ar');

/* ───────────── icons (24px, stroke = currentColor) ───────────── */
const sv = (d, extra = '') => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true" ${extra}>${d}</svg>`;
export const I = {
  mark: `<svg class="mark" viewBox="0 0 34 34" aria-hidden="true"><path d="M4 30V13a13 13 0 0 1 26 0v17M11 30V13.5a6 6 0 0 1 12 0V30"/></svg>`,
  globe: sv('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>'),
  wa: `<svg class="i i--fill" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5.1-1.3A10 10 0 1 0 12 2zm5.3 14.1c-.2.6-1.2 1.2-1.7 1.2-.5.1-1 .1-3.1-.7a11 11 0 0 1-4.6-4c-.3-.5-1.1-1.7-1.1-3.2s.8-2.2 1.1-2.5a1 1 0 0 1 .8-.3h.5c.2 0 .4 0 .6.5l.8 2c.1.2 0 .4-.1.5l-.4.5c-.1.2-.3.3-.1.6a8 8 0 0 0 3.6 3.1c.3.2.5.1.6 0l.8-.9c.2-.2.3-.2.6-.1l1.9.9c.2.1.4.2.4.3z"/></svg>`,
  arrow: sv('<path d="M5 12h14M13 6l6 6-6 6"/>', 'data-dir'),
  up: sv('<path d="M12 19V5M6 11l6-6 6 6"/>'),
  ext: sv('<path d="M7 17L17 7M9 7h8v8"/>', 'data-dir'),
  check: sv('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  pin: sv('<path d="M12 21s-7-6.1-7-11.5A7 7 0 0 1 19 9.5C19 14.9 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>'),
  spark: sv('<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>'),
  play: sv('<path d="M8 5.5v13l11-6.5z"/>'),
  calendar: sv('<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>'),
  browser: sv('<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M3 9h18M6.5 6.5h.01M9 6.5h.01"/>'),
  layers: sv('<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>'),
  building: sv('<path d="M3 21h18M5 21V5.5A1.5 1.5 0 0 1 6.5 4h7A1.5 1.5 0 0 1 15 5.5V21M15 10h3.5a1.5 1.5 0 0 1 1.5 1.5V21M8.5 8h3M8.5 12h3M8.5 16h3"/>'),
  chat: sv('<path d="M20 12a8 8 0 0 1-11.6 7.1L4 20l1-4.2A8 8 0 1 1 20 12z"/>'),
  phone: sv('<rect x="6.5" y="2.5" width="11" height="19" rx="2.5"/><path d="M10.5 5.5h3M11 18.5h2"/>'),
  shield: sv('<path d="M12 3l7.5 3v5.5c0 4.6-3.2 8.2-7.5 9.5-4.3-1.3-7.5-4.9-7.5-9.5V6z"/><path d="M8.5 12.2l2.4 2.4 4.6-4.6"/>'),
  close: sv('<path d="M6 6l12 12M18 6L6 18"/>'),
  chev: sv('<path d="M9 6l6 6-6 6"/>', 'data-dir'),
  chevBack: sv('<path d="M15 6l-6 6 6 6"/>', 'data-dir'),
  mail: sv('<rect x="2.5" y="4.5" width="19" height="15" rx="2.5"/><path d="M3 7l9 6 9-6"/>'),
  plus: sv('<path d="M12 5v14M5 12h14"/>'),
  send: sv('<path d="M4 12l16-8-6 16-2.5-6.5z"/>', 'data-dir'),
};
export const SICON = { browser: I.browser, calendar: I.calendar, building: I.building, layers: I.layers, phone: I.phone, chat: I.chat, play: I.play, shield: I.shield };

/* ───────────── <head> ───────────── */
// build.mjs swaps this for the Google Fonts links once every page is rendered (see fonts.mjs)
export const FONTS_SLOT = '<!--fonts-->';

export function head({ lang, path, alt, title, desc, og, jsonld, theme = '#FFFFFF' }) {
  const url = SITE + path, altUrl = SITE + alt;
  const arUrl = lang === 'ar' ? url : altUrl, enUrl = lang === 'en' ? url : altUrl;
  return `<!doctype html>
<html lang="${lang}" dir="${lang === 'ar' ? 'rtl' : 'ltr'}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${url}">
<link rel="alternate" hreflang="ar" href="${arUrl}">
<link rel="alternate" hreflang="en" href="${enUrl}">
<link rel="alternate" hreflang="x-default" href="${arUrl}">
<meta name="theme-color" content="${theme}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Mamar · ممر">
<meta property="og:url" content="${url}">
<meta property="og:locale" content="${lang === 'ar' ? 'ar_SA' : 'en_US'}">
<meta property="og:locale:alternate" content="${lang === 'ar' ? 'en_US' : 'ar_SA'}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${SITE}${og}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/assets/img/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/assets/img/apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
${FONTS_SLOT}
<link rel="stylesheet" href="/assets/css/site.css">
<link rel="stylesheet" href="/assets/css/chat.css">
<script type="application/ld+json">${JSON.stringify(jsonld)}</script>
</head>
<body>
<a class="skip" href="#main">${lang === 'ar' ? 'تخطَّ إلى المحتوى' : 'Skip to content'}</a>
`;
}

/* ───────────── structured data ───────────── */
export const ORG = {
  '@type': ['Organization', 'ProfessionalService'], '@id': `${SITE}/#org`,
  name: 'Mamar', alternateName: ['ممر', 'Mamar Studio', 'mamar.site'],
  url: `${SITE}/`, logo: `${SITE}/assets/img/logo-512.png`, image: `${SITE}/assets/img/og/home-ar.jpg`,
  email: EMAIL,
  // WhatsApp messages only (the site says "no calls"), so no telephone here
  contactPoint: { '@type': 'ContactPoint', contactType: 'customer service', url: `https://wa.me/${WA}`, email: EMAIL, availableLanguage: ['ar', 'en'] },
  // only the booking system and the care plans have list prices; everything else is quoted
  priceRange: `Booking setup from ${nf(PRICE.base)} SAR; care from ${nf(Math.min(...PLANS.map((p) => p.monthly)))} SAR a month`,
  description: 'Mamar (ممر) is a studio in Jeddah, Saudi Arabia, for barbershops, salons, car washes and companies: the Mamar Booking system, company websites and in-house systems, and iPhone apps — plus websites, web apps, AI chat assistants, promo videos and monthly care.',
  address: { '@type': 'PostalAddress', addressLocality: 'Jeddah', addressRegion: 'Makkah Province', addressCountry: 'SA' },
  areaServed: [{ '@type': 'City', name: 'Jeddah' }, { '@type': 'Country', name: 'Saudi Arabia' }],
  knowsLanguage: ['ar', 'en'],
  sameAs: ['https://invtra.store/'],
};
export const WEBSITE = { '@type': 'WebSite', '@id': `${SITE}/#website`, url: `${SITE}/`, name: 'Mamar', alternateName: ['ممر', 'mamar.site'], inLanguage: ['ar', 'en'], publisher: { '@id': `${SITE}/#org` } };

/* ───────────── header + mobile menu ───────────── */
const hello = (lang) => wa(lang === 'ar' ? 'السلام عليكم، أبغى أعرف أكثر عن ممر.' : 'Hi Mamar, I’d like to know more.');
const logo = (lang) => `<a class="logo" href="${homeUrl(lang)}" aria-label="${lang === 'ar' ? 'ممر، الصفحة الرئيسية' : 'Mamar, home'}">${I.mark}<span>${lang === 'ar' ? 'ممر' : 'mamar'}</span></a>`;
const langLink = (lang, alt) => `<a class="lang" href="${alt}" hreflang="${other(lang)}" lang="${other(lang)}" data-lang="${other(lang)}">${lang === 'ar' ? 'English' : 'العربية'}</a>`;

export function header({ lang, alt, onHome }) {
  const L = pick(lang), h = onHome ? '' : homeUrl(lang);
  const ar = lang === 'ar';
  return `<header class="hd${onHome ? ' hd--or' : ''}" id="hd">
  <div class="wrap hd__in">
    ${logo(lang)}
    <nav class="hd__nav" aria-label="${ar ? 'القائمة' : 'Main'}">${NAV.map((n) => `<a href="${h}#${n.id}">${L(n)}</a>`).join('')}</nav>
    ${langLink(lang, alt)}
    <a class="btn btn--acc btn--sm" href="${hello(lang)}" target="_blank" rel="noopener">${I.wa}<span>${ar ? 'واتساب' : 'WhatsApp'}</span></a>
    <button class="burg" type="button" id="burg" aria-label="${ar ? 'القائمة' : 'Menu'}" aria-expanded="false" aria-controls="menu"><i></i><i></i></button>
  </div>
</header>
<div class="menu" id="menu" hidden>
  <nav class="menu__nav" aria-label="${ar ? 'القائمة' : 'Menu'}">${NAV.map((n) => `<a href="${h}#${n.id}">${L(n)}</a>`).join('')}</nav>
  <div class="menu__svc">${SERVICES.map((s) => `<a href="${serviceUrl(lang, s.slug)}">${L(s.name)}</a>`).join('')}</div>
</div>`;
}

/* ───────────── footer ───────────── */
export function footer({ lang, alt }) {
  const L = pick(lang), ar = lang === 'ar';
  return `<footer class="ft">
  <div class="wrap ft__in">
    <div class="ft__brand">${logo(lang)}<p>${ar ? 'ممر استوديو صغير في جدة يبني المواقع وأنظمة الحجز وتطبيقات الآيفون.' : 'Mamar is a small studio in Jeddah that builds websites, booking systems and iPhone apps.'}</p></div>
    <nav class="ft__svc" aria-label="${ar ? 'الخدمات' : 'Services'}">${SERVICES.map((s) => `<a href="${serviceUrl(lang, s.slug)}">${L(s.name)}</a>`).join('')}<a href="${startUrl(lang)}">${ar ? 'احسب سعر نظام الحجز' : 'Price a booking system'}</a></nav>
    <div class="ft__c">
      <a href="${hello(lang)}" target="_blank" rel="noopener" dir="ltr">${WA_SHOW}</a>
      <a href="mailto:${EMAIL}">${EMAIL}</a>
      <span>${ar ? 'رسائل واتساب فقط، بلا مكالمات.' : 'WhatsApp messages only, no calls.'}</span>
    </div>
  </div>
  <div class="wrap ft__base"><span>© <span data-year>2026</span> ${ar ? 'ممر، جدة' : 'Mamar, Jeddah'}</span>${langLink(lang, alt)}</div>
</footer>`;
}

/* ───────────── the quiz (one dialog, filled by site.js) ───────────── */
export function quizDialog({ lang, data }) {
  return `<dialog class="quiz" id="quiz" aria-labelledby="quizTitle">
  <div class="quiz__card">
    <div class="quiz__hd">
      <b id="quizTitle">${lang === 'ar' ? 'من أين تبدأ؟' : 'Where to start'}</b>
      <button class="ibtn" type="button" data-quiz-close aria-label="${lang === 'ar' ? 'إغلاق' : 'Close'}">${I.close}</button>
    </div>
    <div class="quiz__bar"><i id="quizBar"></i></div>
    <div class="quiz__body" id="quizBody" aria-live="polite"></div>
  </div>
</dialog>
<script type="application/json" id="quizData">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;
}

export const scripts = () => `<script src="/assets/js/site.js" defer></script>
<script type="module" src="/assets/js/chat.js"></script>
</body>
</html>
`;

/* ───────────── the arcade (websites page): real sites standing in a row of arches, one open at a time ───────────── */
// Works without JavaScript (the first arch is open and every arch is a link); site.js opens them on hover, focus and tap.
export function arcade(lang, items, open = 0) {
  const L = pick(lang), ar = lang === 'ar';
  return `<div class="arcade" data-arcade>
  <div class="arcade__row">${items.map((p, i) => `<a class="arch${i === open ? ' on' : ''}" style="--i:${i}" href="${p.url}" target="_blank" rel="noopener" aria-label="${esc([L(p.title), L(p.type), L(p.label)].join(ar ? '، ' : ', '))}"><img src="/assets/img/work/${p.img}-arch.webp" width="1000" height="820" style="--fx:${p.fx}" alt="" ${i === open ? 'fetchpriority="high"' : ''} decoding="async"></a>`).join('')}</div>
  <div class="arcade__caps">${items.map((p, i) => `<p class="${i === open ? 'on' : ''}"${i === open ? '' : ' aria-hidden="true"'}><b>${L(p.title)}</b><span>${L(p.label)}</span><span class="note">${L(p.note)}</span></p>`).join('')}</div>
</div>`;
}

/* ───────────── two real screens of Mamar Booking: the customer's side and the owner's ───────────── */
export function phones(lang) {
  const ar = lang === 'ar';
  return `<div class="phones">
  <figure><img src="/assets/img/app/book-${lang}.webp" width="600" height="1298" loading="lazy" decoding="async" alt="${ar ? 'شاشة العميل: اختيار اليوم والوقت، والحجز متوقف وقت المغرب' : 'The customer’s screen: picking a day and time, with a pause at Maghrib'}"><figcaption>${ar ? 'ما يراه عميلك' : 'What your customer sees'}</figcaption></figure>
  <figure><img src="/assets/img/app/owner-${lang}.webp" width="600" height="1298" loading="lazy" decoding="async" alt="${ar ? 'تطبيق المالك: حجوزات المساء على ثلاثة كراسي' : 'The owner app: the evening’s bookings across three chairs'}"><figcaption>${ar ? 'ما تراه أنت' : 'What you see'}</figcaption></figure>
</div>`;
}

export const demoLinks = (lang) => {
  const T = (a, e) => (lang === 'ar' ? a : e);
  return [['barber', T('صالون حلاقة', 'Barbershop')], ['carwash', T('مغسلة سيارات', 'Car wash')], ['karting', T('حلبة كارتنق', 'Karting track')]]
    .map(([d, n]) => `<a href="/demo/${d}/">${n}${I.arrow}</a>`).join('');
};

export const faqList = (items) => `<div class="qas">${items.map(([q, a]) => `<details class="qa"><summary><span>${q}</span><i aria-hidden="true"></i></summary><p>${a}</p></details>`).join('')}</div>`;
export const stepList = (steps) => `<ol class="steps">${steps.map(([h, p]) => `<li><h3>${h}</h3><p>${p}</p></li>`).join('')}</ol>`;
