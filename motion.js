/* =========================================================
   The Fight Framework — motion.js
   Vanilla JS. Uses GSAP ScrollTrigger and Lenis (local copies) when they load,
   and falls back to plain scroll maths and native scrolling when they don't.
   All content is visible without this file. No audio, no video.
   ========================================================= */
(function () {
  'use strict';

  var doc = document.documentElement;
  var reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var finePointer = !!(window.matchMedia && window.matchMedia('(pointer: fine)').matches);
  var hasST = !!(window.gsap && window.ScrollTrigger);
  var mm = hasST && typeof window.gsap.matchMedia === 'function' ? window.gsap.matchMedia() : null;
  var lenis = null;

  // ---- Motion gate ---------------------------------------------------------
  doc.classList.remove('motion-pending');
  if (!reduce) doc.classList.add('motion-ready');

  if (hasST) { try { window.gsap.registerPlugin(window.ScrollTrigger); } catch (e) { hasST = false; } }

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }
  function safe(name, fn) { try { fn(); } catch (e) { if (window.console) console.warn('[motion] ' + name + ' skipped:', e); } }

  // ---- Smooth scroll (Lenis — fine-pointer desktop only to keep mobile main-thread lean) ----
  if (!reduce && finePointer && typeof window.Lenis === 'function') {
    try {
      lenis = new window.Lenis({
        duration: 1.15,
        easing: function (t) { return Math.min(1, 1.001 - Math.pow(2, -10 * t)); },
        smoothWheel: true
      });
      if (hasST) {
        lenis.on('scroll', window.ScrollTrigger.update);
        window.gsap.ticker.add(function (time) { lenis.raf(time * 1000); });
        window.gsap.ticker.lagSmoothing(0);
      } else {
        var lenisRaf = function (time) { lenis.raf(time); requestAnimationFrame(lenisRaf); };
        requestAnimationFrame(lenisRaf);
      }
    } catch (e) { lenis = null; }
  }

  // ---- Scroll-linked progress helper --------------------------------------
  // progress 0 when the element top reaches `a` of the viewport, 1 when its bottom reaches `b`.
  var scrubbers = [];
  function scrub(el, a, b, cb) {
    if (!el) return;
    if (reduce) { cb(1); return; }
    if (hasST && mm) {
      mm.add('(prefers-reduced-motion: no-preference)', function () {
        var st = window.ScrollTrigger.create({
          trigger: el,
          start: 'top ' + (a * 100) + '%',
          end: 'bottom ' + (b * 100) + '%',
          onUpdate: function (s) { cb(s.progress); },
          onRefresh: function (s) { cb(s.progress); }
        });
        return function () { st.kill(); cb(1); };
      });
    } else if (hasST) {
      window.ScrollTrigger.create({
        trigger: el,
        start: 'top ' + (a * 100) + '%',
        end: 'bottom ' + (b * 100) + '%',
        onUpdate: function (s) { cb(s.progress); },
        onRefresh: function (s) { cb(s.progress); }
      });
    } else {
      scrubbers.push({ el: el, a: a, b: b, cb: cb });
    }
  }
  function runScrubbers() {
    if (!scrubbers.length) return;
    var vh = window.innerHeight;
    scrubbers.forEach(function (s) {
      var r = s.el.getBoundingClientRect();
      var range = r.height + (s.a - s.b) * vh;
      var p = range > 0 ? (s.a * vh - r.top) / range : 1;
      s.cb(clamp(p, 0, 1));
    });
  }

  // ---- Header: compact, theme swap, progress bar --------------------------
  var header = $('[data-header]');
  var bar = $('[data-progress]');
  var themed = $all('[data-theme]');

  function updateHeader() {
    if (!header) return;
    var hr = header.getBoundingClientRect();
    var probe = hr.bottom - 8;
    var light = false;
    for (var i = 0; i < themed.length; i++) {
      var r = themed[i].getBoundingClientRect();
      if (r.top <= probe && r.bottom > probe) { light = themed[i].getAttribute('data-theme') === 'light'; break; }
    }
    var drawerOpen = drawer && !drawer.hidden;
    header.classList.toggle('is-light', light && !drawerOpen);
    header.classList.toggle('is-compact', window.scrollY > 40);
    if (bar) {
      var max = document.documentElement.scrollHeight - window.innerHeight;
      var p = max > 0 ? clamp(window.scrollY / max, 0, 1) : 0;
      bar.style.transform = 'scaleX(' + p.toFixed(4) + ')';
    }
  }

  // Any reveal element that is on screen or already scrolled past is shown,
  // even if an observer never fired (for example after a long anchor jump).
  var pendingReveals = [];
  function reveal(el) {
    if (el.classList.contains('is-in')) return;
    el.classList.add('is-in');
    var d = parseFloat(getComputedStyle(el).getPropertyValue('--d')) || 0;
    setTimeout(function () { el.classList.add('is-settled'); }, 1200 + d * 1000);
  }
  function sweepReveals() {
    if (!pendingReveals.length) return;
    var vh = window.innerHeight;
    pendingReveals = pendingReveals.filter(function (el) {
      if (el.classList.contains('is-in')) return false;
      if (el.getBoundingClientRect().top < vh * 0.96) { reveal(el); return false; }
      return true;
    });
  }

  var ticking = false;
  var onScrollExtras = [];
  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () {
      ticking = false;
      updateHeader();
      runScrubbers();
      sweepReveals();
      onScrollExtras.forEach(function (fn) { fn(); });
    });
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);

  // ---- Reveals -------------------------------------------------------------
  var reveals = $all('[data-reveal]');
  pendingReveals = reveals.slice();
  function showAll() { reveals.forEach(reveal); }

  if (reduce || !('IntersectionObserver' in window)) {
    showAll();
  } else {
    var rio = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { reveal(e.target); rio.unobserve(e.target); }
      });
    }, { rootMargin: '0px 0px -6% 0px', threshold: 0.01 });
    reveals.forEach(function (el) { rio.observe(el); });

    // Safety net: anything already on screen after load is shown regardless.
    window.addEventListener('load', function () {
      setTimeout(function () {
        var vh = window.innerHeight;
        reveals.forEach(function (el) {
          var r = el.getBoundingClientRect();
          if (r.top < vh && r.bottom > 0) reveal(el);
        });
      }, 1200);
    });
  }

  // ---- Anchor links (with or without Lenis), offset for the sticky header ---
  function scrollToTarget(target) {
    var offset = (header ? header.offsetHeight : 64) + 12;
    if (lenis) {
      lenis.scrollTo(target === 'top' ? 0 : target, { offset: target === 'top' ? 0 : -offset });
    } else if (target === 'top') {
      window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
    } else {
      var y = target.getBoundingClientRect().top + window.scrollY - offset;
      window.scrollTo({ top: Math.max(0, y), behavior: reduce ? 'auto' : 'smooth' });
    }
  }

  document.addEventListener('click', function (e) {
    var a = e.target.closest ? e.target.closest('a[href^="#"]') : null;
    if (!a) return;
    var href = a.getAttribute('href');
    var id = href.slice(1);
    if (!id) { e.preventDefault(); return; }
    var target = id === 'top' ? 'top' : document.getElementById(id);
    if (!target) { if (a.hasAttribute('data-placeholder-link')) e.preventDefault(); return; }
    e.preventDefault();
    closeDrawer(false);
    scrollToTarget(target);
    var focusEl = target === 'top' ? document.getElementById('top') : target;
    if (focusEl) {
      if (!focusEl.hasAttribute('tabindex')) focusEl.setAttribute('tabindex', '-1');
      setTimeout(function () { focusEl.focus({ preventScroll: true }); }, reduce ? 0 : 900);
    }
    if (history.replaceState) history.replaceState(null, '', href);
  });

  // ---- Mobile drawer -------------------------------------------------------
  var menuBtn = $('[data-menu-btn]');
  var drawer = $('[data-drawer]');
  if (drawer) $all('.drawer__list li', drawer).forEach(function (li, i) { li.style.setProperty('--i', i); });

  function openDrawer() {
    if (!drawer || !menuBtn) return;
    drawer.style.setProperty('--drawer-top', Math.max(0, header.getBoundingClientRect().bottom) + 'px');
    drawer.hidden = false;
    drawer.classList.remove('is-anim'); void drawer.offsetWidth; drawer.classList.add('is-anim');
    menuBtn.setAttribute('aria-expanded', 'true');
    menuBtn.setAttribute('aria-label', 'Close menu');
    header.classList.remove('is-light');
    document.body.style.overflow = 'hidden';
    if (lenis) lenis.stop();
    var first = $('a', drawer);
    if (first) first.focus();
  }
  function closeDrawer(returnFocus) {
    if (!drawer || drawer.hidden) return;
    drawer.hidden = true;
    menuBtn.setAttribute('aria-expanded', 'false');
    menuBtn.setAttribute('aria-label', 'Open menu');
    document.body.style.overflow = '';
    if (lenis) lenis.start();
    if (returnFocus !== false) menuBtn.focus();
    updateHeader();
  }
  if (menuBtn && drawer) {
    menuBtn.addEventListener('click', function () { if (drawer.hidden) openDrawer(); else closeDrawer(); });
    drawer.addEventListener('click', function (e) { if (e.target === drawer) closeDrawer(); });
    document.addEventListener('keydown', function (e) {
      if (drawer.hidden) return;
      if (e.key === 'Escape') { closeDrawer(); return; }
      if (e.key === 'Tab') {
        var f = $all('a, button', drawer).concat([menuBtn]);
        var i = f.indexOf(document.activeElement);
        if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
      }
    });
    window.addEventListener('resize', function () { if (window.innerWidth >= 900) closeDrawer(false); });
  }

  // ---- Hero: slow strike-angle lines (canvas) ------------------------------
  // Thin parallel lines set at the lean of the G1 logo's strike bars, with a few
  // faint travellers and an occasional Blood Orange strike gliding along one line.
  safe('strikes', function () {
    var canvas = $('[data-strikes]');
    if (!canvas || !canvas.getContext) return;
    var ctx = canvas.getContext('2d');
    var hero = canvas.closest('.hero');
    var W = 0, H = 0, dpr = 1, running = false, visible = true, raf = 0;
    var mx = 0, my = 0, tx = 0, ty = 0;

    // Lean taken from the logo bars: 35 across for every 57 up.
    var len0 = Math.sqrt(35 * 35 + 57 * 57);
    var ux = 35 / len0, uy = -57 / len0;      // along the line (up and to the right)
    var nx = -uy, ny = ux;                    // across the lines
    var SP = 58;                              // spacing between lines

    var travellers = [];
    for (var i = 0; i < 9; i++) {
      travellers.push({ k: (i * 7) % 15 - 4, s: (i * 0.137) % 1, v: 0.012 + (i % 4) * 0.004, l: 70 + (i % 3) * 50 });
    }
    var strikes = [
      { k: 3, period: 11, offset: 0.0 },
      { k: 7, period: 13, offset: 5.5 }
    ];

    function geom() {
      var desktop = W >= 1000;
      return {
        cx: desktop ? W * 0.72 : W * 0.6,
        cy: H * 0.45,
        L: Math.sqrt(W * W + H * H)
      };
    }
    function linePoint(g, k, s) {
      // s from -1 to 1 along the line; k = line index across.
      var ox = g.cx + nx * k * SP + tx, oy = g.cy + ny * k * SP + ty;
      return { x: ox + ux * s * g.L * 0.5, y: oy + uy * s * g.L * 0.5 };
    }
    function fade(alpha) {
      var gr = ctx.createLinearGradient(0, 0, W, 0);
      var desktop = W >= 1000;
      gr.addColorStop(0, 'rgba(245,241,234,0)');
      gr.addColorStop(desktop ? 0.38 : 0.1, 'rgba(245,241,234,0)');
      gr.addColorStop(desktop ? 0.75 : 0.7, 'rgba(245,241,234,' + alpha + ')');
      gr.addColorStop(1, 'rgba(245,241,234,' + alpha * 0.6 + ')');
      return gr;
    }

    function frame(time) {
      var t = time / 1000;
      tx += (mx - tx) * 0.04; ty += (my - ty) * 0.04;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      var g = geom();
      var small = W < 760;

      // Static field of lines
      ctx.lineWidth = 1;
      ctx.strokeStyle = fade(small ? 0.06 : 0.085);
      ctx.beginPath();
      for (var k = -14; k <= 14; k++) {
        var a = linePoint(g, k, -1), b = linePoint(g, k, 1);
        ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
      }
      ctx.stroke();

      // Faint travellers moving up the lines
      ctx.strokeStyle = fade(small ? 0.2 : 0.3);
      ctx.lineCap = 'round';
      ctx.beginPath();
      travellers.forEach(function (tr) {
        var s = ((tr.s + t * tr.v) % 1) * 2 - 1;
        var p = linePoint(g, tr.k, s);
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - ux * tr.l, p.y - uy * tr.l);
      });
      ctx.stroke();

      // Occasional orange strike: a short sheared bar that glides and fades
      strikes.forEach(function (st) {
        var c = ((t + st.offset) % st.period) / st.period;  // 0..1 through its cycle
        if (c > 0.42) return;
        var q = c / 0.42;
        var e = 1 - Math.pow(1 - q, 3);
        var alpha = Math.sin(Math.PI * q) * (small ? 0.35 : 0.5);
        var p = linePoint(g, st.k, -0.35 + e * 0.6);
        var len = small ? 46 : 64, thick = small ? 7 : 9;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = '#E4572E';
        ctx.beginPath();
        // parallelogram: two edges along the lean, flat top and bottom like the logo bars
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x + thick * 2.2, p.y);
        ctx.lineTo(p.x + thick * 2.2 + ux * len, p.y + uy * len);
        ctx.lineTo(p.x + ux * len, p.y + uy * len);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      });
    }

    function loop(time) { if (!running) return; frame(time); raf = requestAnimationFrame(loop); }
    function start() { if (running || reduce) return; running = true; raf = requestAnimationFrame(loop); }
    function stop() { running = false; cancelAnimationFrame(raf); }
    function resize() {
      var r = hero.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = r.width; H = r.height;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      if (reduce || !running) frame(2400); // still frame
    }

    resize();
    window.addEventListener('resize', resize);
    if (reduce || !finePointer) return;
    setTimeout(function () {
      if ('IntersectionObserver' in window) {
        new IntersectionObserver(function (e) {
          visible = e[0].isIntersecting;
          if (visible && !document.hidden) start(); else stop();
        }).observe(hero);
      } else { start(); }
    }, 350);
    document.addEventListener('visibilitychange', function () { if (document.hidden) stop(); else if (visible) start(); });
    hero.addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'mouse') return;
      var r = hero.getBoundingClientRect();
      mx = ((e.clientX - r.left) / r.width - 0.5) * -18;
      my = ((e.clientY - r.top) / r.height - 0.5) * -12;
    });
  });

  // ---- Hero: report rows arrive one by one, then a slow highlight sweeps down ----
  safe('report', function () {
    var card = $('[data-report]');
    if (!card || reduce) return;
    var rows = $all('.report__areas li', card);
    var list = $('.report__list', card);
    var sweep = $('.report__sweep', card);
    card.classList.add('is-armed');
    var base = 700;
    rows.forEach(function (li, i) {
      setTimeout(function () { li.classList.add('is-on'); }, base + i * 130);
    });
    function setSweep() {
      if (!list || !sweep) return;
      sweep.style.height = (rows[0] ? rows[0].offsetHeight : 40) + 'px';
      card.style.setProperty('--sweep-y', Math.max(0, list.offsetHeight - (rows[0] ? rows[0].offsetHeight : 40)) + 'px');
    }
    var sweepAt = base + rows.length * 130 + 500;
    setTimeout(function () {
      setSweep();
      card.classList.add('is-sweeping');
    }, sweepAt);
    // Failsafe: rows are never left hidden.
    setTimeout(function () { rows.forEach(function (li) { li.classList.add('is-on'); }); }, 3200);
    window.addEventListener('resize', setSweep);
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (e) {
        if (sweep) sweep.style.animationPlayState = e[0].isIntersecting ? 'running' : 'paused';
      }).observe(card);
    }
  });

  // ---- Gaps: icon micro-animations only while visible ---------------------
  safe('gaps', function () {
    var tiles = $all('[data-live]');
    if (reduce) return;
    if (!('IntersectionObserver' in window)) { tiles.forEach(function (t) { t.classList.add('is-live'); }); return; }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { e.target.classList.toggle('is-live', e.isIntersecting); });
    }, { threshold: 0.15 });
    tiles.forEach(function (t) { io.observe(t); });
  });

  // ---- How it works: connector path drawn on scroll -----------------------
  safe('steps', function () {
    var wrap = $('[data-steps]');
    if (!wrap) return;
    var svg = $('.steps__svg', wrap);
    var base = $('[data-steps-base]', wrap);
    var draw = $('[data-steps-draw]', wrap);
    var items = $all('[data-step]', wrap);
    var nodes = $all('[data-step-node]', wrap);
    var total = 0, fracs = [], last = reduce ? 1 : 0;
    var NS = 'http://www.w3.org/2000/svg';

    function centre(n) {
      var w = wrap.getBoundingClientRect();
      var r = n.getBoundingClientRect();
      return { x: r.left - w.left + r.width / 2, y: r.top - w.top + r.height / 2 };
    }
    function layout() {
      var w = wrap.getBoundingClientRect();
      svg.setAttribute('viewBox', '0 0 ' + w.width + ' ' + w.height);
      svg.setAttribute('width', w.width);
      svg.setAttribute('height', w.height);
      var pts = nodes.map(centre);
      var desktop = window.innerWidth >= 1000;
      var segs = [];
      for (var i = 1; i < pts.length; i++) {
        var a = pts[i - 1], b = pts[i];
        if (desktop) {
          var dx = b.x - a.x;
          segs.push('C ' + (a.x + dx * 0.5) + ' ' + a.y + ', ' + (b.x - dx * 0.5) + ' ' + b.y + ', ' + b.x + ' ' + b.y);
        } else {
          segs.push('L ' + b.x + ' ' + b.y);
        }
      }
      var d = 'M ' + pts[0].x + ' ' + pts[0].y + ' ' + segs.join(' ');
      base.setAttribute('d', d);
      draw.setAttribute('d', d);
      total = draw.getTotalLength();
      var tmp = document.createElementNS(NS, 'path');
      svg.appendChild(tmp);
      fracs = [0];
      for (var j = 1; j < pts.length; j++) {
        tmp.setAttribute('d', 'M ' + pts[0].x + ' ' + pts[0].y + ' ' + segs.slice(0, j).join(' '));
        fracs.push(total ? tmp.getTotalLength() / total : 1);
      }
      svg.removeChild(tmp);
      draw.style.strokeDasharray = total + ' ' + total;
      paint(last);
    }
    function paint(p) {
      last = p;
      draw.style.strokeDashoffset = (total * (1 - p)).toFixed(2);
      items.forEach(function (it, i) { it.classList.toggle('is-lit', p >= fracs[i] - 0.015); });
    }

    if (!reduce) wrap.classList.add('is-scrubbed');
    layout();
    var rt;
    window.addEventListener('resize', function () {
      clearTimeout(rt);
      rt = setTimeout(function () { layout(); if (hasST) window.ScrollTrigger.refresh(); }, 150);
    });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(layout);
    window.addEventListener('load', layout);
    scrub(wrap, 0.8, 0.62, paint);
  });

  // ---- Enquiry diagram: line draws step by step, a dot travels the flow ----
  safe('flow', function () {
    var flow = $('[data-flow]');
    if (!flow) return;
    var items = $all('li', flow);
    var NS = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'sys__lines');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    var track = document.createElementNS(NS, 'path'); track.setAttribute('class', 'track');
    var line = document.createElementNS(NS, 'path'); line.setAttribute('class', 'draw');
    var dot = document.createElementNS(NS, 'circle'); dot.setAttribute('class', 'dot'); dot.setAttribute('r', '4');
    svg.appendChild(track); svg.appendChild(line); svg.appendChild(dot);
    flow.insertBefore(svg, flow.firstChild);

    var total = 0, fracs = [], progress = reduce ? 1 : 0, played = reduce, visible = false, loopRaf = 0;

    function badge(li) {
      var f = flow.getBoundingClientRect(), r = li.getBoundingClientRect();
      var wide = window.innerWidth >= 1000;
      var off = wide ? 18 : 16, top = wide ? 18 : 15;
      return { x: r.left - f.left + off + 14, y: r.top - f.top + top + 14 };
    }
    function layout() {
      var f = flow.getBoundingClientRect();
      svg.setAttribute('viewBox', '0 0 ' + f.width + ' ' + f.height);
      svg.setAttribute('width', f.width); svg.setAttribute('height', f.height);
      var pts = items.map(badge);
      var d = 'M ' + pts[0].x + ' ' + pts[0].y;
      for (var i = 1; i < pts.length; i++) d += ' L ' + pts[i].x + ' ' + pts[i].y;
      track.setAttribute('d', d); line.setAttribute('d', d);
      total = line.getTotalLength();
      fracs = [0];
      var acc = 0;
      for (var j = 1; j < pts.length; j++) {
        acc += Math.sqrt(Math.pow(pts[j].x - pts[j - 1].x, 2) + Math.pow(pts[j].y - pts[j - 1].y, 2));
        fracs.push(total ? acc / total : 1);
      }
      line.style.strokeDasharray = total + ' ' + total;
      paint(progress);
    }
    function placeDot(p) {
      if (!total) return;
      var pt = line.getPointAtLength(clamp(p, 0, 1) * total);
      dot.setAttribute('cx', pt.x); dot.setAttribute('cy', pt.y);
    }
    function paint(p) {
      progress = p;
      line.style.strokeDashoffset = (total * (1 - p)).toFixed(2);
      items.forEach(function (li, i) { li.classList.toggle('is-lit', p >= fracs[i] - 0.002); });
      placeDot(p);
      dot.style.opacity = (p > 0 && p < 1) ? '1' : '0';
    }
    function travel() {
      // After the first draw, a dot keeps travelling the flow slowly while it is on screen.
      if (reduce) return;
      var t0 = null, dur = 5200, pause = 1400;
      function tick(ts) {
        if (!visible) { loopRaf = 0; return; }
        if (t0 === null) t0 = ts;
        var k = (ts - t0) % (dur + pause);
        var q = Math.min(1, k / dur);
        var e = q < .5 ? 2 * q * q : 1 - Math.pow(-2 * q + 2, 2) / 2;
        placeDot(e);
        dot.style.opacity = q >= 1 ? '0' : (q < 0.04 ? String(q / 0.04) : (q > 0.96 ? String((1 - q) / 0.04) : '1'));
        loopRaf = requestAnimationFrame(tick);
      }
      if (!loopRaf) loopRaf = requestAnimationFrame(tick);
    }
    function start() {
      if (played) { travel(); return; }
      played = true;
      var t0 = null, dur = 2800;
      function tick(ts) {
        if (t0 === null) t0 = ts;
        var k = Math.min(1, (ts - t0) / dur);
        var e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
        paint(e);
        if (k < 1) requestAnimationFrame(tick); else setTimeout(travel, 600);
      }
      requestAnimationFrame(tick);
    }

    if (!reduce) flow.classList.add('is-armed');
    layout();
    if (reduce) { dot.style.display = 'none'; return; }
    var rt;
    window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(layout, 150); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(layout);
    window.addEventListener('load', layout);
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es) {
        visible = es[0].isIntersecting;
        if (visible) start();
      }, { threshold: 0.4 }).observe(flow);
    } else { visible = true; start(); }
    // Safety net: if the diagram was scrolled past without the observer firing, show it complete.
    onScrollExtras.push(function () {
      if (!played && flow.getBoundingClientRect().bottom < 0) { played = true; paint(1); }
    });
  });

  // ---- Audit: the seven rows fill in sequence on scroll -------------------
  safe('score', function () {
    var list = $('[data-score]');
    if (!list) return;
    var rows = $all('li', list);
    if (!reduce) list.classList.add('is-scrubbed');
    scrub(list, 0.88, 0.62, function (p) {
      rows.forEach(function (li, i) { li.classList.toggle('is-on', p >= (i / rows.length) * 0.92 + 0.02); });
    });
  });

  // ---- Very subtle parallax -------------------------------------------------
  safe('parallax', function () {
    if (reduce) return;
    $all('[data-parallax]').forEach(function (el) {
      var f = parseFloat(el.getAttribute('data-parallax')) || 0;
      var sec = el.closest('section') || el.parentElement;
      scrub(sec, 1, 0, function (p) {
        el.style.transform = 'translate3d(0,' + ((p - 0.5) * f * sec.offsetHeight).toFixed(1) + 'px,0)';
      });
    });
  });

  // ---- FAQ: smooth accordion (keeps native <details>) ----------------------
  safe('faq', function () {
    var list = $all('[data-faq] details');
    if (reduce || !Element.prototype.animate) return;
    var ease = 'cubic-bezier(.16,1,.3,1)';
    list.forEach(function (d) {
      var summary = $('summary', d);
      var body = $('.faq__body', d);
      var anim = null;
      summary.addEventListener('click', function (e) {
        e.preventDefault();
        if (anim) anim.cancel();
        var startH = d.offsetHeight;
        var closedH = summary.offsetHeight + (d.offsetHeight - d.clientHeight);
        if (!d.open) {
          d.open = true;
          var endH = d.offsetHeight;
          anim = d.animate({ height: [startH + 'px', endH + 'px'] }, { duration: 520, easing: ease });
          if (body) body.animate({ opacity: [0, 1], transform: ['translateY(-6px)', 'none'] }, { duration: 520, easing: ease });
          anim.onfinish = function () { anim = null; refreshST(); };
        } else {
          anim = d.animate({ height: [startH + 'px', closedH + 'px'] }, { duration: 420, easing: ease });
          if (body) body.animate({ opacity: [1, 0] }, { duration: 260, easing: 'ease-out', fill: 'forwards' });
          anim.onfinish = function () { d.open = false; anim = null; refreshST(); };
        }
      });
    });
    function refreshST() { if (hasST) window.ScrollTrigger.refresh(); onScroll(); }
  });

  // ---- Mobile sticky button: hidden while another booking button is on screen ----
  safe('mobile-cta', function () {
    var cta = $('[data-mobile-cta]');
    if (!cta || !('IntersectionObserver' in window)) return;
    var others = $all('a.btn--primary').filter(function (a) { return !cta.contains(a) && !(drawer && drawer.contains(a)) && !a.classList.contains('site-header__cta'); });
    var vis = new Set();
    if (window.scrollY < 200) cta.classList.add('is-hidden');
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) vis.add(e.target); else vis.delete(e.target); });
      cta.classList.toggle('is-hidden', vis.size > 0);
    }, { threshold: 0 });
    others.forEach(function (c) { io.observe(c); });
  });

  // ---- Start ---------------------------------------------------------------
  updateHeader();
  runScrubbers();
  if (hasST) {
    window.addEventListener('load', function () { window.ScrollTrigger.refresh(); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { window.ScrollTrigger.refresh(); });
  }
})();
