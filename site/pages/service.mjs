// One page per service (×2 languages), so each thing Mamar does has its own address on Google.
import { SITE, wa, SERVICES, PLANS, FAQ, INVTRA, WORK, PRICE, BOOKING, nf, plus, startUrl } from '../content.mjs';
import { pick, head, header, footer, scripts, arcade, phones, demoLinks, faqList, stepList, I, ORG, WEBSITE, homeUrl, serviceUrl, other } from '../lib.mjs';
import { visual } from '../visuals.mjs';

export function service(lang, s) {
  const L = pick(lang), ar = lang === 'ar', T = (a, e) => (ar ? a : e), P = s.page;
  const path = serviceUrl(lang, s.slug), alt = serviceUrl(other(lang), s.slug);
  const ask = wa(T(`السلام عليكم، أبغى أعرف أكثر عن: ${s.name.ar}`, `Hi Mamar, I’d like to know more about: ${s.name.en}`));
  const faqs = (P.faq || []).map((k) => FAQ[k][lang]);

  const jsonld = { '@context': 'https://schema.org', '@graph': [
    { '@id': `${SITE}/#org`, '@type': ORG['@type'], name: ORG.name, url: ORG.url },
    WEBSITE,
    { '@type': 'Service', '@id': SITE + path + '#service', name: L(s.name), alternateName: s.name[other(lang)], serviceType: s.name.en,
      description: L(P.desc), url: SITE + path, provider: { '@id': `${SITE}/#org` },
      areaServed: [{ '@type': 'City', name: 'Jeddah' }, { '@type': 'Country', name: 'Saudi Arabia' }], availableLanguage: ['ar', 'en'],
      ...(s.slug === 'booking' ? { offers: { '@type': 'Offer', priceCurrency: 'SAR', price: String(PRICE.base), description: 'Setup, Standard package (one language; add-ons priced separately)' } } : {}),
      ...(s.slug === 'care' ? { offers: PLANS.map((p) => ({ '@type': 'Offer', name: p.name.en, priceCurrency: 'SAR', price: String(p.monthly), priceSpecification: { '@type': 'UnitPriceSpecification', price: String(p.monthly), priceCurrency: 'SAR', unitCode: 'MON' } })) } : {}) },
    { '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: T('ممر', 'Mamar'), item: SITE + homeUrl(lang) },
      { '@type': 'ListItem', position: 2, name: T('الخدمات', 'Services'), item: SITE + homeUrl(lang) + '#services' },
      { '@type': 'ListItem', position: 3, name: L(s.name), item: SITE + path } ] },
    ...(faqs.length ? [{ '@type': 'FAQPage', mainEntity: faqs.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) }] : []),
  ] };

  const askBtn = (cls, t) => `<a class="${cls}" href="${ask}" target="_blank" rel="noopener">${cls.startsWith('btn') ? I.wa : ''}<span>${t}</span></a>`;
  const acts = s.slug === 'booking'
    ? `<a class="btn btn--acc" href="${startUrl(lang)}"><span>${T('صمّم نظامك واعرف السعر', 'Build yours and see the price')}</span>${I.arrow}</a>${askBtn('lnk', T('اسألنا على واتساب', 'Ask us on WhatsApp'))}`
    : s.slug === 'ai-assistant'
      ? `<button class="btn btn--acc" type="button" data-open-chat><span>${T('جرّب المساعد الآن', 'Try the assistant now')}</span></button>${askBtn('lnk', T('أبغى واحداً لنشاطي', 'I want one for my business'))}`
      : `${askBtn('btn btn--acc', T('اسألنا على واتساب', 'Ask us on WhatsApp'))}<a class="lnk" href="${homeUrl(lang)}#work">${T('شاهد الأعمال', 'See the work')}</a>`;

  // Real screens where we have them; a small drawn example (labelled as one) where the real thing belongs to a client.
  const wide = s.slug === 'websites';
  const vis = wide ? arcade(lang, WORK)
    : s.slug === 'booking' ? phones(lang)
      : s.slug === 'companies' ? `<a class="door door--wide" href="${WORK[0].url}" target="_blank" rel="noopener"><img src="/assets/img/work/uslub-arch.webp" width="1000" height="820" alt="${T('موقع أسلوب العمران للاستشارات الهندسية', 'The Uslub Al-Umran engineering consultancy site')}"></a>`
      : s.slug === 'web-apps' ? `<a class="door" href="${INVTRA.url}" target="_blank" rel="noopener"><img src="/assets/img/invtra-phone.webp" width="960" height="1200" alt="${T('دعوة زفاف من إنفيترا داخل محادثة واتساب', 'An INVTRA wedding invitation inside a WhatsApp chat')}"></a>`
        : visual(s.visual, lang);

  const hero = `<section class="ph${wide ? ' ph--wide' : ''} wrap">
  <div class="ph__txt">
    <h1><span class="ph__k">${L(P.kicker)}</span> ${L(P.h1)}</h1>
    <div class="ph__side"><p>${L(P.intro)}</p>
    <div class="acts">${acts}</div>
    ${s.price ? `<p class="ph__price">${L(s.price)}${s.priceNote ? L(s.priceNote) : ''}${s.slug === 'booking' ? `. <a class="lnk" href="#price">${T('ماذا يشمل؟', 'What’s included?')}</a>` : ''}</p>` : ''}</div>
  </div>
  <div class="ph__vis ph__vis--${s.visual}">${vis}</div>
</section>`;

  const features = `<section class="sec wrap split">
  <div class="split__h"><h2>${T('ما تحصل عليه', 'What you get')}</h2></div>
  <dl class="feats">${P.features.map((f) => { const [h, p] = f[lang]; return `<div><dt>${h}</dt><dd>${p}</dd></div>`; }).join('')}</dl>
</section>`;

  const pricing = s.slug === 'booking' ? `<section class="sec wrap split" id="price">
  <div class="split__h"><h2>${T('السعر', 'Price')}</h2><p>${T(`نظام بلغتين مع إيقاف وقت الصلاة واختيار الموظف يكلّف ${nf(BOOKING.example)} ر.س تأسيساً. والباقة الشهرية اختيارية.`, `A system in both languages, with prayer-time pauses and staff choice, costs ${nf(BOOKING.example)} SAR to set up. The monthly plan is optional.`)}</p></div>
  <div class="price">
    <div><h3>${T('التأسيس', 'Setup')} <b>${nf(PRICE.base)} ${T('ر.س', 'SAR')}</b></h3><ul>${L(BOOKING.included).map((x) => `<li>${x}</li>`).join('')}</ul></div>
    <div><h3>${T('إضافات', 'Add-ons')}</h3><table>${BOOKING.addons.map((x) => `<tr><td>${L(x.label)}</td><td>${plus(x.amount, lang, x.each)}</td></tr>`).join('')}</table></div>
  </div>
</section>` : '';

  const steps = P.steps ? `<section class="sec wrap"><h2>${T('كيف نعمل', 'How it goes')}</h2>${stepList(P.steps[lang])}</section>` : '';

  /* the proof that fits this service */
  let related = '';
  if (P.related === 'demos') {
    related = `<section class="sec wrap split"><div class="split__h"><h2>${T('جرّبه بنفسك', 'Try it yourself')}</h2><p>${T('احجز كما يفعل عملاؤك. الأنشطة في هذه العروض وهمية.', 'Book the way your customers would. The businesses in these demos are made up.')}</p></div><div class="demos">${demoLinks(lang)}</div></section>`;
  } else if (P.related === 'invtra') {
    related = `<section class="sec wrap split"><div class="split__h"><h2>${T('مثال: إنفيترا', 'An example: INVTRA')}</h2></div><div class="prose">
    <p>${T('يصمّم صاحب المناسبة دعوته، وتصل إلى كل مدعو عبر منصة واتساب للأعمال الرسمية. ومن يقبل ينال دعوته ورمز QR خاصاً به يُمسح عند الباب. والعربية والإنجليزية متساويتان، حتى في اختيار الأرقام العربية أو اللاتينية في التواريخ.', 'A host builds an invitation and sends it to every guest over the official WhatsApp Business Platform. Each guest who accepts gets their own invitation and QR code, scanned at the door. Arabic and English are equal, down to whether dates use Arabic or Latin numerals.')}</p>
    <p>${T('وهو أول نتيجة على جوجل في السعودية عند البحث عن invtra (أكتوبر 2026).', 'It’s the first Google result in Saudi Arabia for “invtra” (October 2026).')}</p>
    <a class="lnk" href="${INVTRA.url}" target="_blank" rel="noopener">${T('زيارة إنفيترا', 'Visit INVTRA')}</a></div></section>`;
  } else if (P.related === 'video') {
    related = `<section class="sec wrap split"><div class="split__h"><h2>${T('إعلان صنعناه لنظام الحجز', 'An ad we made for the booking system')}</h2><p>${T('48 ثانية، بتعليق صوتي إنجليزي وترجمة على الشاشة. شغّله مع الصوت.', '48 seconds, with an English voiceover and on-screen captions. Play it with sound.')}</p></div>
    <div class="player"><video controls playsinline preload="none" poster="/assets/media/ad-booking.webp" src="/assets/media/ad-booking-full.mp4"></video></div></section>`;
  } else if (P.related === 'plans') {
    related = `<section class="sec wrap split"><div class="split__h"><h2>${T('الباقات', 'Plans')}</h2><p>${T('الأسعار بالريال السعودي، والدفع السنوي أوفر.', 'Prices are in Saudi riyals. Paying yearly costs less.')}</p></div>
    <div class="price">${PLANS.map((p) => `<div><h3>${L(p.name)} <b>${nf(p.monthly)} ${T('ر.س شهرياً', 'SAR a month')}</b></h3><p>${L(p.desc)}</p>
      <p>${T(`أو ${nf(p.yearly)} ر.س سنوياً، فتوفّر ${nf(p.monthly * 12 - p.yearly)} ر.س.`, `Or ${nf(p.yearly)} SAR a year, which saves ${nf(p.monthly * 12 - p.yearly)} SAR.`)}</p>
      <a class="lnk" href="${wa(T(`السلام عليكم، أبغى ${p.name.ar}`, `Hi Mamar, I’d like the ${p.name.en} plan`))}" target="_blank" rel="noopener">${T('اطلبها على واتساب', 'Ask for it on WhatsApp')}</a></div>`).join('')}</div></section>`;
  }

  const faq = faqs.length ? `<section class="sec wrap split"><div class="split__h"><h2>${T('أسئلة تتكرر', 'Common questions')}</h2></div>${faqList(faqs)}</section>` : '';

  const others = `<section class="sec wrap split"><div class="split__h"><h2>${T('ما نبنيه أيضاً', 'What else we build')}</h2></div>
  <ul class="svc svc--sm">${SERVICES.filter((o) => o.slug !== s.slug).map((o) => `<li><a href="${serviceUrl(lang, o.slug)}"><h3>${L(o.name)}</h3><p>${L(o.lede)}</p><span class="svc__e">${I.arrow}</span></a></li>`).join('')}</ul></section>`;

  const contact = `<section class="ct"><div class="wrap ct__in ct__in--one"><h2>${T('جاهز نبدأ؟ رسالة واحدة تكفي.', 'Ready to start? One message is enough.')}</h2>${askBtn('btn btn--acc', T('راسلنا على واتساب', 'Message us on WhatsApp'))}</div></section>`;

  return head({ lang, path, alt, title: L(P.title), desc: L(P.desc), og: `/assets/img/og/${s.slug}-${lang}.jpg`, jsonld })
    + header({ lang, path, alt, onHome: false })
    + `\n<main id="main">\n${[hero, features, pricing, steps, related, faq, others, contact].filter(Boolean).join('\n')}\n</main>\n`
    + footer({ lang, path, alt }) + scripts();
}
