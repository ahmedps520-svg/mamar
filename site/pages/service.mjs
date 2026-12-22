// One page per service (×2 languages), so each thing Mamar does has its own address on Google.
import { SITE, wa, SERVICES, PROJECTS, PLANS, FAQ, INVTRA, PRICE, BOOKING, nf, plus, startUrl } from '../content.mjs';
import { pick, head, header, footer, scripts, sh, I, SICON, ORG, WEBSITE, homeUrl, serviceUrl, other, workCard } from '../lib.mjs';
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

  const primary = s.slug === 'booking'
    ? `<a class="btn btn--acc btn--lg" href="${startUrl(lang)}">${I.spark}<span>${T('صمّم نظامك واعرف السعر', 'Build yours and see the price')}</span></a><a class="btn btn--ghost btn--lg" href="${ask}" target="_blank" rel="noopener">${I.wa}<span>${T('اسألنا على واتساب', 'Ask us on WhatsApp')}</span></a>`
    : s.slug === 'ai-assistant'
      ? `<button class="btn btn--acc btn--lg" type="button" data-open-chat>${I.spark}<span>${T('جرّب المساعد الآن', 'Try the assistant now')}</span></button><a class="btn btn--ghost btn--lg" href="${ask}" target="_blank" rel="noopener">${I.wa}<span>${T('أبغى واحداً لنشاطي', 'I want one for my business')}</span></a>`
      : `<a class="btn btn--acc btn--lg" href="${ask}" target="_blank" rel="noopener">${I.wa}<span>${T('اسألنا على واتساب', 'Ask us on WhatsApp')}</span></a><a class="btn btn--ghost btn--lg" href="${homeUrl(lang)}#work"><span>${T('شاهد الأعمال', 'See the work')}</span>${I.arrow}</a>`;

  const hero = `<section class="phero">
  <div class="phero__bg" aria-hidden="true"></div>
  <div class="wrap phero__in">
    <div class="phero__txt">
      <nav class="crumbs" aria-label="${T('مسار الصفحة', 'Breadcrumb')}"><a href="${homeUrl(lang)}">${T('ممر', 'Mamar')}</a>${I.chev}<a href="${homeUrl(lang)}#services">${T('الخدمات', 'Services')}</a>${I.chev}<span aria-current="page">${L(s.name)}</span></nav>
      <h1 class="phero__h"><span class="lbl phero__k"><i></i>${L(P.kicker)}</span>${L(P.h1)}</h1>
      <p class="phero__p">${L(P.intro)}</p>
      <div class="hero__cta">${primary}</div>
      ${s.price ? `<p class="phero__price">${I.check}${L(s.price)}${s.priceNote ? L(s.priceNote) : ''}${s.slug === 'booking' ? `<a href="#price">${T('ماذا يشمل؟', 'What’s included?')}</a>` : ''}</p>` : ''}
    </div>
    <div class="phero__vis">${visual(s.visual, lang)}</div>
  </div>
</section>`;

  const features = `<section class="sec">
  <div class="wrap">
    ${sh({ label: T('ما تحصل عليه', 'What you get'), h2: T('كل التفاصيل، بلا مفاجآت.', 'Every detail, no surprises.') })}
    <div class="feats">${P.features.map((f, i) => { const [h, p] = f[lang]; return `<article class="feat rv" style="--d:${(i % 3) * 0.07}s"><span class="feat__n">0${i + 1}</span><h3>${h}</h3><p>${p}</p></article>`; }).join('')}</div>
  </div>
</section>`;

  const pricing = s.slug === 'booking' ? `<section class="sec" id="price"><div class="wrap">
    ${sh({ label: T('السعر', 'Price'), h2: T('ماذا يشمل السعر، <em>وماذا يُضاف.</em>', 'What the price includes, <em>and what’s extra.</em>'), sub: T(`مثال: نظام بلغتين، مع إيقاف وقت الصلاة واختيار الموظف = ${nf(BOOKING.example)} ر.س تأسيساً. والباقة الشهرية اختيارية.`, `For example: both languages, prayer-time pauses and staff choice come to ${nf(BOOKING.example)} SAR setup. The monthly plan is optional.`) })}
    <div class="plans">
      <article class="plan plan--hi rv"><h3>${T('الباقة القياسية', 'Standard package')}</h3>
        <div class="plan__price"><b>${nf(PRICE.base)}</b><span>${T('ر.س تأسيس، مرة واحدة', 'SAR setup, once')}</span></div>
        <ul class="plan__list">${L(BOOKING.included).map((x) => `<li>${I.check}<span>${x}</span></li>`).join('')}</ul>
        <a class="btn btn--acc" href="${startUrl(lang)}">${I.spark}<span>${T('صمّم نظامك واعرف السعر', 'Build yours and see the price')}</span></a></article>
      <article class="plan rv" style="--d:.08s"><h3>${T('إضافات بسعر معلن', 'Add-ons, at listed prices')}</h3>
        <ul class="plan__list plan__list--add">${BOOKING.addons.map((a) => `<li><span>${L(a.label)}</span><b>${plus(a.amount, lang, a.each)}</b></li>`).join('')}</ul></article>
    </div>
  </div></section>` : '';

  const steps = P.steps ? `<section class="sec">
  <div class="wrap">
    ${sh({ label: T('كيف يعمل', 'How it works'), h2: T('من أول رسالة حتى الإطلاق.', 'From the first message to launch.') })}
    <ol class="steps">${P.steps[lang].map(([h, p], i) => `<li class="step rv" style="--d:${i * 0.08}s"><span class="step__n">0${i + 1}</span><h3>${h}</h3><p>${p}</p></li>`).join('')}</ol>
  </div>
</section>` : '';

  /* the proof that fits this service */
  let related = '';
  if (P.related === 'work') {
    const pick6 = [...PROJECTS.filter((p) => !p.concept), ...PROJECTS.filter((p) => p.concept)].slice(0, 6);
    related = `<section class="sec"><div class="wrap">
    ${sh({ label: T('من أعمالنا', 'From our work'), h2: T('لا يتشابه منها اثنان.', 'No two alike.') })}
    <div class="wgrid wgrid--static">${pick6.map((p) => workCard(p, lang)).join('')}</div>
    <p class="more-link rv"><a class="lnk" href="${homeUrl(lang)}#work">${T('كل الأعمال', 'All the work')}${I.arrow}</a></p>
  </div></section>`;
  } else if (P.related === 'demos') {
    const demos = [['barber', T('صالون حلاقة', 'Barbershop'), T('ورد للحلاقة', 'Ward Barbers')], ['carwash', T('مغسلة سيارات', 'Car wash'), T('لمعة لغسيل السيارات', 'Lamaa Car Spa')], ['karting', T('نشاط ترفيهي', 'Activity'), T('سرعة كارتنق', 'Sura Karting')]];
    const hc = PROJECTS.find((p) => p.booking);
    related = `<section class="sec"><div class="wrap">
    ${sh({ label: T('جرّبه بنفسك', 'Try it yourself'), h2: T('ثلاثة عروض، وموقع حقيقي.', 'Three demos, and a real site.'), sub: T('احجز في أي منها كما يفعل عملاؤك. مواقع العرض لأنشطة وهمية.', 'Book on any of them the way your customers would. The demo sites use made-up businesses.') })}
    <div class="bk__demos bk__demos--row">${demos.map(([d, k, n]) => `<a class="demo rv" href="/demo/${d}/"><span class="demo__k">${k}</span><b>${n}</b><span class="demo__go">${T('جرّب العرض', 'Try the demo')}${I.arrow}</span></a>`).join('')}
      <a class="demo demo--real rv" href="${hc.url}" target="_blank" rel="noopener"><span class="demo__k">${T('موقع بنظام الحجز مدمجاً', 'A site with booking built in')}</span><b>${L(hc.title)}</b><span class="demo__go">${T(hc.concept ? 'نموذج تجريبي — زيارة' : 'زيارة الموقع', hc.concept ? 'Concept — visit' : 'Visit the site')}${I.ext}</span></a></div>
  </div></section>`;
  } else if (P.related === 'invtra') {
    related = `<section class="sec"><div class="wrap">
    ${sh({ label: T('مثال حقيقي', 'A real example'), h2: T('إنفيترا: من فكرة إلى منتج يعمل.', 'INVTRA: from an idea to a working product.') })}
    <article class="case rv">
      <figure class="case__img"><img src="/assets/img/invtra.jpg" width="1600" height="1000" loading="lazy" decoding="async" alt="${T('الصفحة الرئيسية لإنفيترا', 'The INVTRA home page')}"></figure>
      <div class="case__body">
        <span class="tag">${T('منتج · دعوات رقمية', 'Product · Digital invitations')}</span>
        <h3>${T('دعوات تُرسل عبر واتساب — ومن يقبل يحصل على رمز QR خاص به عند الباب.', 'Invitations sent over WhatsApp — every guest who accepts gets their own QR code for the door.')}</h3>
        <p class="case__note">${L(INVTRA.note)}</p>
        <dl class="stats"><div><dt>#1</dt><dd>${T('على جوجل عند البحث عن invtra', 'on Google for “invtra”')}</dd></div><div><dt>1</dt><dd>${T('رمز QR خاص لكل مدعو', 'QR code for every guest')}</dd></div><div><dt>0</dt><dd>${T('تطبيقات يحتاج الضيف لتثبيتها', 'apps for guests to install')}</dd></div></dl>
        <p class="case__fine">${T('ترتيب جوجل كما ظهر في السعودية، أكتوبر 2026.', 'Google ranking as seen in Saudi Arabia, October 2026.')}</p>
        <div class="case__links"><a class="lnk" href="https://invtra.store/" target="_blank" rel="noopener">${T('زيارة إنفيترا', 'Visit INVTRA')}${I.ext}</a></div>
      </div>
    </article>
  </div></section>`;
  } else if (P.related === 'try') {
    related = `<section class="sec"><div class="wrap"><div class="tryai rv">
    <div><span class="lbl"><i></i>${T('جرّبه الآن', 'Try it now')}</span><h2>${T('المساعد في زاوية هذه الصفحة <em>هو المنتج نفسه.</em>', 'The assistant in the corner of this page <em>is the product.</em>')}</h2>
    <p>${T('اسأله عن ممر وخدماتنا وأسعارنا، أو حاول إخراجه عن الموضوع. وحين تطلب التحدث مع شخص، سيأخذ رسالتك ويوصلها لنا.', 'Ask it about Mamar, our services and prices — or try to pull it off topic. When you ask for a person, it takes your message and passes it to us.')}</p>
    <button class="btn btn--acc btn--lg" type="button" data-open-chat>${I.spark}<span>${T('افتح المساعد', 'Open the assistant')}</span></button></div>
    <div class="tryai__vis">${visual('chat', lang)}</div>
  </div></div></section>`;
  } else if (P.related === 'video') {
    related = `<section class="sec"><div class="wrap"><div class="tryai rv">
    <div><span class="lbl"><i></i>${T('مثال', 'Example')}</span><h2>${T('إعلان نظام الحجز — <em>كما صنعناه لممر.</em>', 'The booking-system ad — <em>as we made it for Mamar.</em>')}</h2>
    <p>${T('48 ثانية بتعليق صوتي إنجليزي وترجمة على الشاشة، مبنية من شاشات نظام الحجز الحقيقية. شغّله مع الصوت.', '48 seconds with an English voiceover and on-screen captions, built from the real booking-system screens. Play it with sound.')}</p></div>
    <div class="player"><video controls playsinline preload="none" poster="/assets/media/ad-booking.webp" src="/assets/media/ad-booking-full.mp4"></video></div>
  </div></div></section>`;
  } else if (P.related === 'plans') {
    related = `<section class="sec"><div class="wrap">
    ${sh({ label: T('الباقات', 'Plans'), h2: T('باقتان. واختر الشهري أو السنوي.', 'Two plans. Monthly or yearly.'), sub: T('الأسعار بالريال السعودي. الدفع السنوي يوفّر عليك.', 'Prices in Saudi riyals. Paying yearly saves you money.') })}
    <div class="plans">${PLANS.map((p, i) => `<article class="plan rv${i ? ' plan--hi' : ''}" style="--d:${i * 0.08}s"><h3>${L(p.name)}</h3><p>${L(p.desc)}</p>
      <div class="plan__price"><b>${nf(p.monthly)}</b><span>${T('ر.س / شهرياً', 'SAR / month')}</span></div>
      <div class="plan__year">${T(`أو ${nf(p.yearly)} ر.س سنوياً — توفّر ${nf(p.monthly * 12 - p.yearly)} ر.س`, `or ${nf(p.yearly)} SAR a year — save ${nf(p.monthly * 12 - p.yearly)} SAR`)}</div>
      <a class="btn ${i ? 'btn--acc' : 'btn--ghost'}" href="${wa(T(`السلام عليكم، أبغى ${p.name.ar}`, `Hi Mamar, I’d like the ${p.name.en} plan`))}" target="_blank" rel="noopener">${I.wa}<span>${T('اطلبها على واتساب', 'Ask on WhatsApp')}</span></a></article>`).join('')}</div>
  </div></section>`;
  }

  const faq = faqs.length ? `<section class="sec"><div class="wrap faq">
    ${sh({ label: T('أسئلة شائعة', 'FAQ'), h2: T('قبل أن تسأل.', 'Before you ask.') })}
    <div class="faq__list">${faqs.map(([q, a], i) => `<details class="qa rv"${i === 0 ? ' open' : ''}><summary><span>${q}</span><i>${I.plus}</i></summary><p>${a}</p></details>`).join('')}</div>
  </div></section>` : '';

  const others = `<section class="sec sec--tight"><div class="wrap">
    <h2 class="others__h rv">${T('خدمات أخرى', 'Other services')}</h2>
    <div class="others">${SERVICES.filter((o) => o.slug !== s.slug).map((o) => `<a class="other rv" href="${serviceUrl(lang, o.slug)}"><span class="scard__ic">${SICON[o.icon]}</span><span><b>${L(o.name)}</b><small>${L(o.lede)}</small></span>${I.arrow}</a>`).join('')}</div>
  </div></section>`;

  const band = `<section class="sec sec--tight"><div class="wrap"><div class="band rv">
    <h2>${T('جاهز نبدأ؟ <em>رسالة واحدة تكفي.</em>', 'Ready to start? <em>One message is enough.</em>')}</h2>
    <div class="band__go"><a class="btn btn--acc btn--lg" href="${ask}" target="_blank" rel="noopener">${I.wa}<span>${T('راسلنا على واتساب', 'Message us on WhatsApp')}</span></a><small>${T('رسائل واتساب فقط — بلا مكالمات.', 'WhatsApp messages only — no calls.')}</small></div>
  </div></div></section>`;

  return head({ lang, path, alt, title: L(P.title), desc: L(P.desc), og: `/assets/img/og/${s.slug}-${lang}.jpg`, jsonld })
    + header({ lang, path, alt, onHome: false })
    + `\n<main id="main">\n${hero}\n${features}\n${pricing}\n${steps}\n${related}\n${faq}\n${others}\n${band}\n</main>\n`
    + footer({ lang, path, alt, onHome: false }) + scripts();
}
