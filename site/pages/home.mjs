// The homepage, rendered once per language by site/build.mjs.
import { SITE, WA, wa, SERVICES, WORK, REVIEWS, FAQ, HOME_FAQ, QUIZ, WA_SHOW, EMAIL, PRICE, nf, plus, startUrl } from '../content.mjs';
import { pick, esc, head, header, footer, quizDialog, scripts, demoLinks, faqList, stepList, I, SICON, ORG, WEBSITE, homeUrl, serviceUrl, other } from '../lib.mjs';

export function home(lang) {
  const L = pick(lang), ar = lang === 'ar';
  const path = homeUrl(lang), alt = homeUrl(other(lang));
  const T = (a, e) => (ar ? a : e);
  const start = wa(T('السلام عليكم، عندي نشاط وأبغى أبدأ مشروع مع ممر.', 'Hi Mamar, I have a business and I’d like to start a project.'));

  const faqItems = HOME_FAQ.map((k) => FAQ[k][lang]);
  const jsonld = { '@context': 'https://schema.org', '@graph': [
    { ...ORG, hasOfferCatalog: { '@type': 'OfferCatalog', name: 'Mamar services', itemListElement: SERVICES.map((s) => ({ '@type': 'Offer', itemOffered: { '@type': 'Service', name: s.name.en, alternateName: s.name.ar, url: SITE + serviceUrl(lang, s.slug) } })) } },
    WEBSITE,
    { '@type': 'WebPage', '@id': SITE + path + '#page', url: SITE + path, inLanguage: lang, isPartOf: { '@id': `${SITE}/#website` }, about: { '@id': `${SITE}/#org` },
      name: T('ممر: نظام حجز ومواقع للشركات وتطبيقات آيفون في جدة', 'Mamar: booking systems, company websites and iPhone apps in Jeddah') },
    { '@type': 'FAQPage', mainEntity: faqItems.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) },
  ] };

  const quizData = {
    lang, wa: WA, start: startUrl(lang),
    q: QUIZ.map((x) => ({ q: x.q[lang], key: x.key, opts: x.opts.map((o) => ({ t: o[lang], s: o.s })) })),
    services: Object.fromEntries(SERVICES.map((s) => [s.slug, { name: s.name[lang], lede: s.lede[lang], url: serviceUrl(lang, s.slug), svg: SICON[s.icon] }])),
    t: ar ? { of: 'من', back: 'رجوع', result: 'نقترح أن تبدأ بـ', then: 'ثم أضف', send: 'أرسل النتيجة على واتساب', more: 'اعرف أكثر', build: 'احسب سعر نظامك', again: 'أعد الأسئلة',
      msg: 'السلام عليكم، جاوبت على أسئلة ممر:', k: { kind: 'نشاطي', pain: 'التحدي', site: 'الموقع الحالي', goal: 'أبغى أولاً' }, rec: 'النتيجة' }
      : { of: 'of', back: 'Back', result: 'We’d start with', then: 'Then add', send: 'Send this on WhatsApp', more: 'Learn more', build: 'Price your system', again: 'Start again',
      msg: 'Hi Mamar, I answered your questions:', k: { kind: 'Business', pain: 'Challenge', site: 'Current site', goal: 'First goal' }, rec: 'Result' },
  };

  // The real booking system, working on the page (the demo barbershop), beside the owner's list the booking lands in.
  const today = ar
    ? [['٤:٠٠ م', 'فهد', 'قص الشعر'], ['٥:١٥ م', 'سلطان', 'قص الشعر واللحية'], ['٧:٣٠ م', 'ماجد', 'تحديد اللحية']]
    : [['4:00 PM', 'Fahad', 'Haircut'], ['5:15 PM', 'Sultan', 'Haircut and beard'], ['7:30 PM', 'Majed', 'Beard shape-up']];
  const hero = `<section class="or" id="top">
  <div class="wrap or__in">
    <div class="or__txt">
      <h1>${T('مواقع وأنظمة حجز وتطبيقات آيفون، تُصنع في جدة.', 'Websites, booking systems and iPhone apps, made in Jeddah.')}</h1>
      <p>${T('هذا نظام الحجز نفسه، وليس صورة. احجز موعداً تجريبياً وشاهد أين يصل.', 'This is the booking system itself, not a picture. Make a test booking and watch where it lands.')}</p>
      <div class="acts"><a class="btn btn--ink" href="${start}" target="_blank" rel="noopener">${I.wa}<span>${T('ابدأ برسالة', 'Start with a message')}</span></a><a class="lnk" href="#booking">${T(`نظام الحجز من ${nf(PRICE.base)} ر.س`, `Booking from ${nf(PRICE.base)} SAR`)}</a></div>
    </div>
    <div class="or__duo" data-live>
      <figure class="or__c"><div class="or__door"><iframe title="${T('تجربة حجز في صالون حلاقة وهمي', 'A test booking at a made-up barbershop')}" src="/book/?b=ward-barber&amp;embed=1&amp;inline=1&amp;lang=${lang}"></iframe></div><figcaption>${T('جوال عميلك', 'Your customer’s phone')}</figcaption></figure>
      <figure class="or__o"><div class="or__door"><b>${T('حجوزاتك', 'Your bookings')}</b><ul aria-live="polite" data-new="${T('حجز جديد', 'New booking')}">${today.map(([t, n, s]) => `<li><time>${t}</time><span>${n}<small>${s}</small></span></li>`).join('')}</ul></div><figcaption>${T('جوالك أنت', 'Your phone')}</figcaption></figure>
      <svg class="or__fly" aria-hidden="true"><path/><circle r="11"/></svg>
    </div>
  </div>
</section>`;

  // Each site rises over the last one through an arch that flattens as it arrives (site.js drives --r; without it the sheets just stack).
  const work = `<section class="stk" id="work" aria-label="${T('أعمالنا', 'Our work')}">
  ${WORK.map((w) => `<article class="sh"><a class="sh__in" href="${w.url}" target="_blank" rel="noopener" style="background:${w.bg}">
    <picture><source media="(max-width:760px)" srcset="/assets/img/work/${w.img}-p.webp"><img src="/assets/img/work/${w.img}-w.webp" width="1800" height="1136" loading="lazy" decoding="async" alt=""></picture>
    <div class="sh__cap"><h2>${L(w.title)}</h2><small>${L(w.label)}</small><p>${L(w.note)}</p>${I.ext}</div></a></article>`).join('\n  ')}
</section>`;

  const services = `<section class="sec wrap" id="services">
  <div class="svc__h"><h2>${T('ما نبنيه', 'What we build')}</h2>
    <p>${T('لست متأكداً مما تحتاجه؟', 'Not sure what you need?')} <button class="txtbtn" type="button" data-quiz-start>${T('جاوب على أربعة أسئلة', 'Answer four questions')}</button></p></div>
  <ul class="svc svc--big">${SERVICES.map((s) => `<li><a href="${serviceUrl(lang, s.slug)}"><h3>${L(s.name)}</h3><p>${L(s.lede)}</p><span class="svc__e">${s.price ? L(s.price) : ''}${I.arrow}</span></a></li>`).join('')}</ul>
</section>`;

  // The calculator: the real price sheet's lines, added up by site.js. Lines without a listed price are left out.
  const lines = [['langs', T('العربية والإنجليزية معاً', 'Arabic and English together')], ['prayer', T('إيقاف الحجز وقت الصلاة', 'Pause bookings at prayer times')],
    ['staff', T('العميل يختار الموظف', 'Customers choose the staff member')], ['look', T('بألوانك وخطك وشعارك', 'Your colours, font and logo')]].filter(([k]) => PRICE[k]);
  const pre = ['langs', 'prayer'].filter((k) => PRICE[k]);
  const total = PRICE.base + pre.reduce((n, k) => n + PRICE[k], 0);
  const booking = `<section class="bk" id="booking">
  <div class="wrap bk__in">
    <div class="bk__txt">
      <h2>${T('نظام حجز لنشاطك، وسعره أمامك.', 'A booking system for your business, with the price in front of you.')}</h2>
      <p>${T('يحجز العميل من موقعك أو إنستغرام أو خرائط جوجل، ويصلك الحجز على جوالك. لا يُحجز الوقت نفسه مرتين.', 'Customers book from your site, Instagram or Google Maps, and it lands on your phone. The same slot is never booked twice.')}</p>
      <div class="bk__try"><span>${T('جرّبه داخل موقع كامل:', 'Try it inside a full site:')}</span>${demoLinks(lang)}</div>
    </div>
    <form class="calc" data-calc data-base="${PRICE.base}">
      <div class="calc__l"><span>${T('التأسيس، ويشمل تطبيق المالك ورابطك الخاص', 'Setup, with the owner app and your own link')}</span><b>${nf(PRICE.base)}</b></div>
      ${lines.map(([k, t]) => `<label class="calc__l"><input type="checkbox" value="${PRICE[k]}"${pre.includes(k) ? ' checked' : ''}><i aria-hidden="true">${I.check}</i><span>${t}</span><b dir="ltr">${plus(PRICE[k], lang).replace(/ ?(ر\.س|SAR)/, '')}</b></label>`).join('\n      ')}
      <div class="calc__t"><span>${T('الإجمالي، مرة واحدة', 'Total, paid once')}</span><output><b data-total>${nf(total)}</b> ${T('ر.س', 'SAR')}</output></div>
      <a class="btn btn--acc" href="${startUrl(lang)}"><span>${T('صمّم نظامك بالتفصيل', 'Build yours in detail')}</span>${I.arrow}</a>
    </form>
  </div>
</section>`;

  const reviews = REVIEWS.length ? `<section class="sec wrap" id="reviews">
  <h2>${T('ماذا يقول عملاؤنا', 'What clients say')}</h2>
  <div class="revs">${REVIEWS.map((r) => `<figure><blockquote>${esc(L(r.text))}</blockquote><figcaption><b>${esc(L(r.name))}</b>${r.role ? `<span>${esc(L(r.role))}</span>` : ''}</figcaption></figure>`).join('')}</div>
</section>` : '';

  const process = `<section class="sec wrap" id="process">
  <h2>${T('كيف نعمل', 'How it goes')}</h2>
  ${stepList([
    [T('نسأل', 'We ask'), T('ماذا تقدّم، ومن يأتيك، وماذا تريد من الموقع. أسئلة كثيرة في البداية توفّر إعادة البناء لاحقاً.', 'What you sell, who walks in, and what the site should do for you. Lots of questions early saves a rebuild later.')],
    [T('نصمّم', 'We design'), T('نبدأ من لوحتك وألوانك ومكانك، وترى الشكل قبل أن نكتب الكود.', 'We start from your sign, your colours and your space. You see the look before we write the code.')],
    [T('نبني ونختبر', 'We build and test'), T('بلا قوالب جاهزة. ونفحصه على الجوال والحاسب، وبالعربية والإنجليزية.', 'No templates or page builders. We check it on phones and desktops, in Arabic and in English.')],
    [T('نسلّمه لك', 'We hand it over'), T('على نطاقك، ومعه الملفات كاملة. بلا رسوم منصة، ولك أن تنقله متى شئت.', 'On your domain, with all the files. No platform fee, and you can move it whenever you like.')],
  ])}
</section>`;

  const faq = `<section class="sec wrap split" id="faq">
  <div class="split__h"><h2>${T('أسئلة تتكرر', 'Common questions')}</h2>
    <p>${T('سؤالك ليس هنا؟', 'Yours isn’t here?')} <button class="txtbtn" type="button" data-open-chat>${T('اسأل المساعد', 'Ask the assistant')}</button></p></div>
  ${faqList(faqItems)}
</section>`;

  const contact = `<section class="ct" id="contact">
  <div class="wrap ct__in">
    <div><h2>${T('أرسل صورة لمحلك وجملة عمّا تقدّمه.', 'Send a photo of your shop and a line about what you do.')}</h2>
      <p>${T('هذا يكفي للبداية. وإن كان الموقع لن يفيدك، سنقول لك ذلك.', 'That’s enough to begin. If a website won’t help you, we’ll say so.')}</p></div>
    <form class="msg" data-compose>
      <label for="composeTx">${T('رسالتك', 'Your message')}</label>
      <textarea id="composeTx" rows="4" maxlength="600" placeholder="${T('السلام عليكم، عندي صالون في حي الروضة وأبغى…', 'Hi, I run a salon in Ar Rawdah and I’d like…')}"></textarea>
      <button class="btn btn--ink" type="submit">${I.wa}<span>${T('أكمل على واتساب', 'Continue on WhatsApp')}</span></button>
      <small>${T('أو راسلنا على', 'Or write to')} <a href="mailto:${EMAIL}">${EMAIL}</a></small>
    </form>
  </div>
</section>`;

  return head({
    lang, path, alt,
    title: T('ممر Mamar | نظام حجز، ومواقع وأنظمة للشركات، وتطبيقات آيفون في جدة', 'Mamar (ممر) | Booking systems, company websites & iPhone apps in Jeddah'),
    desc: T(`ممر في جدة: نظام حجز لصالونات الحلاقة والمشاغل ومغاسل السيارات (التأسيس من ${nf(PRICE.base)} ر.س)، ومواقع وأنظمة للشركات، وتطبيقات آيفون، لعملاء في جدة وكل السعودية.`,
      `Mamar, Jeddah: a booking system for barbershops, salons and car washes (setup from ${nf(PRICE.base)} SAR), websites and in-house systems for companies, and iPhone apps, for businesses across Saudi Arabia.`),
    og: `/assets/img/og/home-${lang}.jpg`, jsonld, theme: '#D2421B',
  }) + header({ lang, path, alt, onHome: true }) + `
<main id="main">
${[hero, work, services, booking, reviews, process, faq, contact].filter(Boolean).join('\n')}
</main>
` + footer({ lang, path, alt }) + quizDialog({ lang, data: quizData }) + scripts();
}
