// The homepage, rendered once per language by site/build.mjs.
import { SITE, WA, wa, SERVICES, PROJECTS, FILTERS, STACK, FAQ, HOME_FAQ, QUIZ, WA_SHOW, EMAIL, PRICE, BOOKING, COUNTS, nf, plus, arNoun, startUrl } from '../content.mjs';
import { pick, esc, head, header, footer, quizDialog, scripts, sh, I, SICON, ORG, WEBSITE, homeUrl, serviceUrl, other, workCard } from '../lib.mjs';
import { visual } from '../visuals.mjs';

/* the passage: nested arches receding to a lit point — the whole group zooms forward forever */
function tunnel() {
  const vx = 500, vy = 300, arches = [];
  for (let k = 0; k < 14; k++) {
    const s = Math.pow(0.8, k), w = 980 * s, r = w / 2;
    const B = vy + (900 - vy) * s, T = vy - (vy + 160) * s, L = vx - r, R = vx + r;
    arches.push(`<path d="M${L.toFixed(1)} ${B.toFixed(1)}V${(T + r).toFixed(1)}A${r.toFixed(1)} ${r.toFixed(1)} 0 0 1 ${R.toFixed(1)} ${(T + r).toFixed(1)}V${B.toFixed(1)}"/>`);
  }
  const floor = [-470, -300, -150, 0, 150, 300, 470].map((dx) => `<path d="M${vx} ${vy}L${vx + dx * 3.2} 1000"/>`).join('');
  return `<svg class="tunnel" viewBox="0 0 1000 700" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><g class="tunnel__floor">${floor}</g><g class="tunnel__g">${arches.join('')}</g></svg>`;
}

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
      name: T('ممر — نظام حجز ومواقع للشركات وتطبيقات آيفون في جدة', 'Mamar — booking systems, company websites and iPhone apps in Jeddah') },
    { '@type': 'FAQPage', mainEntity: faqItems.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) },
  ] };

  const quizData = {
    lang, wa: WA, start: startUrl(lang),
    q: QUIZ.map((x) => ({ q: x.q[lang], key: x.key, opts: x.opts.map((o) => ({ t: o[lang], s: o.s })) })),
    services: Object.fromEntries(SERVICES.map((s) => [s.slug, { name: s.name[lang], lede: s.lede[lang], url: serviceUrl(lang, s.slug), svg: SICON[s.icon] }])),
    t: ar ? { of: 'من', back: 'رجوع', result: 'نقترح أن تبدأ بـ', then: 'ثم أضف', send: 'أرسل النتيجة على واتساب', more: 'اعرف أكثر', build: 'صمّم نظامك واعرف السعر', again: 'أعد الاختبار',
      msg: 'السلام عليكم، جربت اختبار ممر:', k: { kind: 'نشاطي', pain: 'التحدي', site: 'الموقع الحالي', goal: 'أبغى أولاً' }, rec: 'النتيجة' }
      : { of: 'of', back: 'Back', result: 'We’d start with', then: 'Then add', send: 'Send this on WhatsApp', more: 'Learn more', build: 'Build yours and see the price', again: 'Retake the check',
      msg: 'Hi Mamar, I took the Mamar check:', k: { kind: 'Business', pain: 'Challenge', site: 'Current site', goal: 'First goal' }, rec: 'Result' },
  };

  const words = T(['نظام حجز', 'موقع لشركتك', 'تطبيق آيفون', 'حضور الموظفين', 'مساعد ذكي'], ['Online booking', 'A company website', 'An iPhone app', 'Staff check-in', 'An AI assistant']);
  // "4 client sites", "6 concept sites": counted from projects.source.json, with the right Arabic plural
  const NOUNS = { clients: [['موقع لعميل', 'موقعان لعملاء', 'مواقع لعملاء', 'موقعاً لعملاء'], 'client site', 'client sites'],
    concepts: [['نموذج تجريبي', 'نموذجان تجريبيان', 'نماذج تجريبية', 'نموذجاً تجريبياً'], 'concept site', 'concept sites'] };
  const count = (k) => { const c = COUNTS[k], [arF, en1, enN] = NOUNS[k]; return `<b>${c}</b> ${ar ? arNoun(c, arF) : c === 1 ? en1 : enN}`; };
  const offers = [
    ['booking', 'calendar', T('نظام حجز', 'Online booking'), T(`من ${nf(PRICE.base)} ر.س`, `from ${nf(PRICE.base)} SAR`)],
    ['companies', 'building', T('مواقع وأنظمة للشركات', 'Company sites & systems'), ''],
    ['iphone-apps', 'phone', T('تطبيقات آيفون', 'iPhone apps'), ''],
  ];

  /* ───────── sections ───────── */
  const hero = `<section class="hero" id="top">
  <div class="hero__bg" aria-hidden="true">${tunnel()}<div class="hero__glow"></div></div>
  <div class="wrap hero__in">
    <div class="hero__txt">
      <p class="eyebrow">${I.pin}<span>${T('استوديو أنظمة ومواقع وتطبيقات · جدة، السعودية', 'Systems & apps studio · Jeddah')}</span></p>
      <h1 class="hero__h">${T('نظام حجز، ومواقع، وتطبيقات آيفون <em>تشتغل عنك.</em>', 'Booking, websites and iPhone apps <em>that work for you.</em>')}</h1>
      <p class="hero__p">${T('لصالونات الحلاقة والمشاغل ومغاسل السيارات والشركات في جدة وكل السعودية. نصمّمها ونبنيها في جدة، ونكتب كل سطر لنشاطك أنت.', 'For barbershops, salons, car washes and companies in Jeddah and across Saudi Arabia. Designed and built in Jeddah, with every line written for your business.')}</p>
      <ul class="hero__offers">${offers.map(([slug, ic, name, price]) => `<li><a href="${serviceUrl(lang, slug)}">${SICON[ic]}<span>${name}</span>${price ? `<b>${price}</b>` : ''}</a></li>`).join('')}</ul>
      <div class="hero__cta">
        <a class="btn btn--acc btn--lg" href="${start}" target="_blank" rel="noopener">${I.wa}<span>${T('ابدأ مشروعك', 'Start your project')}</span></a>
        <a class="btn btn--ghost btn--lg" href="#work"><span>${T('شاهد الأعمال', 'See the work')}</span>${I.arrow}</a>
      </div>
      <p class="hero__proof"><span>${count('clients')}</span><i></i><span>${count('concepts')}</span><i></i><span><b>0</b> ${T('قوالب جاهزة', 'templates')}</span></p>
    </div>
    <div class="hero__side">
      <aside class="qcard" aria-label="${T('اختبار ممر', 'The Mamar check')}">
        <div class="qcard__hd"><span class="qcard__mk">${I.mark}</span><div><b>${T('اختبار ممر', 'The Mamar check')}</b><small><i class="live"></i>${T('4 أسئلة · 30 ثانية', '4 questions · 30 seconds')}</small></div></div>
        <span class="qcard__lbl">${T('ما يحتاجه نشاطك', 'What your business needs')}</span>
        <p class="qcard__word"><span class="tw" data-words="${esc(JSON.stringify(words))}">${words[0]}</span><i class="caret"></i></p>
        <div class="qcard__chips">
          <button type="button" data-quiz-start data-goal="1">${T('حجوزات أسهل', 'Easier bookings')}</button>
          <button type="button" data-quiz-start data-goal="0">${T('مظهر احترافي', 'A pro look')}</button>
          <button type="button" data-quiz-start data-goal="4">${T('تطبيق لعملائي', 'An app for my customers')}</button>
          <button type="button" class="ai" data-open-chat>${I.spark}${T('اسأل المساعد الذكي', 'Ask the AI assistant')}</button>
        </div>
        <button class="qcard__go" type="button" data-quiz-start><span>${T('ابدأ الاختبار', 'Start the check')}</span><i>${I.up}</i></button>
      </aside>
      <p class="qcard__note">${T('عرض حي · المساعد يعمل بـ Claude من Anthropic', 'Live demo · the assistant runs on Claude by Anthropic')}</p>
    </div>
  </div>
</section>`;

  const services = `<section class="sec" id="services">
  <div class="wrap">
    ${sh({ label: T('الخدمات', 'Services'), h2: T('كل ما يحتاجه نشاطك على الإنترنت، من مكان واحد.', 'Everything your business needs online, in one place.'), sub: T('ابدأ بما يهمك اليوم، وأضف الباقي متى احتجته — كل خدمة تتصل بالأخرى.', 'Start with what matters today and add the rest when you need it — every piece connects to the others.') })}
    <div class="car" data-car>
      <div class="car__track svc">
        ${SERVICES.map((s, i) => `<article class="scard scard--${s.visual} rv" style="--d:${(i % 3) * 0.07}s">
          <div class="scard__vis">${visual(s.visual, lang)}</div>
          <div class="scard__body">
            <div class="scard__ti"><span class="scard__ic">${SICON[s.icon]}</span><h3>${L(s.name)}</h3></div>
            <p>${L(s.lede)}</p>
            <ul>${L(s.points).map((p) => `<li>${I.check}<span>${p}</span></li>`).join('')}</ul>
            <div class="scard__ft">${s.price ? `<span class="scard__price">${L(s.price)}</span>` : ''}<a class="lnk" href="${serviceUrl(lang, s.slug)}">${T('اعرف أكثر', 'Learn more')}${I.arrow}</a></div>
          </div>
        </article>`).join('\n        ')}
      </div>
      <div class="car__ctl"><button class="ibtn" type="button" data-car-prev aria-label="${T('السابق', 'Previous')}">${I.chevBack}</button><button class="ibtn" type="button" data-car-next aria-label="${T('التالي', 'Next')}">${I.chev}</button><span class="car__dots" data-car-dots></span><span class="car__n" data-car-n>01 / ${String(SERVICES.length).padStart(2, '0')}</span></div>
    </div>
  </div>
</section>`;

  const invtraStats = [
    ['#1', T('على جوجل عند البحث عن invtra', 'on Google for “invtra”')],
    ['1', T('رمز QR خاص لكل مدعو', 'QR code for every guest')],
    ['0', T('تطبيقات يحتاج الضيف لتثبيتها', 'apps for guests to install')],
  ];
  const work = `<section class="sec" id="work">
  <div class="wrap">
    ${sh({ label: T('الأعمال', 'Work'), h2: T('أعمال حقيقية، وأرقام تثبتها.', 'Real work, and numbers that prove it.'), sub: T(
      `إنفيترا منتج بنيناه ونشغّله. وتحته مواقع لأنشطة في جدة: ${count('clients')}، و${count('concepts')} صمّمناها من تلقاء أنفسنا، فنعرضها بنوع النشاط لا باسمه.`,
      `INVTRA is a product we built and run. Below it are sites for Jeddah businesses: ${count('clients')}, and ${count('concepts')} we made on our own initiative, so they’re shown by type of business, not by name.`).replace(/<\/?b>/g, '') })}
    <article class="case rv">
      <figure class="case__img"><img src="/assets/img/invtra.jpg" width="1600" height="1000" loading="lazy" decoding="async" alt="${T('الصفحة الرئيسية لإنفيترا: دعوة ومحادثة واتساب يقبل فيها أحد المدعوين', 'The INVTRA home page: an invitation and a WhatsApp chat where a guest accepts')}"></figure>
      <div class="case__body">
        <span class="tag">${T('منتج · دعوات رقمية', 'Product · Digital invitations')}</span>
        <h3>${T('دعوات تُرسل عبر واتساب — ومن يقبل يحصل على رمز QR خاص به عند الباب.', 'Invitations sent over WhatsApp — every guest who accepts gets their own QR code for the door.')}</h3>
        <div class="chips"><span>${T('تطبيق ويب', 'Web app')}</span><span>${T('منصة واتساب للأعمال', 'WhatsApp Business Platform')}</span><span>Next.js · Stripe</span></div>
        <dl class="stats">${invtraStats.map(([n, t]) => `<div><dt>${n}</dt><dd>${t}</dd></div>`).join('')}</dl>
        <p class="case__fine">${T('ترتيب جوجل كما ظهر في السعودية، أكتوبر 2026.', 'Google ranking as seen in Saudi Arabia, October 2026.')}</p>
        <div class="case__links"><a class="lnk" href="https://invtra.store/" target="_blank" rel="noopener">${T('زيارة إنفيترا', 'Visit INVTRA')}${I.ext}</a><a class="lnk lnk--mut" href="${serviceUrl(lang, 'web-apps')}">${T('عن تطبيقات الويب', 'About web apps')}${I.arrow}</a></div>
      </div>
    </article>
    <div class="work__bar rv">
      <div class="filters" role="group" aria-label="${T('تصفية الأعمال', 'Filter the work')}">${FILTERS.map((f, i) => `<button type="button" data-filter="${f.id}" aria-pressed="${i === 0}">${L(f)}<b>${f.id === 'all' ? PROJECTS.length : PROJECTS.filter((p) => p.kind === f.id).length}</b></button>`).join('')}</div>
    </div>
    <div class="car car--work" data-car>
      <div class="car__track wgrid" id="wgrid">
        ${PROJECTS.map((p, i) => workCard(p, lang, ` style="--d:${(i % 3) * 0.06}s" data-kind="${p.kind}"`)).join('\n        ')}
      </div>
      <div class="car__ctl"><button class="ibtn" type="button" data-car-prev aria-label="${T('السابق', 'Previous')}">${I.chevBack}</button><button class="ibtn" type="button" data-car-next aria-label="${T('التالي', 'Next')}">${I.chev}</button><span class="car__dots" data-car-dots></span><span class="car__n" data-car-n></span></div>
    </div>
    <p class="work__next rv">${T('نشاطك يمكن أن يكون التالي.', 'Your business could be next.')}</p>
  </div>
</section>`;

  const stack = `<section class="stack" aria-label="${T('نبني بـ', 'Built with')}">
  <p class="stack__lbl">${T('نبني بـ', 'Built with')}</p>
  <div class="marquee"><div class="marquee__track">${[...STACK, ...STACK].map((s, i) => `<span${i >= STACK.length ? ' aria-hidden="true"' : ''}>${s}</span>`).join('')}</div></div>
</section>`;

  const qban = `<section class="wrap qwrap"><div class="qban rv">
  <div class="qban__txt"><span class="badge badge--acc">${I.spark}${T('اختبار مجاني', 'Free check')}</span><h3>${T('ما تعرف من وين تبدأ؟', 'Not sure where to start?')}</h3><p>${T('أربعة أسئلة، ثلاثون ثانية. نقول لك ما الذي سيفرق مع نشاطك أولاً، ولماذا.', 'Four questions, thirty seconds. We’ll tell you what will make the biggest difference first, and why.')}</p></div>
  <div class="qban__go"><button class="btn btn--ink btn--lg" type="button" data-quiz-start>${I.spark}<span>${T('ابدأ الاختبار', 'Start the check')}</span></button><small>${T('بلا تسجيل · النتيجة فوراً', 'No sign-up · instant result')}</small></div>
</div></section>`;

  const whyCards = [
    ['code', T('مكتوب يدوياً', 'Hand-written'), T('كل سطر مكتوب لنشاطك — بلا منشئ صفحات ولا إضافات تتعطل.', 'Every line is written for your business — no page builder, no plugins that break.')],
    ['rtl', T('العربية أولاً', 'Arabic first'), T('تخطيط حقيقي من اليمين لليسار، وخطوط عربية مختارة للعربية.', 'Real right-to-left layout, and Arabic typefaces chosen for Arabic.')],
    ['fast', T('سريع على الجوال', 'Fast on any phone'), T('كل صفحة تُختبر بعرض 375 بكسل وتبقى خفيفة لتفتح بسرعة على بيانات الجوال.', 'Every page is tested at 375px wide and kept light enough to open fast on mobile data.')],
    ['own', T('ملكك بالكامل', 'Yours to keep'), T('ملفات تملكها أنت. لا رسوم منصة، ولا ترخيص ينتهي.', 'Files you own. No platform fee, and no licence that expires.')],
  ];
  const art = {
    code: `<div class="art art--code"><span>&lt;/&gt;</span><i></i><i></i><i></i></div>`,
    rtl: `<div class="art art--rtl"><b>ع</b><i></i><i></i><i></i><em>${I.arrow}</em></div>`,
    fast: `<div class="art art--fast"><i></i><i></i><i></i><i></i><i></i></div>`,
    own: `<div class="art art--own"><span class="fold"></span><span class="key">${I.check}</span></div>`,
  };
  const why = `<section class="sec" id="why">
  <div class="wrap why">
    <div class="why__intro">${sh({ label: T('لماذا ممر', 'Why Mamar'), h2: T('ليس قالباً معدّلاً. <em>موقع مكتوب لنشاطك أنت.</em>', 'Not a tweaked template. <em>A site written for your business.</em>'), sub: T('القوالب الجاهزة تتشابه، وتثقل الصفحة، وتجعل العربية فكرة لاحقة. نبدأ من الصفر في كل مرة — ولهذا لا يتشابه موقعان من أعمالنا.', 'Templates look alike, weigh pages down and treat Arabic as an afterthought. We start from zero every time — which is why no two of our sites look the same.') })}</div>
    <div class="why__grid">${whyCards.map(([k, h, p], i) => `<article class="wy rv" style="--d:${i * 0.07}s"><span class="wy__n">0${i + 1}</span>${art[k]}<h3>${h}</h3><p>${p}</p></article>`).join('')}</div>
  </div>
</section>`;

  const rows = [
    [T('التصميم', 'Design'), T('شكل يتكرر عند الآلاف', 'A look shared by thousands'), T('مصمّم حول هويتك ومكانك', 'Designed around your brand and space')],
    [T('العربية', 'Arabic'), T('ترجمة تُضاف لاحقاً', 'Translated and added later'), T('العربية أولاً بتخطيط حقيقي', 'Arabic first, with real RTL layout')],
    [T('السرعة', 'Speed'), T('صفحات تثقلها الإضافات', 'Pages weighed down by plugins'), T('كود خفيف مكتوب يدوياً', 'Light, hand-written code')],
    [T('الملكية', 'Ownership'), T('اشتراك شهري للمنصة', 'A monthly platform subscription'), T('ملفات تملكها بلا رسوم', 'Files you own, no fees')],
    [T('الحجز', 'Booking'), T('تطبيق منفصل بألوانه هو', 'A separate app in its own colours'), T('حجز داخل موقعك وبرابطك الخاص', 'Booking inside your site, on your own link')],
    [T('الدعم', 'Support'), T('تذكرة تنتظر في طابور', 'A ticket waiting in a queue'), T('واتساب مباشرة لمن بنى موقعك', 'WhatsApp the person who built it')],
  ];
  const compare = `<section class="sec" id="compare">
  <div class="wrap">
    ${sh({ label: T('المقارنة', 'Comparison'), h2: T('الفرق ليس في الشكل فقط.', 'The difference isn’t just the look.'), sub: T('هذا ما يتغير حين يُكتب موقعك لك، بدل قالب يستخدمه الآلاف غيرك.', 'Here’s what changes when your site is written for you, instead of a template thousands of others use.') })}
    <div class="cmp rv" role="table" aria-label="${T('مقارنة بين القالب الجاهز وممر', 'Ready-made template compared with Mamar')}">
      <div class="cmp__row cmp__hd" role="row"><span role="columnheader"></span><span role="columnheader">${T('قالب جاهز', 'Ready-made template')}</span><span role="columnheader" class="m">${I.mark}${T('ممر', 'Mamar')}</span></div>
      ${rows.map(([d, a, b]) => `<div class="cmp__row" role="row"><span role="rowheader">${d}</span><span role="cell" class="x">${a}</span><span role="cell" class="m">${I.check}${b}</span></div>`).join('\n      ')}
    </div>
  </div>
</section>`;

  const demos = [
    ['barber', T('صالون حلاقة', 'Barbershop'), T('ورد للحلاقة', 'Ward Barbers'), T('اختر الكرسي أو أول كرسي متاح، ثم الوقت.', 'Pick a chair or the first one free, then a time.')],
    ['carwash', T('مغسلة سيارات', 'Car wash'), T('لمعة لغسيل السيارات', 'Lamaa Car Spa'), T('مغاسل مشتركة، وفريق متنقل يأتيك، وبألوان النشاط نفسه.', 'Shared wash bays, a mobile team that comes to you, in the business’s own colours.')],
    ['karting', T('نشاط ترفيهي', 'Activity'), T('سرعة كارتنق', 'Sura Karting'), T('سباقات بعدد مقاعد، وحجز للمجموعات، وسعر للشخص.', 'Races with seats, groups of friends, a price per person.')],
  ];
  const booking = `<section class="sec" id="booking">
  <div class="wrap bk">
    <div class="bk__txt">
      ${sh({ label: T('نظام حجز ممر', 'Mamar Booking'), h2: T('نظام حجز يبدو وكأنه <em>صُنع لك وحدك.</em>', 'A booking system that feels <em>like your own.</em>'), sub: T('يحجز عملاؤك من موقعك أو من رابط حسابك في إنستغرام أو من خرائط جوجل في أقل من دقيقة. وتديره أنت من تطبيق على جوالك.', 'Customers book from your website, your Instagram bio or Google Maps in under a minute. You run it from an app on your phone.') })}
      <p class="bk__k rv">${T(`يشمل التأسيس بـ${nf(PRICE.base)} ر.س`, `The ${nf(PRICE.base)} SAR setup includes`)}</p>
      <ul class="bk__chips rv">${T(['لغة واحدة', 'لا حجز مكرر', 'أسعار وعروض مباشرة', 'تطبيق للمالك', ...(PRICE.hijri === 0 ? ['التاريخ الهجري'] : [])], ['One language', 'No double bookings', 'Live prices & offers', 'Owner app', ...(PRICE.hijri === 0 ? ['Hijri dates'] : [])]).map((c) => `<li>${I.check}${c}</li>`).join('')}</ul>
      <p class="bk__k rv">${T('إضافات بسعر معلن', 'Add-ons, at listed prices')}</p>
      <ul class="bk__chips bk__chips--add rv">${[['langs', T('العربية والإنجليزية', 'Arabic & English')], ['prayer', T('إيقاف وقت الصلاة', 'Prayer-time pauses')], ['staff', T('اختيار الموظف', 'Choose a staff member')], ['look', T('بألوانك وشعارك', 'Your colours & logo')]].map(([k, c]) => `<li>${I.plus}${c}<b>${plus(PRICE[k], lang)}</b></li>`).join('')}</ul>
      <div class="bk__cta rv"><a class="btn btn--acc btn--lg" href="${startUrl(lang)}">${I.spark}<span>${T('صمّم نظامك واعرف السعر', 'Build yours and see the price')}</span></a><a class="btn btn--ghost btn--lg" href="${serviceUrl(lang, 'booking')}"><span>${T('كل التفاصيل', 'All the details')}</span>${I.arrow}</a></div>
      <p class="bk__fine rv">${T(`مثال: لغتان مع إيقاف وقت الصلاة واختيار الموظف = ${nf(BOOKING.example)} ر.س تأسيساً · الباقة الشهرية اختيارية · مواقع العرض لأنشطة وهمية`, `Example: both languages, prayer-time pauses and staff choice = ${nf(BOOKING.example)} SAR setup · monthly care is optional · demo sites use made-up businesses`)}</p>
    </div>
    <div class="bk__side">
      <div class="bk__vis rv">${visual('book', lang)}</div>
      <div class="bk__demos">${demos.map(([d, k, n, t], i) => `<a class="demo rv" style="--d:${i * 0.07}s" href="/demo/${d}/"><span class="demo__k">${k}</span><b>${n}</b><small>${t}</small><span class="demo__go">${T('جرّب العرض', 'Try the demo')}${I.arrow}</span></a>`).join('')}</div>
    </div>
  </div>
</section>`;

  const steps = [
    [T('نسمع ونسأل', 'We listen and ask'), T('ماذا تقدّم، ومن يأتيك، وما الذي تريد أن يحققه الموقع. عشرون سؤالاً الآن أفضل من إعادة البناء لاحقاً.', 'What you sell, who walks in, and what the site should make happen. Twenty questions now beat a rebuild later.')],
    [T('نصمّم حول هويتك', 'We design around your brand'), T('ألوانك ولوحتك ومكانك. لهذا لا يتشابه موقعان من أعمالنا — حتى في نفس المجال.', 'Your colours, your signage, your space. That’s why no two of our sites look alike — even in the same trade.')],
    [T('نبني ونختبر', 'We build and test'), T('يُكتب يدوياً، ثم يُفحص على الحاسب والجوال وباللغتين — بالقياس لا بالنظر فقط.', 'Written by hand, then checked on desktop and phone, in both languages — measured, not eyeballed.')],
    [T('يُنشر ويصبح ملكك', 'It goes live — and it’s yours'), T('على نطاق حقيقي مع تسليم الملفات. تريد تعديلاً؟ راسلنا. تريد نقله؟ خذه.', 'On a real domain, with the files handed over. Want a change? Message us. Want to move it? Take it.')],
  ];
  const process = `<section class="sec" id="process">
  <div class="wrap">
    ${sh({ label: T('آلية العمل', 'Process'), h2: T('أربع خطوات. وتعرف أين وصلنا في كل واحدة.', 'Four steps. You’ll know where things stand at each one.') })}
    <ol class="steps">${steps.map(([h, p], i) => `<li class="step rv" style="--d:${i * 0.08}s"><span class="step__n">0${i + 1}</span><h3>${h}</h3><p>${p}</p></li>`).join('')}</ol>
  </div>
</section>`;

  const maniText = T('ممر — بالعربية: الطريق.\nنحن الطريق بين نشاطك وموقع يعمل لأجله فعلاً:\nموقع يعرّف بك، ويستقبل حجوزاتك، ويرد على عملائك وأنت مشغول.', 'Mamar means ‘passage’ in Arabic.\nWe’re the route from your business to a website that actually works for it:\none that introduces you, takes your bookings, and answers customers while you’re busy.');
  const mani = `<section class="sec sec--tight">
  <div class="wrap"><figure class="mani rv">
    <div class="mani__bar"><span class="dots"><i></i><i></i><i></i></span><span dir="ltr">mamar — about.txt</span></div>
    <div class="mani__body">
      <p class="mani__cmd" dir="ltr">$ cat about.txt</p>
      <blockquote class="mani__txt" data-type>${maniText.split('\n').map((l) => `<span>${l}</span>`).join('')}</blockquote>
      <p class="mani__sig">— ${T('ممر', 'Mamar')}</p>
      <p class="mani__cmd" dir="ltr">$ <i class="caret"></i></p>
    </div>
  </figure></div>
</section>`;

  const faq = `<section class="sec" id="faq">
  <div class="wrap faq">
    ${sh({ label: T('أسئلة شائعة', 'FAQ'), h2: T('أسئلة نسمعها كثيراً.', 'Questions we hear a lot.') })}
    <div class="faq__list">${faqItems.map(([q, a], i) => `<details class="qa rv"${i === 0 ? ' open' : ''}><summary><span>${q}</span><i>${I.plus}</i></summary><p>${a}</p></details>`).join('')}</div>
  </div>
</section>`;

  const quick = T(['عندي صالون وأبغى نظام حجز', 'أبغى موقع لنشاطي', 'أبغى مساعد ذكي يرد على العملاء', 'عندي فكرة تطبيق'], ['I run a salon and want online booking', 'I want a website for my business', 'I want an AI assistant for my customers', 'I have an app idea']);
  const contact = `<section class="sec cta" id="contact">
  <div class="wrap cta__in">
    <div class="cta__txt">
      <span class="lbl rv"><i></i>${T('تواصل', 'Contact')}</span>
      <h2 class="rv">${T('خطوتك القادمة <em>تبدأ برسالة.</em>', 'Your next step <em>starts with one message.</em>')}</h2>
      <p class="rv">${T('صورة لمحلك وجملة عمّا تقدّمه تكفي للبداية. وسنخبرك بصراحة إن كان الموقع سيفيدك فعلاً.', 'A photo of your shop and one sentence about what you do is enough to start. We’ll tell you honestly whether a website will help.')}</p>
      <ul class="ticks rv">${T(['بلا التزام', 'رأي صريح قبل أي شيء', 'رد على البريد خلال يوم'], ['No commitment', 'An honest opinion before anything else', 'Email replies within a day']).map((x) => `<li>${I.check}${x}</li>`).join('')}</ul>
      <div class="cta__ways rv">
        <a class="btn btn--acc btn--lg" href="${start}" target="_blank" rel="noopener">${I.wa}<span dir="ltr">${WA_SHOW}</span></a>
        <a class="btn btn--ghost btn--lg" href="mailto:${EMAIL}">${I.mail}<span>${EMAIL}</span></a>
      </div>
      <p class="cta__fine rv">${T('رسائل واتساب فقط — بلا مكالمات.', 'WhatsApp messages only — no calls.')}</p>
    </div>
    <form class="compose rv" data-compose>
      <div class="compose__hd"><span class="compose__av">${I.mark}</span><div><b>${T('ممر', 'Mamar')}</b><small><i class="live live--ok"></i>${T('يرد عادة خلال اليوم', 'Usually replies the same day')}</small></div></div>
      <label class="compose__lbl" for="composeTx">${T('رسالتك الأولى', 'Your first message')}</label>
      <textarea id="composeTx" rows="4" maxlength="600" placeholder="${T('السلام عليكم، عندي…', 'Hi, I run…')}"></textarea>
      <div class="compose__quick">${quick.map((q) => `<button type="button" data-fill="${esc(q)}">${q}</button>`).join('')}</div>
      <button class="btn btn--wa btn--lg compose__send" type="submit">${I.wa}<span>${T('أرسل على واتساب', 'Send on WhatsApp')}</span></button>
      <p class="compose__fine">${T('يفتح واتساب ورسالتك جاهزة — لا نحفظ شيئاً هنا.', 'Opens WhatsApp with your message ready — nothing is saved here.')}</p>
    </form>
  </div>
</section>`;

  return head({
    lang, path, alt,
    title: T('ممر Mamar | نظام حجز، ومواقع وأنظمة للشركات، وتطبيقات آيفون في جدة', 'Mamar (ممر) | Booking systems, company websites & iPhone apps in Jeddah'),
    desc: T(`ممر في جدة: نظام حجز لصالونات الحلاقة والمشاغل ومغاسل السيارات (التأسيس من ${nf(PRICE.base)} ر.س)، ومواقع وأنظمة للشركات، وتطبيقات آيفون — لعملاء في جدة وكل السعودية.`,
      `Mamar, Jeddah: a booking system for barbershops, salons and car washes (setup from ${nf(PRICE.base)} SAR), websites and in-house systems for companies, and iPhone apps — for businesses across Saudi Arabia.`),
    og: `/assets/img/og/home-${lang}.jpg`, jsonld,
  }) + header({ lang, path, alt, onHome: true }) + `
<main id="main">
${hero}
${services}
${booking}
${work}
${stack}
${qban}
${why}
${compare}
${process}
${mani}
${faq}
${contact}
</main>
` + footer({ lang, path, alt, onHome: true }) + quizDialog({ lang, data: quizData }) + scripts();
}
