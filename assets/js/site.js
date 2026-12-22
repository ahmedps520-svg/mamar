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

  /* ---------- theme ---------- */
  function setTheme(t) {
    root.setAttribute('data-theme', t);
    store.set('mamar-theme', t);
    var m = $('meta[name="theme-color"]'); if (m) m.setAttribute('content', t === 'light' ? '#F6F3ED' : '#0D101B');
  }
  $$('#themeBtn, [data-theme-toggle]').forEach(function (b) {
    b.addEventListener('click', function () { setTheme(root.getAttribute('data-theme') === 'light' ? 'dark' : 'light'); });
  });
  if (root.getAttribute('data-theme') === 'light') setTheme('light');

  /* ---------- header + menu ---------- */
  var hd = $('#hd');
  function chrome() { if (hd) hd.classList.toggle('stuck', window.scrollY > 12); }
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

  /* ---------- reveal on scroll + start the little UIs only while they're on screen ---------- */
  // (.rv only starts hidden under html.js, set in <head>; the head drops it again if this file never gets here)
  window.__mamarReveal = true;
  var revs = $$('.rv, .wy');
  if (reduced || !('IntersectionObserver' in window)) revs.forEach(function (el) { el.classList.add('in'); });
  else {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } });
    }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
    revs.forEach(function (el) { io.observe(el); });
  }

  var vids = $$('.v');
  if ('IntersectionObserver' in window) {
    var vio = new IntersectionObserver(function (es) {
      es.forEach(function (en) {
        var v = en.target, on = en.isIntersecting && !reduced;
        v.classList.toggle('play', on || reduced);
        var video = $('video', v);
        if (!video) return;
        if (en.isIntersecting) {
          if (!video.src && video.dataset.src) video.src = video.dataset.src;
          if (!reduced) { var p = video.play(); if (p && p.catch) p.catch(function () {}); }
        } else video.pause();
      });
    }, { threshold: 0.25 });
    vids.forEach(function (v) { vio.observe(v); });
  } else vids.forEach(function (v) { v.classList.add('play'); });

  /* ---------- looping animations pause while they're off screen (.off → animation-play-state: paused) ---------- */
  if ('IntersectionObserver' in window) {
    var aio = new IntersectionObserver(function (es) {
      es.forEach(function (en) { en.target.classList.toggle('off', !en.isIntersecting); });
    });
    $$('.hero, .marquee, .why__grid, .mani, .compose').forEach(function (el) { aio.observe(el); });
  }

  /* ---------- the hero card's rotating answer (waits while the hero is off screen or the tab is hidden) ---------- */
  var tw = $('.tw'), hero = $('.hero');
  if (tw && !reduced) {
    var words = []; try { words = JSON.parse(tw.getAttribute('data-words')); } catch (e) {}
    var wi = 0;
    (function cycle() {
      if (document.hidden || (hero && hero.classList.contains('off'))) { setTimeout(cycle, 800); return; }
      var w = words[wi % words.length], n = w.length;
      // erase, then type the next one
      var erase = setInterval(function () {
        n--; tw.textContent = w.slice(0, Math.max(0, n));
        if (n <= 0) {
          clearInterval(erase); wi++; var next = words[wi % words.length], k = 0;
          var type = setInterval(function () {
            k++; tw.textContent = next.slice(0, k);
            if (k >= next.length) { clearInterval(type); setTimeout(cycle, 2200); }
          }, 70);
        }
      }, 38);
    })();
  }

  /* ---------- carousels (phones): dots, counter, arrows ---------- */
  $$('[data-car]').forEach(function (car) {
    var track = $('.car__track', car), dotsEl = $('[data-car-dots]', car), nEl = $('[data-car-n]', car);
    if (!track) return;
    var items = [], cur = 0, cio = null;
    function visible() { return $$(':scope > *', track).filter(function (c) { return !c.classList.contains('out'); }); }
    function paint() {
      if (dotsEl) $$('i', dotsEl).forEach(function (d, i) { d.classList.toggle('on', i === cur); });
      if (nEl) nEl.innerHTML = '<b>' + String(cur + 1).padStart(2, '0') + '</b> / ' + String(items.length).padStart(2, '0');
    }
    function setup() {
      items = visible(); cur = 0;
      if (dotsEl) dotsEl.innerHTML = items.map(function () { return '<i></i>'; }).join('');
      if (cio) cio.disconnect();
      if ('IntersectionObserver' in window) {
        cio = new IntersectionObserver(function (es) {
          es.forEach(function (en) { if (en.isIntersecting) { cur = items.indexOf(en.target); paint(); } });
        }, { root: track, threshold: 0.6 });
        items.forEach(function (c) { cio.observe(c); });
      }
      paint();
    }
    function go(d) {
      var i = Math.max(0, Math.min(items.length - 1, cur + d));
      var el = items[i]; if (!el) return;
      // scroll the track only (never the page), the same way in both directions
      var tr = track.getBoundingClientRect(), r = el.getBoundingClientRect();
      track.scrollBy({ left: (r.left + r.width / 2) - (tr.left + tr.width / 2), behavior: reduced ? 'auto' : 'smooth' });
    }
    var prev = $('[data-car-prev]', car), next = $('[data-car-next]', car);
    if (prev) prev.addEventListener('click', function () { go(-1); });
    if (next) next.addEventListener('click', function () { go(1); });
    car._setup = setup; setup();
  });

  /* ---------- work filters ---------- */
  var grid = $('#wgrid');
  $$('[data-filter]').forEach(function (b) {
    b.addEventListener('click', function () {
      var f = b.getAttribute('data-filter');
      $$('[data-filter]').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
      if (!grid) return;
      $$('.wcard', grid).forEach(function (c) {
        var show = f === 'all' || c.getAttribute('data-kind') === f;
        c.classList.toggle('out', !show);
        if (show) c.classList.add('in');
      });
      grid.scrollLeft = 0;
      var car = grid.closest('[data-car]'); if (car && car._setup) car._setup();
    });
  });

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
    var waSvg = $('.fab-wa svg') ? $('.fab-wa svg').outerHTML : '';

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
    $$('[data-fill]', form).forEach(function (b) {
      b.addEventListener('click', function () { tx.value = b.getAttribute('data-fill'); tx.focus(); });
    });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var text = tx.value.trim();
      if (!text) { tx.focus(); tx.animate && tx.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(0)' }], { duration: 260 }); return; }
      window.open('https://wa.me/966559797724?text=' + encodeURIComponent(text), '_blank', 'noopener');
    });
  });

  /* ---------- the manifesto types itself out once ---------- */
  var mani = $('[data-type]');
  if (mani && !reduced && 'IntersectionObserver' in window) {
    var spans = $$('span', mani), full = spans.map(function (s) { return s.textContent; });
    spans.forEach(function (s) { s.textContent = ' '; });
    var mio = new IntersectionObserver(function (es) {
      if (!es[0].isIntersecting) return; mio.disconnect();
      var li = 0, ci = 0;
      (function tick() {
        if (li >= spans.length) return;
        ci++; spans[li].textContent = full[li].slice(0, ci) || ' ';
        if (ci >= full[li].length) { li++; ci = 0; setTimeout(tick, 260); } else setTimeout(tick, 22);
      })();
    }, { threshold: 0.4 });
    mio.observe(mani);
  }

  /* ---------- footer year ---------- */
  $$('[data-year]').forEach(function (y) { y.textContent = new Date().getFullYear(); });
})();
