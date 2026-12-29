/* ==========================================================
   MAMAR — interactions for the marketing pages
   Everything here is progressive: the pages read fine without it.
   ========================================================== */
(function () {
  'use strict';

  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };
  var root = document.documentElement;
  var lang = root.lang === 'en' ? 'en' : 'ar';
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var store = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
  };

  /* ---------- language: remember the choice; keep your place when switching ---------- */
  if (location.pathname === '/' && store.get('mamar-lang') === 'en' && !/\bmamar\.site\b|localhost/.test(document.referrer)) {
    location.replace('/en/' + location.hash);
    return;
  }
  $$('[data-lang]').forEach(function (a) {
    a.addEventListener('click', function () {
      store.set('mamar-lang', a.getAttribute('data-lang'));
      try { sessionStorage.setItem('mamar-scroll', String(window.scrollY / Math.max(1, document.documentElement.scrollHeight))); } catch (e) {}
    });
  });
  try {
    var keep = sessionStorage.getItem('mamar-scroll');
    if (keep !== null && !location.hash) {
      sessionStorage.removeItem('mamar-scroll');
      window.addEventListener('load', function () { window.scrollTo(0, parseFloat(keep) * document.documentElement.scrollHeight); });
    }
  } catch (e) {}

  /* ---------- header + menu ---------- */
  var hd = $('#hd');
  var first = $('.or'), tint = $('meta[name="theme-color"]');
  function chrome() {
    if (!hd) return;
    hd.classList.toggle('stuck', window.scrollY > 12);
    if (!first) return;
    var over = first.getBoundingClientRect().bottom > hd.offsetHeight;
    root.classList.toggle('at-or', over);
    if (over === hd.classList.contains('hd--or')) return;
    hd.classList.toggle('hd--or', over); tint.content = over ? '#D2421B' : '#FFFFFF';
  }
  window.addEventListener('scroll', chrome, { passive: true }); chrome();

  var burg = $('#burg'), menu = $('#menu');
  function setMenu(open) {
    if (!burg || !menu) return;
    menu.hidden = !open; burg.setAttribute('aria-expanded', open ? 'true' : 'false');
    root.classList.toggle('menu-open', open);
  }
  if (burg) burg.addEventListener('click', function () { setMenu(menu.hidden); });
  if (menu) $$('a', menu).forEach(function (a) { a.addEventListener('click', function () { setMenu(false); }); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && menu && !menu.hidden) setMenu(false); });

  /* ---------- the drawn examples and ad video play while they're on screen ---------- */
  if ('IntersectionObserver' in window) {
    var vio = new IntersectionObserver(function (es) {
      es.forEach(function (en) {
        var v = en.target, video = $('video', v);
        if (en.isIntersecting) v.classList.add('play');
        if (!video) return;
        if (en.isIntersecting) {
          if (!video.src && video.dataset.src) video.src = video.dataset.src;
          if (!reduced) { var p = video.play(); if (p && p.catch) p.catch(function () {}); }
        } else video.pause();
      });
    }, { threshold: 0.3 });
    $$('.v').forEach(function (v) { vio.observe(v); });
  }

  /* ---------- the arcade: one arch open at a time ---------- */
  $$('[data-arcade]').forEach(function (el) {
    var arches = $$('.arch', el), caps = $$('.arcade__caps p', el), cur = 0, timer = null, seen = true;
    var swipe = window.matchMedia('(max-width: 699px)').matches;
    arches.forEach(function (x, i) { if (x.classList.contains('on')) cur = i; });
    function open(i) {
      if (i === cur) return;
      cur = i;
      arches.forEach(function (x, k) { x.classList.toggle('on', k === i); });
      caps.forEach(function (x, k) { x.classList.toggle('on', k === i); x.toggleAttribute('aria-hidden', k !== i); if (k !== i) x.setAttribute('aria-hidden', 'true'); });
    }
    if (swipe) {                                            // a phone swipes through them; the caption follows
      if (!('IntersectionObserver' in window)) return;
      var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) open(arches.indexOf(e.target)); }); }, { root: $('.arcade__row', el), threshold: 0.7 });
      arches.forEach(function (x) { io.observe(x); });
      return;
    }
    function stop() { clearInterval(timer); timer = null; }
    arches.forEach(function (x, i) {
      x.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') { stop(); open(i); } });
      x.addEventListener('focus', function () { if (x.matches(':focus-visible')) { stop(); open(i); } });
      // by touch, the first tap opens an arch and the second visits the site
      var wasOpen = true;
      x.addEventListener('pointerdown', function (e) { wasOpen = e.pointerType === 'mouse' || i === cur; stop(); });
      x.addEventListener('click', function (e) { if (!wasOpen) { e.preventDefault(); wasOpen = true; open(i); } });
    });
    // it walks through the sites by itself until someone touches it
    if (reduced || !('IntersectionObserver' in window)) return;
    new IntersectionObserver(function (es) { seen = es[0].isIntersecting; }, { threshold: 0.4 }).observe(el);
    timer = setInterval(function () { if (seen && !document.hidden) open((cur + 1) % arches.length); }, 4200);
  });

  /* ---------- the price calculator ---------- */
  $$('[data-calc]').forEach(function (form) {
    var out = $('[data-total]', form), base = +form.getAttribute('data-base'), shown = null, raf = 0;
    var fmt = function (n) { return Math.round(n).toLocaleString('en-US'); };
    function sum() { return $$('input', form).reduce(function (n, x) { return n + (x.checked ? +x.value : 0); }, base); }
    function show(to) {
      cancelAnimationFrame(raf);
      if (reduced || shown === null) { shown = to; out.textContent = fmt(to); return; }
      var from = shown, t0 = performance.now();
      (function tick(t) {
        var k = Math.min(1, Math.max(0, (t - t0) / 450)); k = 1 - Math.pow(1 - k, 3);
        shown = from + (to - from) * k; out.textContent = fmt(shown);
        if (k < 1) raf = requestAnimationFrame(tick);
      })(t0);
    }
    form.addEventListener('change', function () { show(sum()); });
    show(sum());                                            // the browser may have restored ticks after a Back
  });

  /* ---------- the first screen: a booking made on the left lands on the owner's list ---------- */
  $$('[data-live]').forEach(function (duo) {
    var frame = $('iframe', duo), list = $('ul', duo), fly = $('.or__fly', duo), services = [];
    import('/platform/api.js').then(function (a) { return a.rpc('pub_business', { slug: 'ward-barber' }); })
      .then(function (d) { services = d.services || []; }).catch(function () {});
    window.addEventListener('message', function (e) {
      if (e.origin === location.origin && e.source === frame.contentWindow && e.data && e.data.type === 'mamar:booked') arrive(e.data);
    });
    function arrive(d) {
      var s = services.filter(function (x) { return x.id === d.service_id; })[0];
      var li = document.createElement('li'), t = document.createElement('time'), who = document.createElement('span'), what = document.createElement('small');
      t.textContent = new Date(d.starts_at).toLocaleTimeString(lang === 'ar' ? 'ar-SA' : 'en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Riyadh' });
      who.textContent = list.getAttribute('data-new');
      what.textContent = s ? (lang === 'ar' ? s.name_ar || s.name_en : s.name_en || s.name_ar) || '' : '';
      var day = function (x, o) { return new Date(x).toLocaleDateString(lang === 'ar' ? 'ar-SA' : 'en-US', Object.assign({ timeZone: 'Asia/Riyadh' }, o)); };
      if (day(d.starts_at) !== day(Date.now())) what.textContent += (lang === 'ar' ? '، ' : ', ') + day(d.starts_at, { weekday: 'long' });
      who.appendChild(what); li.append(t, who); li.className = 'new';
      function land() {
        dot.style.opacity = 0;
        var old = $('.new', list); if (old) old.className = '';
        list.prepend(li); if (list.children.length > 4) list.lastElementChild.remove();
      }
      var path = $('path', fly), dot = $('circle', fly);
      if (reduced) { land(); return; }
      var b = duo.getBoundingClientRect(), from = $('.or__c .or__door', duo).getBoundingClientRect(), to = $('.or__o .or__door', duo).getBoundingClientRect();
      var stacked = to.top > from.bottom;
      var x1 = from.left + from.width / 2 - b.left, y1 = from.top + (stacked ? from.height * 0.6 : 60) - b.top, x2 = to.left + to.width / 2 - b.left, y2 = to.top + 60 - b.top;
      path.setAttribute('d', 'M' + x1 + ' ' + y1 + 'Q' + (x1 + x2) / 2 + ' ' + (stacked ? (y1 + y2) / 2 : Math.min(y1, y2) - 170) + ' ' + x2 + ' ' + y2);
      var len = path.getTotalLength(), t0 = performance.now();
      dot.style.opacity = 1;
      (function step(now) {
        var k = Math.min(1, Math.max(0, (now - t0) / 950)), z = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2, p = path.getPointAtLength(len * z);
        dot.setAttribute('cx', p.x); dot.setAttribute('cy', p.y);
        if (k < 1) requestAnimationFrame(step); else land();
      })(t0);
    }
  });

  /* ---------- the work: each sheet arrives as an arch and flattens as it fills the screen ---------- */
  (function () {
    var sheets = $$('.sh'), queued = false;
    if (reduced || !sheets.length) return;
    function paint() {
      queued = false;
      var bar = hd ? hd.offsetHeight : 0, H = window.innerHeight - bar, tops = sheets.map(function (x) { return x.getBoundingClientRect().top - bar; });
      if (tops[0] > H * 1.2 || tops[tops.length - 1] < -H) return;
      sheets.forEach(function (x, i) {
        var k = Math.max(0, Math.min(1, tops[i] / H)), next = i + 1 < tops.length ? Math.max(0, Math.min(1, 1 - tops[i + 1] / H)) : 0;
        x.firstElementChild.style.setProperty('--r', (k * 42).toFixed(2) + 'vh');
        $('img', x).style.transform = 'scale(' + (1 + k * 0.16 + next * 0.08).toFixed(4) + ')';
      });
    }
    function queue() { if (!queued) { queued = true; requestAnimationFrame(paint); } }
    window.addEventListener('scroll', queue, { passive: true }); window.addEventListener('resize', queue); paint();
  })();

  /* ---------- open the real AI assistant ---------- */
  function openChat() {
    if (window.mamarChat) { window.mamarChat.open(); return; }
    document.addEventListener('mamar-chat-ready', function () { window.mamarChat.open(); }, { once: true });
  }
  $$('[data-open-chat]').forEach(function (b) { b.addEventListener('click', openChat); });

  /* ---------- the quiz ---------- */
  var dlg = $('#quiz'), dataEl = $('#quizData');
  if (dlg && dataEl) {
    var Q = JSON.parse(dataEl.textContent), body = $('#quizBody'), bar = $('#quizBar');
    var answers = [], preGoal = null, step = 0;
    var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); };
    var arrowSvg = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true" data-dir><path d="M9 6l6 6-6 6"/></svg>';
    var waSvg = $('.hd .btn svg') ? $('.hd .btn svg').outerHTML : '';

    function renderStep() {
      var q = Q.q[step];
      bar.style.width = (step / Q.q.length * 100) + '%';
      var chosen = answers[step] != null ? answers[step] : (q.key === 'goal' ? preGoal : null);
      body.innerHTML = '<div class="quiz__step">'
        + '<span class="quiz__n">' + (step + 1) + ' ' + Q.t.of + ' ' + Q.q.length + '</span>'
        + '<h3 class="quiz__q">' + esc(q.q) + '</h3>'
        + '<div class="quiz__opts">' + q.opts.map(function (o, i) {
          return '<button type="button" class="quiz__opt' + (chosen === i ? ' on' : '') + '" data-i="' + i + '"><b>' + String.fromCharCode(65 + i) + '</b><span>' + esc(o.t) + '</span>' + arrowSvg + '</button>';
        }).join('') + '</div>'
        + (step > 0 ? '<button type="button" class="quiz__back" data-back>' + Q.t.back + '</button>' : '')
        + '</div>';
      $$('.quiz__opt', body).forEach(function (b) {
        b.addEventListener('click', function () {
          answers[step] = +b.getAttribute('data-i');
          b.classList.add('on');
          setTimeout(function () { step++; step < Q.q.length ? renderStep() : renderResult(); }, reduced ? 0 : 160);
        });
      });
      var back = $('[data-back]', body); if (back) back.addEventListener('click', function () { step--; renderStep(); });
      var first = $('.quiz__opt.on', body) || $('.quiz__opt', body); if (first) first.focus({ preventScroll: true });
    }

    function renderResult() {
      bar.style.width = '100%';
      var score = {};
      Q.q.forEach(function (q, i) { var s = q.opts[answers[i]].s; Object.keys(s).forEach(function (k) { score[k] = (score[k] || 0) + s[k]; }); });
      var ranked = Object.keys(score).filter(function (k) { return Q.services[k]; }).sort(function (a, b) { return score[b] - score[a]; });
      if (!ranked.length) ranked = ['websites'];
      var top = ranked[0], adds = ranked.slice(1).filter(function (k) { return score[k] > 0; }).slice(0, 2);
      var S = Q.services[top];
      var lines = [Q.t.msg].concat(Q.q.map(function (q, i) { return Q.t.k[q.key] + ': ' + q.opts[answers[i]].t; }));
      lines.push(Q.t.rec + ': ' + S.name + (adds.length ? ' + ' + adds.map(function (k) { return Q.services[k].name; }).join(' + ') : ''));
      var waUrl = 'https://wa.me/' + Q.wa + '?text=' + encodeURIComponent(lines.join('\n'));
      body.innerHTML = '<div class="quiz__res quiz__step">'
        + '<span class="lbl"><i></i>' + Q.t.result + '</span>'
        + '<div class="quiz__rec"><span class="scard__ic">' + S.svg + '</span><b>' + esc(S.name) + '</b></div>'
        + '<p class="quiz__why">' + esc(S.lede) + '</p>'
        + (adds.length ? '<div class="quiz__then"><span>' + Q.t.then + ':</span>' + adds.map(function (k) { var x = Q.services[k]; return '<a href="' + x.url + '">' + x.svg + esc(x.name) + '</a>'; }).join('') + '</div>' : '')
        + '<div class="quiz__act">'
        + '<a class="btn btn--wa btn--lg" href="' + waUrl + '" target="_blank" rel="noopener">' + waSvg + '<span>' + Q.t.send + '</span></a>'
        + (top === 'booking' ? '<a class="btn btn--acc" href="' + (Q.start || '/start/') + '">' + Q.t.build + '</a>' : '')
        + '<a class="btn btn--ghost" href="' + S.url + '">' + Q.t.more + ': ' + esc(S.name) + '</a>'
        + '</div>'
        + '<button type="button" class="quiz__again" data-again>' + Q.t.again + '</button></div>';
      $('[data-again]', body).addEventListener('click', function () { answers = []; step = 0; renderStep(); });
    }

    function openQuiz(goal) {
      answers = []; step = 0; preGoal = goal == null ? null : goal;
      renderStep();
      if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
      root.classList.add('quiz-open');
    }
    function closeQuiz() { if (dlg.close) dlg.close(); else dlg.removeAttribute('open'); }
    dlg.addEventListener('close', function () { root.classList.remove('quiz-open'); });
    dlg.addEventListener('click', function (e) { if (e.target === dlg) closeQuiz(); });           // tap outside the card
    $$('[data-quiz-close]', dlg).forEach(function (b) { b.addEventListener('click', closeQuiz); });
    $$('[data-quiz-start]').forEach(function (b) {
      b.addEventListener('click', function () { var g = b.getAttribute('data-goal'); openQuiz(g == null ? null : +g); });
    });
  }

  /* ---------- "your first message" → WhatsApp ---------- */
  $$('[data-compose]').forEach(function (form) {
    var tx = $('textarea', form);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var text = tx.value.trim();
      if (!text) { tx.focus(); return; }
      window.open('https://wa.me/966559797724?text=' + encodeURIComponent(text), '_blank', 'noopener');
    });
  });

  /* ---------- footer year ---------- */
  $$('[data-year]').forEach(function (y) { y.textContent = new Date().getFullYear(); });
})();
