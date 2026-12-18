// Every word on mamar.site, in both languages. Facts only: prices come from the live price sheet
// (pub_price_sheet), project facts from the old homepage, the INVTRA ranking was checked on Google (Saudi) in Oct 2026.
import fs from 'node:fs';

export const SITE = 'https://mamar.site';
export const WA = '966559797724';
export const WA_SHOW = '055 979 7724';
export const EMAIL = 'contact@mamar.site';

export const wa = (text) => `https://wa.me/${WA}?text=${encodeURIComponent(text)}`;

/* ───────────── navigation ───────────── */
export const NAV = [
  { id: 'services', ar: 'الخدمات', en: 'Services' },
  { id: 'work', ar: 'الأعمال', en: 'Work' },
  { id: 'booking', ar: 'نظام الحجز', en: 'Booking' },
  { id: 'process', ar: 'آلية العمل', en: 'Process' },
  { id: 'faq', ar: 'الأسئلة', en: 'FAQ' },
];

/* ───────────── services (cards on the homepage + a page each) ───────────── */
export const SERVICES = [
  {
    slug: 'websites', icon: 'browser', visual: 'site',
    name: { ar: 'مواقع إلكترونية', en: 'Websites' },
    lede: { ar: 'واجهة نشاطك على الإنترنت: سريعة، بلغتين، ومصمّمة حول هويتك.', en: 'Your business’s front door online: fast, in two languages, designed around your brand.' },
    points: {
      ar: ['عربي وإنجليزي بتخطيط حقيقي من اليمين لليسار', 'تصميم من الصفر حول ألوانك ومكانك', 'ظاهر على جوجل ببيانات منظمة لعنوانك وساعاتك', 'ملفات تملكها — بلا رسوم منصة شهرية'],
      en: ['Arabic and English, with real right-to-left layout', 'Designed from scratch around your colours and space', 'Found on Google, with structured data for your address and hours', 'Files you own — no monthly platform fee'],
    },
    page: {
      title: { ar: 'تصميم مواقع إلكترونية في جدة — عربي وإنجليزي | ممر', en: 'Website design in Jeddah — Arabic & English | Mamar' },
      desc: { ar: 'مواقع عربية وإنجليزية مكتوبة من الصفر حول هوية نشاطك: سريعة على الجوال، وظاهرة على جوجل، وملكك بالكامل. من ممر في جدة.', en: 'Arabic and English websites written from scratch around your brand: fast on phones, found on Google, and fully yours. By Mamar in Jeddah.' },
      h1: { ar: 'موقع يعرّف بنشاطك <em>كما يستحق.</em>', en: 'A website that presents your business <em>the way it deserves.</em>' },
      intro: { ar: 'مواقع عربية وإنجليزية مكتوبة من الصفر حول هويتك — سريعة على الجوال، وظاهرة على جوجل، وملكك بالكامل.', en: 'Arabic and English sites written from scratch around your brand — fast on phones, found on Google, and fully yours.' },
      features: [
        { ar: ['عربي وإنجليزي كما يجب', 'ليست ترجمة آلية مضافة: تخطيط حقيقي من اليمين لليسار، وخطوط عربية مختارة للعربية، واللغة التي يقرأها عملاؤك تظهر أولاً.'], en: ['Arabic and English, properly', 'Not machine translation bolted on: real right-to-left layout, Arabic typefaces chosen for Arabic, and your customers’ language shown first.'] },
        { ar: ['مصمّم حول هويتك', 'ألوانك ولوحة محلك ومكانك هي نقطة البداية. لا قالب يتكرر عند غيرك.'], en: ['Designed around your brand', 'Your colours, your signage and your space are the starting point. No template anyone else has.'] },
        { ar: ['للجوال أولاً', 'معظم عملائك سيجدونك على الجوال، وغالباً على بيانات الجوال. كل صفحة تُختبر بعرض 375 بكسل وتبقى خفيفة.'], en: ['Phone first', 'Most customers will find you on a phone, often on mobile data. Every page is tested at 375px wide and kept light.'] },
        { ar: ['ظاهر على جوجل', 'بيانات منظمة لعنوانك وساعات عملك وتقييمك، ليظهر نشاطك بشكل صحيح في البحث المحلي بدل رابط مجرّد.'], en: ['Found on Google', 'Structured data for your address, hours and rating, so you show up properly in local search instead of as a bare link.'] },
        { ar: ['ملكك أنت', 'ملفات HTML و CSS و JavaScript في مجلد تملكه. بلا رسوم منصة، وبلا إضافات تتوقف فيتعطل موقعك.'], en: ['Yours to keep', 'HTML, CSS and JavaScript in a folder you own. No platform fee, and no plugin that stops being maintained.'] },
        { ar: ['مكتوب ليكون مفهوماً', 'كود منظّم وموثّق. وإن سلّمته يوماً لمطوّر آخر، سيتابعه دون أن يبدأ من الصفر.'], en: ['Written to be readable', 'Organised, commented code. If you ever hand it to another developer, they can pick it up without starting over.'] },
      ],
      related: 'work',
      faq: ['own', 'langs', 'start'],
    },
  },
  {
    slug: 'booking', icon: 'calendar', visual: 'book',
    name: { ar: 'نظام الحجز', en: 'Online booking' },
    lede: { ar: 'عملاؤك يحجزون في أقل من دقيقة، وأنت تدير كل شيء من جوالك.', en: 'Customers book in under a minute; you run it all from your phone.' },
    points: {
      ar: ['حجز من موقعك أو إنستغرام أو خرائط جوجل', 'أوقات متاحة فعلاً — بلا حجز مكرر', 'إيقاف وقت الصلاة والتاريخ الهجري', 'تطبيق للمالك: حجوزات اليوم والأسعار والعروض'],
      en: ['Book from your site, Instagram or Google Maps', 'Only truly free times — no double bookings', 'Prayer-time pauses and Hijri dates', 'An owner app: today’s bookings, prices and offers'],
    },
    price: { ar: 'التأسيس من 3,999 ر.س', en: 'Setup from 3,999 SAR' },
    page: {
      title: { ar: 'نظام حجز إلكتروني للصالونات والمغاسل والأنشطة | ممر', en: 'Online booking system for salons, car washes & activities | Mamar' },
      desc: { ar: 'نظام حجز عربي وإنجليزي بألوان نشاطك: حجز من موقعك أو إنستغرام أو خرائط جوجل، بلا حجز مكرر، مع إيقاف وقت الصلاة وتطبيق للمالك. التأسيس من 3,999 ر.س.', en: 'An Arabic and English booking system in your colours: book from your site, Instagram or Google Maps, no double bookings, prayer-time pauses and an owner app. Setup from 3,999 SAR.' },
      h1: { ar: 'عملاؤك يحجزون في دقيقة. <em>وأنت تدير كل شيء من جوالك.</em>', en: 'Customers book in a minute. <em>You run it all from your phone.</em>' },
      intro: { ar: 'يحجز عملاؤك من موقعك أو من رابط حسابك في إنستغرام أو من خرائط جوجل، بالعربية أو الإنجليزية. وتديره أنت من تطبيق على جوالك: حجوزات اليوم، والحضور المباشر، والأوقات المغلقة، والأسعار والعروض التي تعدّلها مرة فتظهر على موقعك فوراً.', en: 'Customers book from your website, your Instagram bio or Google Maps, in Arabic or English. You run it from an app on your phone: today’s bookings, walk-ins, closed hours, and prices or offers you change once and see on your site straight away.' },
      features: [
        { ar: ['من أي مكان', 'من موقعك، أو رابط حسابك في إنستغرام، أو خرائط جوجل — برابط خاص مثل mamar.site/b/اسم-نشاطك.'], en: ['From anywhere', 'From your website, your Instagram bio or Google Maps — with your own link, like mamar.site/b/your-name.'] },
        { ar: ['لا حجز مكرر', 'يرى العميل الأوقات المتاحة فعلاً فقط، حسب الموظف أو حسب عدد المقاعد والمغاسل.'], en: ['No double bookings', 'Customers only see times that are really free, by staff member or by seats and bays.'] },
        { ar: ['وقت الصلاة والتاريخ الهجري', 'إيقاف تلقائي للحجز وقت الصلاة، والتاريخ الهجري بجانب الميلادي.'], en: ['Prayer times and Hijri dates', 'Bookings pause automatically at prayer times, with Hijri dates next to Gregorian.'] },
        { ar: ['أسعار وعروض مباشرة', 'عدّل السعر أو أضف عرضاً مرة واحدة، فيظهر على موقعك فوراً.'], en: ['Live prices and offers', 'Change a price or add an offer once, and your website updates straight away.'] },
        { ar: ['تطبيق للمالك', 'حجوزات اليوم، والحضور المباشر، والأوقات المغلقة — من تطبيق على جوالك، مع تنبيه لكل حجز جديد.'], en: ['An owner app', 'Today’s bookings, walk-ins and closed hours — from an app on your phone, with an alert for every new booking.'] },
        { ar: ['بألوانك أنت', 'مع الباقة المخصصة يأخذ النظام ألوانك وخطك وشعارك، فيبدو جزءاً من موقعك.'], en: ['In your colours', 'With the Custom package it takes your colours, fonts and logo, so it feels like part of your site.'] },
      ],
      steps: {
        ar: [['صمّم نظامك', 'اختر ما تحتاجه على mamar.site/start وشاهد السعر يتغير مع كل خيار.'], ['نجهّزه لك', 'نضيف خدماتك وأسعارك وأوقاتك وموظفيك.'], ['شارك رابطك', 'زر حجز في موقعك، ورابط لإنستغرام وخرائط جوجل.'], ['استقبل الحجوزات', 'كل حجز يصلك فوراً في تطبيقك.']],
        en: [['Build yours', 'Pick what you need at mamar.site/start and watch the price update with every choice.'], ['We set it up', 'Your services, prices, hours and staff, added for you.'], ['Share your link', 'A Book button on your site, and a link for Instagram and Google Maps.'], ['Take bookings', 'Every booking lands in your app straight away.']],
      },
      related: 'demos',
      faq: ['bookprice', 'insta', 'own'],
    },
  },
  {
    // Facts behind the system features: the attendance system Mamar runs for a company on Cloudflare (Nov 2026):
    // ID/iqama + PIN sign-in, check-in/out with location, site and photo, shifts, grace period, days off, worked hours, HR dashboard.
    slug: 'companies', icon: 'building', visual: 'staff',
    name: { ar: 'مواقع وأنظمة للشركات', en: 'Company sites & systems' },
    lede: { ar: 'موقع رسمي يليق بشركتك، وأنظمة داخلية مثل حضور الموظفين ولوحات الموارد البشرية.', en: 'An official site worthy of your company, plus in-house tools like staff attendance and HR dashboards.' },
    points: {
      ar: ['موقع رسمي بتراخيصك وخدماتك وفروعك', 'حضور وانصراف الموظفين من جوالاتهم', 'الموقع والصورة مع كل تسجيل', 'لوحة للإدارة والموارد البشرية'],
      en: ['An official site with your licences, services and branches', 'Staff check in and out from their own phones', 'Location and photo with every check-in', 'A dashboard for management and HR'],
    },
    page: {
      title: { ar: 'مواقع وأنظمة للشركات: موقع رسمي وحضور الموظفين ولوحة الموارد البشرية | ممر', en: 'Company websites & in-house systems — staff attendance, HR dashboards | Mamar' },
      desc: { ar: 'للشركات والمكاتب الهندسية والمقاولين: موقع رسمي بالعربية والإنجليزية يعرض تراخيصك وخدماتك وفروعك، وأنظمة داخلية مثل تسجيل حضور الموظفين من الجوال بالموقع والصورة، ولوحة للموارد البشرية. من ممر في جدة.', en: 'For companies, engineering offices and contractors: an Arabic and English official site for your licences, services and branches, plus in-house systems like phone check-in for staff with location and photo, and an HR dashboard. By Mamar in Jeddah.' },
      h1: { ar: 'موقع يليق بشركتك، <em>وأنظمة تدير يومها.</em>', en: 'A site worthy of your company — <em>and tools that run its day.</em>' },
      intro: { ar: 'للشركات والمكاتب الهندسية والمقاولين: موقع رسمي يعرّف بكم أمام العملاء والجهات، وأنظمة داخلية مبنية لطريقة عملكم — من حضور الموظفين إلى لوحات الإدارة.', en: 'For companies, engineering offices and contractors: an official site that presents you to clients and authorities, and in-house tools built around the way you work — from staff attendance to management dashboards.' },
      features: [
        { ar: ['موقع رسمي كامل', 'تراخيصك وأرقام تسجيلك، وخدماتك بالتفصيل، وفروعك بخرائطها وساعات عملها — بالعربية والإنجليزية.'], en: ['A complete official site', 'Your licences and registration numbers, your services in detail, and your branches with maps and opening hours — in Arabic and English.'] },
        { ar: ['الحضور من الجوال', 'يسجّل الموظف حضوره وانصرافه من جواله برقم هويته أو إقامته ورمز سري، بلا أجهزة بصمة.'], en: ['Check-in from the phone', 'Staff check in and out on their own phones with their ID or iqama number and a PIN — no fingerprint machines.'] },
        { ar: ['الموقع والصورة', 'كل تسجيل يحفظ موقع الموظف وصورة لحظتها واسم موقع العمل، فتعرف من حضر وأين.'], en: ['Location and photo', 'Every check-in saves the employee’s location, a photo taken at that moment and the work site, so you know who came in and where.'] },
        { ar: ['الدوام والتأخير', 'دوام لكل موظف، ومهلة سماح، وأيام الإجازة الأسبوعية — والنظام يحسب ساعات العمل والتأخير بنفسه.'], en: ['Shifts and lateness', 'A shift for each employee, a grace period and weekly days off — the system works out hours worked and late arrivals for you.'] },
        { ar: ['لوحة للإدارة', 'حضور اليوم، وسجل كل موظف، وبياناته ووثائقه — في لوحة واحدة للإدارة والموارد البشرية.'], en: ['A dashboard for management', 'Today’s attendance, each employee’s record, details and documents — in one dashboard for management and HR.'] },
        { ar: ['مبني لطريقة عملكم', 'لا برنامج جاهز تتأقلمون معه: النظام يُبنى لما تحتاجه شركتكم فعلاً، ويكبر معها.'], en: ['Built around how you work', 'Not off-the-shelf software you bend to fit: the system is built for what your company actually needs, and grows with it.'] },
      ],
      steps: {
        ar: [['نفهم شركتكم', 'ما الذي يعرّف بكم، وما الذي يأخذ وقت فريقكم كل يوم.'], ['نصمّم الشاشات', 'الموقع والنظام بالعربية والإنجليزية قبل كتابة الكود.'], ['نبني ونختبر', 'على جوالات موظفيكم وحواسيب الإدارة.'], ['نطلقه معكم', 'على نطاقكم، ونتابع معكم بعد الإطلاق.']],
        en: [['Understand your company', 'What presents you best, and what eats your team’s time every day.'], ['Design the screens', 'The site and the system in Arabic and English, before code is written.'], ['Build and test', 'On your staff’s phones and your management’s computers.'], ['Launch together', 'On your domain, with follow-up after launch.']],
      },
      faq: ['staffapp', 'langs', 'cstart'],
    },
  },
  {
    slug: 'web-apps', icon: 'layers', visual: 'app',
    name: { ar: 'تطبيقات ويب', en: 'Web apps' },
    lede: { ar: 'منتجات كاملة بتسجيل دخول ولوحات تحكم ودفع — مثل إنفيترا.', en: 'Complete products with logins, dashboards and payments — like INVTRA.' },
    points: {
      ar: ['حسابات ولوحات تحكم للعملاء والإدارة', 'دفع إلكتروني عبر Stripe أو ميسّر', 'إرسال عبر منصة واتساب للأعمال الرسمية', 'عربي وإنجليزي من الأساس'],
      en: ['Accounts and dashboards for customers and admins', 'Online payments with Stripe or Moyasar', 'Messaging over the official WhatsApp Business Platform', 'Arabic and English from the ground up'],
    },
    page: {
      title: { ar: 'تطوير تطبيقات ويب ومنصات بلغتين | ممر', en: 'Web app development — bilingual products | Mamar' },
      desc: { ar: 'منتجات ويب كاملة بحسابات ولوحات تحكم ودفع إلكتروني وإرسال عبر واتساب للأعمال — مثل إنفيترا، الأولى على جوجل باسمها.', en: 'Complete web products with accounts, dashboards, payments and WhatsApp Business messaging — like INVTRA, #1 on Google for its name.' },
      h1: { ar: 'منتجك الخاص — <em>بحساباته ولوحاته ودفعه.</em>', en: 'Your own product — <em>accounts, dashboards and payments included.</em>' },
      intro: { ar: 'حين لا يكفي الموقع: نبني منتجات ويب كاملة مثل إنفيترا، من الفكرة حتى يستخدمها الناس فعلاً.', en: 'When a website isn’t enough: we build complete web products like INVTRA, from the idea to people actually using it.' },
      features: [
        { ar: ['حسابات ولوحات تحكم', 'تسجيل دخول للعملاء، ولوحة للإدارة تعرض كل شيء في مكان واحد.'], en: ['Accounts and dashboards', 'Sign-in for customers, and an admin dashboard that shows everything in one place.'] },
        { ar: ['دفع إلكتروني', 'دفع آمن عبر Stripe أو ميسّر، مع إيصال لكل عملية.'], en: ['Online payments', 'Secure checkout with Stripe or Moyasar, with a receipt for every payment.'] },
        { ar: ['واتساب للأعمال', 'رسائل تصل عملاءك عبر منصة واتساب للأعمال الرسمية، لا عبر حلول ملتوية.'], en: ['WhatsApp Business', 'Messages reach your customers over the official WhatsApp Business Platform — no workarounds.'] },
        { ar: ['رموز QR', 'رمز خاص لكل مستخدم يُمسح عند الباب أو الاستلام.'], en: ['QR codes', 'A code for every user, scanned at the door or at pickup.'] },
        { ar: ['لغتان من الأساس', 'العربية والإنجليزية متساويتان، حتى في اختيار الأرقام العربية أو اللاتينية.'], en: ['Two languages from day one', 'Arabic and English are equal, down to Arabic or Latin numerals.'] },
        { ar: ['ظاهر على جوجل', 'إنفيترا هي النتيجة الأولى على جوجل عند البحث باسمها.'], en: ['Found on Google', 'INVTRA is the first Google result when you search its name.'] },
      ],
      steps: {
        ar: [['نحدد الفكرة', 'ما الذي يجب أن يفعله المنتج في يومه الأول — وما الذي ينتظر.'], ['نصمّم الشاشات', 'كل شاشة بالعربية والإنجليزية قبل كتابة الكود.'], ['نبني ونختبر', 'على الجوال والحاسب، وبحسابات وعمليات دفع تجريبية.'], ['نطلقه معك', 'على نطاقك، ونتابع معك بعد الإطلاق.']],
        en: [['Shape the idea', 'What the product must do on day one — and what can wait.'], ['Design the screens', 'Every screen in Arabic and English before code is written.'], ['Build and test', 'On phones and desktops, with test accounts and test payments.'], ['Launch together', 'On your domain, with follow-up after launch.']],
      },
      related: 'invtra',
      faq: ['appidea', 'pay', 'start'],
    },
  },
  {
    // Ahmed, 2026-12-12: he builds iPhone apps for businesses and publishes them on the App Store; push notifications,
    // accounts/sign-in, in-app payments and Apple's review are all part of it. Android (Google Play) is not offered yet.
    slug: 'iphone-apps', icon: 'phone', visual: 'ios',
    name: { ar: 'تطبيقات آيفون', en: 'iPhone apps' },
    lede: { ar: 'تطبيق باسم نشاطك على App Store، في جوال عميلك.', en: 'An app with your business’s name on the App Store, on your customers’ iPhones.' },
    points: {
      ar: ['تطبيق آيفون باسم نشاطك على App Store', 'إشعارات تصل إلى جوالات عملائك', 'حسابات وتسجيل دخول ودفع داخل التطبيق', 'نتولّى رفعه ومراجعة أبل'],
      en: ['An iPhone app with your name on the App Store', 'Push notifications to your customers’ phones', 'Accounts, sign-in and payments in the app', 'We handle the upload and Apple’s review'],
    },
    page: {
      title: { ar: 'تطوير تطبيقات آيفون للأنشطة التجارية على App Store | ممر', en: 'iPhone app development for businesses — on the App Store | Mamar' },
      desc: { ar: 'تطبيق آيفون باسم نشاطك على App Store: إشعارات لعملائك، وحسابات وتسجيل دخول، ودفع داخل التطبيق — ونتولّى رفعه ومراجعة أبل.', en: 'An iPhone app with your business’s name on the App Store: push notifications, accounts and sign-in, and in-app payments — and we handle the upload and Apple’s review.' },
      h1: { ar: 'تطبيقك على <span class="nw">App Store</span> — <em>في جوال عميلك.</em>', en: 'Your app on the <span class="nw">App Store</span> — <em>on your customer’s iPhone.</em>' },
      intro: { ar: 'تطبيق آيفون باسم نشاطك وشعاره، يحمّله عملاؤك من App Store، ويصلهم منه إشعار حين تريد. نبنيه ونرفعه ونتابع مراجعة أبل حتى يظهر في المتجر.', en: 'An iPhone app with your business’s name and logo, downloaded from the App Store, that reaches your customers with a notification whenever you want. We build it, upload it, and see it through Apple’s review until it’s in the store.' },
      features: [
        { ar: ['باسمك على App Store', 'يبحث عملاؤك عن اسم نشاطك في App Store ويحمّلون تطبيقك، بشعارك وألوانك.'], en: ['Your name on the App Store', 'Customers search your business’s name on the App Store and download your app — your logo, your colours.'] },
        { ar: ['إشعارات', 'رسالة تصل إلى شاشة جوال عميلك مباشرة: عرض جديد، أو تذكير، أو طلب جاهز.'], en: ['Push notifications', 'A message straight to your customer’s lock screen: a new offer, a reminder, or an order that’s ready.'] },
        { ar: ['حسابات وتسجيل دخول', 'يسجّل عميلك مرة واحدة، ويجد حسابه وسجلّه في التطبيق.'], en: ['Accounts and sign-in', 'Customers sign up once and find their account and history in the app.'] },
        { ar: ['دفع داخل التطبيق', 'يدفع عميلك من داخل التطبيق دون أن يغادره.'], en: ['In-app payments', 'Customers pay inside the app without leaving it.'] },
        { ar: ['نتولّى مراجعة أبل', 'تراجع أبل كل تطبيق قبل نشره. نجهّز صفحته وصوره ونرفعه، ونتابع ملاحظاتهم معك.'], en: ['We handle Apple’s review', 'Apple reviews every app before it goes live. We prepare its store page and screenshots, upload it, and handle Apple’s feedback with you.'] },
        { ar: ['لغتان من الأساس', 'العربية والإنجليزية متساويتان، بتخطيط صحيح من اليمين لليسار.'], en: ['Two languages from day one', 'Arabic and English are equal, with a real right-to-left layout.'] },
      ],
      steps: {
        ar: [['نحدد الفكرة', 'ما الذي يجب أن يفعله التطبيق في نسخته الأولى.'], ['نصمّم الشاشات', 'كل شاشة بالعربية والإنجليزية قبل كتابة الكود.'], ['نبني ونختبر', 'على الآيفون، بحسابات ومدفوعات تجريبية.'], ['ننشره على App Store', 'نرفعه لمراجعة أبل، ونتابع معك بعد الإطلاق.']],
        en: [['Shape the idea', 'What the app must do in its first version.'], ['Design the screens', 'Every screen in Arabic and English before code is written.'], ['Build and test', 'On iPhone, with test accounts and test payments.'], ['Publish on the App Store', 'We upload it for Apple’s review, and follow up with you after launch.']],
      },
      faq: ['appvsweb', 'android', 'start'],
    },
  },
  {
    slug: 'ai-assistant', icon: 'chat', visual: 'chat',
    name: { ar: 'مساعد ذكي', en: 'AI assistant' },
    lede: { ar: 'يرد على أسئلة عملائك بالعربية والإنجليزية، ليلاً ونهاراً.', en: 'Answers your customers’ questions in Arabic and English, day and night.' },
    points: {
      ar: ['يعرف خدماتك وأسعارك وساعات عملك', 'يلتزم بنشاطك ويعتذر بلطف عن غيره', 'يحوّل العميل إليك حين يطلب شخصاً', 'أقل من هللة للرد الواحد'],
      en: ['Knows your services, prices and hours', 'Stays on your business, politely declines the rest', 'Hands the customer to you when they ask for a person', 'Less than a halala per reply'],
    },
    page: {
      title: { ar: 'مساعد ذكي لموقعك يرد على العملاء بالعربي والإنجليزي | ممر', en: 'AI chat assistant for your website — Arabic & English | Mamar' },
      desc: { ar: 'مساعد ذكي على موقعك يعرف خدماتك وأسعارك، ويرد على عملائك بالعربية والإنجليزية في ثوانٍ، ويحوّلهم إليك عند الحاجة. جرّبه مباشرة على الصفحة.', en: 'An AI assistant on your site that knows your services and prices, answers customers in Arabic and English in seconds, and hands them to you when needed. Try it live on the page.' },
      h1: { ar: 'مساعد يرد على عملائك — <em>حتى وأنت مشغول.</em>', en: 'An assistant that answers your customers — <em>even when you’re busy.</em>' },
      intro: { ar: 'مساعد ذكي على موقعك يعرف خدماتك وأسعارك وساعات عملك، ويرد بالعربية والإنجليزية في ثوانٍ. جرّبه الآن: المساعد في زاوية هذه الصفحة هو نفسه.', en: 'An AI assistant on your site that knows your services, prices and hours, and replies in Arabic or English in seconds. Try it now — the assistant in the corner of this page is the real thing.' },
      features: [
        { ar: ['يعرف نشاطك', 'خدماتك وأسعارك وساعاتك وروابطك — وإن كنت تستخدم نظام حجز ممر، يقرأ أسعارك المباشرة.'], en: ['Knows your business', 'Your services, prices, hours and links — and with Mamar Booking it reads your live prices.'] },
        { ar: ['يلتزم بالموضوع', 'يجيب عن نشاطك فقط، ويعتذر بلطف عن غيره، ولا تنطلي عليه محاولات إخراجه عن دوره.'], en: ['Stays on topic', 'It answers about your business only, politely declines the rest, and doesn’t fall for attempts to pull it off its role.'] },
        { ar: ['يحوّل إليك', 'حين يطلب العميل التحدث مع شخص، يأخذ اسمه ورقمه ورسالته، فتصلك فوراً على بريدك وفي لوحة التحكم.'], en: ['Hands over to you', 'When a customer asks for a person, it takes their name, number and message — and you get it instantly by email and in your dashboard.'] },
        { ar: ['بلغة العميل', 'يرد بالعربية لمن يكتب بالعربية، وبالإنجليزية لمن يكتب بالإنجليزية.'], en: ['In the customer’s language', 'Arabic for customers who write in Arabic, English for those who write in English.'] },
        { ar: ['تكلفة منخفضة', 'مبني على Claude من Anthropic. الرد الواحد يكلّف أقل من هللة.'], en: ['Low running cost', 'Built on Claude by Anthropic. A typical reply costs less than a halala.'] },
        { ar: ['حدود واضحة', 'حد يومي لكل زائر وللموقع كله، فتبقى التكلفة متوقعة دائماً.'], en: ['Clear limits', 'A daily cap per visitor and per site, so the cost always stays predictable.'] },
      ],
      steps: {
        ar: [['نجمع معلوماتك', 'خدماتك وأسعارك وساعاتك والأسئلة التي تسمعها كل يوم.'], ['نكتب دوره وحدوده', 'ماذا يقول، وما الذي يعتذر عنه، ومتى يحوّل إليك.'], ['نختبره بأسئلة صعبة', 'أسئلة خارج الموضوع ومحاولات لإخراجه عن دوره.'], ['نضعه على موقعك', 'بزر واضح، ونتابع أداءه معك.']],
        en: [['Gather your info', 'Your services, prices, hours and the questions you hear every day.'], ['Write its role and limits', 'What it says, what it declines, and when it hands over to you.'], ['Test it with hard questions', 'Off-topic questions and attempts to pull it off its role.'], ['Put it on your site', 'Behind a clear button — and we watch how it does with you.']],
      },
      related: 'try',
      faq: ['offtopic', 'aicost', 'start'],
    },
  },
  {
    slug: 'promo-videos', icon: 'play', visual: 'video',
    name: { ar: 'فيديوهات إعلانية', en: 'Promo videos' },
    lede: { ar: 'إعلانات قصيرة لتيك توك وإنستغرام تشرح نشاطك في ثوانٍ.', en: 'Short TikTok and Instagram ads that explain your business in seconds.' },
    points: {
      ar: ['مقاس عمودي 9:16 للريلز وتيك توك', 'تعليق صوتي وترجمة على الشاشة', 'بدقة تصل إلى 4K و60 إطاراً', 'مبنية من شاشات منتجك الحقيقية'],
      en: ['Vertical 9:16 for Reels and TikTok', 'Voiceover and on-screen captions', 'Up to 4K at 60 frames a second', 'Built from your real product screens'],
    },
    page: {
      title: { ar: 'تصميم فيديوهات إعلانية لتيك توك وإنستغرام | ممر', en: 'Promo videos for TikTok & Instagram | Mamar' },
      desc: { ar: 'فيديوهات إعلانية عمودية لتيك توك وإنستغرام، بتعليق صوتي وترجمة على الشاشة، مبنية من شاشات منتجك الحقيقية وبدقة تصل إلى 4K.', en: 'Vertical promo videos for TikTok and Instagram, with voiceover and on-screen captions, built from your real product screens in up to 4K.' },
      h1: { ar: 'فيديو قصير يشرح نشاطك <em>قبل أن يمرّر العميل.</em>', en: 'A short video that explains your business <em>before they scroll past.</em>' },
      intro: { ar: 'إعلانات عمودية لتيك توك وإنستغرام، مبنية من شاشات منتجك الحقيقية، بتعليق صوتي وترجمة على الشاشة — بإيقاع لا يستعجل ولا يُملّ.', en: 'Vertical ads for TikTok and Instagram, built from your real product screens, with voiceover and on-screen captions — paced neither too fast nor too slow.' },
      features: [
        { ar: ['مقاس 9:16', 'مصمّم للريلز وتيك توك والستوري، لا مقصوصاً من فيديو عرضي.'], en: ['Made for 9:16', 'Designed for Reels, TikTok and Stories — not cropped from a landscape video.'] },
        { ar: ['تعليق صوتي', 'بصوت عربي أو إنجليزي، مكتوب لنشاطك ومتزامن مع الصورة.'], en: ['Voiceover', 'An Arabic or English voice, written for your business and timed to the picture.'] },
        { ar: ['ترجمة على الشاشة', 'نص واضح على الشاشة، فيفهم الإعلانَ من يشاهده بلا صوت.'], en: ['On-screen captions', 'Clear text on screen, so the ad works for people watching on mute.'] },
        { ar: ['حتى 4K بـ60 إطاراً', 'صورة حادة وحركة سلسة على أي جوال.'], en: ['Up to 4K at 60fps', 'Sharp picture and smooth motion on any phone.'] },
        { ar: ['شاشاتك الحقيقية', 'نحرّك شاشات موقعك ونظامك الحقيقية بدل لقطات عامة لا تشبهك.'], en: ['Your real screens', 'We animate your actual site and system screens instead of stock footage that looks like no one.'] },
        { ar: ['غلاف جاهز', 'صورة غلاف للفيديو تناسب صفحتك على تيك توك وإنستغرام.'], en: ['A cover, ready', 'A cover image that fits your TikTok and Instagram grid.'] },
      ],
      steps: {
        ar: [['نكتب النص', 'رسالة واحدة واضحة، بجمل قصيرة.'], ['نسجّل الصوت', 'بالعربية أو الإنجليزية.'], ['نحرّك الشاشات', 'لقطة لكل جملة، بإيقاع مريح.'], ['نسلّم الفيديو والغلاف', 'جاهزين للنشر.']],
        en: [['Write the script', 'One clear message, in short lines.'], ['Record the voice', 'In Arabic or English.'], ['Animate the screens', 'A shot for every line, at a comfortable pace.'], ['Deliver video and cover', 'Ready to post.']],
      },
      related: 'video',
      faq: ['videolang', 'start'],
    },
  },
  {
    slug: 'care', icon: 'shield', visual: 'care',
    name: { ar: 'الرعاية الشهرية', en: 'Monthly care' },
    lede: { ar: 'موقعك ونظامك يعملان بلا توقف، وأنت مطمئن.', en: 'Your site and system keep running, and you don’t have to think about it.' },
    points: {
      ar: ['الاستضافة والتحديثات والصيانة', 'كل ما يحتاجه نظامك ليعمل بلا توقف', 'دعم مباشر في أي وقت مع باقة الدعم المباشر', 'اختيارية — موقعك ملكك بدونها'],
      en: ['Hosting, updates and maintenance', 'Everything your system needs to keep running', 'Live support any time with the Live support plan', 'Optional — your site is yours without it'],
    },
    price: { ar: 'من 499 ر.س شهرياً', en: 'From 499 SAR a month' },
    page: {
      title: { ar: 'باقات العناية والدعم الشهري للمواقع والأنظمة | ممر', en: 'Monthly care & support plans | Mamar' },
      desc: { ar: 'باقة العناية بـ499 ر.س شهرياً أو 5,000 ر.س سنوياً: الاستضافة والتحديثات والصيانة. والدعم المباشر بـ2,499 ر.س شهرياً. اختيارية دائماً.', en: 'Care at 499 SAR a month or 5,000 SAR a year: hosting, updates and maintenance. Live support at 2,499 SAR a month. Always optional.' },
      h1: { ar: 'موقعك يعمل دائماً، <em>وأنت مطمئن.</em>', en: 'Your site keeps running — <em>and you don’t have to think about it.</em>' },
      intro: { ar: 'الاستضافة والتحديثات والصيانة وكل ما يحتاجه نظامك ليعمل بلا توقف — في باقة شهرية أو سنوية، اختيارية دائماً.', en: 'Hosting, updates, maintenance and everything your system needs to keep running — in a monthly or yearly plan that’s always optional.' },
      features: [
        { ar: ['الاستضافة', 'موقعك ونظامك على استضافة نتولاها نحن.'], en: ['Hosting', 'Your site and system on hosting we look after.'] },
        { ar: ['التحديثات', 'تحديثات النظام أولاً بأول.'], en: ['Updates', 'System updates as they come.'] },
        { ar: ['الصيانة', 'كل ما يحتاجه نظامك ليعمل بلا توقف.'], en: ['Maintenance', 'Everything your system needs to keep running.'] },
        { ar: ['دعم مباشر', 'مع باقة الدعم المباشر: دعم في أي وقت من الشهر.'], en: ['Live support', 'With the Live support plan: support any time of the month.'] },
      ],
      related: 'plans',
      faq: ['monthly', 'own'],
    },
  },
];

/* ───────────── plans (live price sheet, Oct 2026) ───────────── */
export const PLANS = [
  { code: 'care', name: { ar: 'باقة العناية', en: 'Care' }, monthly: 499, yearly: 5000,
    desc: { ar: 'الاستضافة والتحديثات والصيانة وكل ما يحتاجه نظامك ليعمل بلا توقف.', en: 'Hosting, updates, maintenance and everything your system needs to keep running.' } },
  { code: 'live', name: { ar: 'الدعم المباشر', en: 'Live support' }, monthly: 2499, yearly: 24999,
    desc: { ar: 'كل ما في باقة العناية، مع دعم مباشر في أي وقت من الشهر.', en: 'Everything in Care, plus live support any time of the month.' } },
];

/* ───────────── work ───────────── */
const SRC = JSON.parse(fs.readFileSync(new URL('./projects.source.json', import.meta.url), 'utf8'));
const KIND = { 'Haircube Salon': 'barber', 'Kleza Car Wash': 'wash', 'Eco Car Wash': 'wash', 'Alkhayyel': 'barber', 'High End Care': 'barber',
  'Yazan Car Wash': 'wash', 'Majed Barbershop': 'barber', 'H Alami': 'barber', 'Club Wash': 'wash', 'Jeddah Kart': 'other' };
export const slugOf = (n) => n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export const PROJECTS = SRC.filter((p) => p.name !== 'INVTRA').map((p) => ({ ...p, slug: slugOf(p.name), kind: KIND[p.name] || 'other' }));
export const INVTRA = SRC.find((p) => p.name === 'INVTRA');

export const FILTERS = [
  { id: 'all', ar: 'الكل', en: 'All' },
  { id: 'wash', ar: 'مغاسل سيارات', en: 'Car washes' },
  { id: 'barber', ar: 'صالونات حلاقة', en: 'Barbershops' },
  { id: 'other', ar: 'أخرى', en: 'Other' },
];

export const STACK = ['Claude by Anthropic', 'Cloudflare', 'WhatsApp Business Platform', 'Stripe', 'Moyasar', 'Next.js', 'React', 'GitHub', 'Resend', 'OpenStreetMap', 'Web Push'];

/* ───────────── FAQ (homepage shows the first seven; service pages pick by key) ───────────── */
export const FAQ = {
  own: { ar: ['هل الموقع ملكي فعلاً؟', 'نعم. تحصل على ملفات الموقع كاملة، ولا توجد رسوم منصة شهرية. وإن أردت نقله لجهة أخرى يوماً، فهو لك.'],
    en: ['Do I really own the site?', 'Yes. You get the full site files, and there’s no monthly platform fee. If you ever want to move it elsewhere, it’s yours to take.'] },
  monthly: { ar: ['هل أحتاج اشتراكاً شهرياً؟', 'لا. باقة العناية اختيارية: 499 ر.س شهرياً أو 5,000 ر.س سنوياً، وتشمل الاستضافة والتحديثات والصيانة.'],
    en: ['Do I need a monthly subscription?', 'No. The Care plan is optional — 499 SAR a month or 5,000 SAR a year — and covers hosting, updates and maintenance.'] },
  bookprice: { ar: ['كم سعر نظام الحجز؟', 'التأسيس يبدأ من 3,999 ر.س للباقة الأساسية، ويتحدد السعر النهائي حسب ما تختاره. صمّم نظامك على mamar.site/start وسترى السعر يتغير مع كل خيار.'],
    en: ['How much is the booking system?', 'Setup starts at 3,999 SAR for the Standard package, and the final price depends on what you choose. Build yours at mamar.site/start and watch the price update with every option.'] },
  langs: { ar: ['هل يدعم الموقع العربية والإنجليزية؟', 'نعم، وبشكل صحيح: تخطيط حقيقي من اليمين لليسار، وخطوط عربية مختارة للعربية، واللغة التي يقرأها عملاؤك تظهر أولاً.'],
    en: ['Will my site be in Arabic and English?', 'Yes, properly: real right-to-left layout, Arabic typefaces chosen for Arabic, and the language your customers read shown first.'] },
  insta: { ar: ['هل يمكن لعملائي الحجز من إنستغرام أو خرائط جوجل؟', 'نعم. يحصل نشاطك على رابط حجز خاص مثل mamar.site/b/اسم-نشاطك تضعه في حسابك على إنستغرام أو في خرائط جوجل.'],
    en: ['Can customers book from Instagram or Google Maps?', 'Yes. Your business gets its own booking link, like mamar.site/b/your-name, for your Instagram bio or Google Maps listing.'] },
  offtopic: { ar: ['هل يخرج المساعد الذكي عن موضوع نشاطي؟', 'لا. يجيب فقط عن نشاطك وخدماتك وأسعارك، ويعتذر بلطف عن غير ذلك، ويحوّل العميل إليك حين يطلب التحدث مع شخص.'],
    en: ['Will the AI assistant go off-topic?', 'No. It only answers about your business, services and prices, politely declines everything else, and hands the customer to you when they ask for a person.'] },
  start: { ar: ['كيف نبدأ؟', 'أرسل رسالة على واتساب — صورة لمحلك وجملة عمّا تقدّمه تكفي. وسنخبرك بصراحة إن كان الموقع سيفيدك فعلاً، وكيف سيبدو.'],
    en: ['How do we start?', 'Send a WhatsApp message — a photo of your shop and a sentence about what you do is enough. We’ll tell you honestly whether a website will help, and what it would look like.'] },
  aicost: { ar: ['كم يكلّف تشغيل المساعد؟', 'المساعد مبني على Claude Haiku من Anthropic، والرد الواحد يكلّف أقل من هللة. ونضع حداً يومياً لكل زائر وللموقع كله، فتبقى التكلفة متوقعة.'],
    en: ['What does the assistant cost to run?', 'It’s built on Claude Haiku by Anthropic, and a typical reply costs less than a halala. We also set a daily cap per visitor and per site, so the cost stays predictable.'] },
  appidea: { ar: ['هل تبنون منتجاً مثل إنفيترا لفكرتي؟', 'نعم. أرسل لنا الفكرة على واتساب، وسنخبرك بصراحة ما الذي يجب أن تتضمنه النسخة الأولى.'],
    en: ['Can you build something like INVTRA for my idea?', 'Yes. Send us the idea on WhatsApp, and we’ll tell you honestly what the first version should include.'] },
  pay: { ar: ['هل يدعم الدفع الإلكتروني؟', 'نعم، عبر Stripe أو ميسّر حسب نشاطك، مع إيصال لكل عملية.'],
    en: ['Can it take payments?', 'Yes — with Stripe or Moyasar, depending on your business, with a receipt for every payment.'] },
  staffapp: { ar: ['هل يحتاج الموظفون إلى تثبيت تطبيق؟', 'لا. يفتح الموظف النظام من رابط على جواله، ويسجّل دخوله برقم هويته أو إقامته ورمز سري، ويمكنه إضافته إلى الشاشة الرئيسية ليفتح كتطبيق.'],
    en: ['Do staff need to install an app?', 'No. Staff open the system from a link on their phone and sign in with their ID or iqama number and a PIN — and they can add it to their home screen so it opens like an app.'] },
  cstart: { ar: ['كيف نبدأ؟', 'أرسل رسالة على واتساب: ملف تعريف شركتك أو رابط موقعكم الحالي، وجملة عمّا تحتاجونه. وسنخبرك بصراحة بما يفيدكم أولاً.'],
    en: ['How do we start?', 'Send a WhatsApp message: your company profile or your current website link, and a sentence about what you need. We’ll tell you honestly what will help you most first.'] },
  appvsweb: { ar: ['هل أحتاج تطبيقاً أم يكفي موقع؟', 'إن كان عملاؤك يعودون إليك كثيراً — حجوزات أو طلبات أو عروض — فالتطبيق وإشعاراته يبقيانك على شاشة جوالهم. وإن كانوا يزورونك مرة، فالموقع يكفي، وسنخبرك بصراحة.'],
    en: ['Do I need an app, or is a website enough?', 'If your customers come back often — bookings, orders, offers — an app and its notifications keep you on their home screen. If they visit once, a website is enough, and we’ll tell you honestly.'] },
  android: { ar: ['هل يوجد تطبيق أندرويد؟', 'نبني اليوم تطبيقات آيفون على App Store، ودعم أندرويد على Google Play قادم قريباً.'],
    en: ['Is there an Android version?', 'Today we build iPhone apps for the App Store. Android on Google Play is coming soon.'] },
  videolang: { ar: ['هل الفيديو بالعربية أم بالإنجليزية؟', 'بأيهما تريد: تعليق صوتي وترجمة على الشاشة بالعربية أو بالإنجليزية.'],
    en: ['Arabic or English?', 'Either: voiceover and on-screen captions in Arabic or in English.'] },
};
export const HOME_FAQ = ['own', 'monthly', 'bookprice', 'langs', 'insta', 'offtopic', 'start'];

/* ───────────── the quiz ───────────── */
// Each option adds points to services; the top one is the recommendation, the runner-up the add-on.
export const QUIZ = [
  { q: { ar: 'ما نوع نشاطك؟', en: 'What kind of business do you run?' }, key: 'kind', opts: [
    { ar: 'صالون أو حلاقة', en: 'Salon or barbershop', s: { booking: 3, websites: 1 } },
    { ar: 'مغسلة أو عناية بالسيارات', en: 'Car wash or detailing', s: { booking: 3, websites: 1 } },
    { ar: 'مطعم أو مقهى', en: 'Restaurant or café', s: { websites: 2, 'promo-videos': 2 } },
    { ar: 'عيادة أو مركز خدمات', en: 'Clinic or service centre', s: { booking: 2, 'ai-assistant': 2 } },
    { ar: 'متجر أو منتج', en: 'Shop or product', s: { websites: 2, 'web-apps': 2 } },
    { ar: 'شركة أو مكتب هندسي أو مقاولات', en: 'Company, engineering office or contractor', s: { companies: 4, websites: 1 } },
    { ar: 'شيء آخر', en: 'Something else', s: { websites: 2 } },
  ] },
  { q: { ar: 'ما أكثر ما يعيقك اليوم؟', en: 'What’s holding you back most today?' }, key: 'pain', opts: [
    { ar: 'العملاء لا يجدوننا على الإنترنت', en: 'Customers can’t find us online', s: { websites: 3, 'promo-videos': 1 } },
    { ar: 'الحجز بالاتصال والواتساب يأخذ وقتي', en: 'Phone and WhatsApp bookings eat my time', s: { booking: 4 } },
    { ar: 'نفس الأسئلة تتكرر كل يوم', en: 'The same questions, every day', s: { 'ai-assistant': 4 } },
    { ar: 'أحتاج نظاماً أو تطبيقاً خاصاً', en: 'I need my own system or app', s: { 'web-apps': 4, 'iphone-apps': 2, companies: 2 } },
  ] },
  { q: { ar: 'هل لديك موقع اليوم؟', en: 'Do you have a website today?' }, key: 'site', opts: [
    { ar: 'لا', en: 'No', s: { websites: 3 } },
    { ar: 'نعم، لكنه قديم أو لا يعجبني', en: 'Yes, but it’s old or I don’t like it', s: { websites: 2 } },
    { ar: 'نعم، وأنا راضٍ عنه', en: 'Yes, and I’m happy with it', s: { websites: -3, care: 1 } },
  ] },
  { q: { ar: 'ما الذي تريده أولاً؟', en: 'What do you want first?' }, key: 'goal', opts: [
    { ar: 'مظهر احترافي يثق به العميل', en: 'A professional look customers trust', s: { websites: 3 } },
    { ar: 'حجوزات أكثر وأسهل', en: 'More bookings, more easily', s: { booking: 3 } },
    { ar: 'رد على العملاء على مدار الساعة', en: 'Replies to customers around the clock', s: { 'ai-assistant': 3 } },
    { ar: 'ظهور على تيك توك وإنستغرام', en: 'Showing up on TikTok and Instagram', s: { 'promo-videos': 3 } },
    { ar: 'تطبيق في جوالات عملائي', en: 'An app on my customers’ phones', s: { 'iphone-apps': 4 } },
  ] },
];
