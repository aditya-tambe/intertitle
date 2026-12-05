/* Intertitle · onboarding prototype
   - horizontal card track with a hand-rolled spring + velocity fling
   - live colour pairing (CSS vars + SVG duotone filter tweened together)
   - TMDB-backed "three films" picker with live search
   - fake Letterboxd import */
(() => {
  'use strict';

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const IMG = (size, p) => (p ? `https://image.tmdb.org/t/p/${size}${p}` : '');
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  const rmq = matchMedia('(prefers-reduced-motion: reduce)');
  let reduce = rmq.matches;
  rmq.addEventListener('change', (e) => { reduce = e.matches; });

  /* ------------------------------------------------------------------ */
  /* palettes                                                            */
  /* ------------------------------------------------------------------ */
  const PALETTES = [
    { name: 'matinee',     blurb: 'butter & cobalt',   paper: '#FBE38E', ink: '#2F4FC8', pop: '#F0642F', deep: '#141F5C' },
    { name: 'night bus',   blurb: 'sodium & midnight', paper: '#E4EE78', ink: '#241E58', pop: '#FF6FA3', deep: '#0B0926' },
    { name: 'technicolor', blurb: 'cream & lipstick',  paper: '#FBEBD3', ink: '#BA1B2B', pop: '#1F8B5B', deep: '#45070F' },
    { name: 'last reel',   blurb: 'silver & soot',     paper: '#ECE7DC', ink: '#1D1C21', pop: '#E3A52B', deep: '#000000' },
    { name: 'drive-in',    blurb: 'peach & pine',      paper: '#FFCBB0', ink: '#0F5849', pop: '#F7D046', deep: '#03261E' },
  ];
  const KEYS = ['paper', 'ink', 'pop', 'deep'];
  const hex2rgb = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const rgbStr = (c) => `rgb(${c.map((v) => Math.round(v)).join(',')})`;
  const toSet = (p) => Object.fromEntries(KEYS.map((k) => [k, hex2rgb(p[k])]));

  const root = document.documentElement;
  const duoFuncs = $$('#duo-map feFuncR, #duo-map feFuncG, #duo-map feFuncB');
  const floods = $$('.flood');
  let colours = toSet(PALETTES[0]);
  let palRaf = 0;

  function applyColours(c) {
    for (const k of KEYS) root.style.setProperty(`--${k}`, rgbStr(c[k]));
    // posterize bands: shadows → deep, darks → ink, mids → pop, highs → paper
    const bands = [c.deep, c.ink, c.ink, c.pop, c.paper, c.paper];
    duoFuncs.forEach((f, ch) => f.setAttribute('tableValues', bands.map((b) => (b[ch] / 255).toFixed(4)).join(' ')));
    floods.forEach((f) => f.setAttribute('flood-color', rgbStr(c[f.dataset.k])));
  }

  function setPalette(n, instant) {
    state.palette = n;
    $$('.swatch').forEach((b, k) => b.setAttribute('aria-pressed', String(k === n)));
    const from = colours;
    const to = toSet(PALETTES[n]);
    cancelAnimationFrame(palRaf);
    if (instant || reduce || document.hidden) { colours = to; applyColours(to); return; }
    const t0 = performance.now();
    const D = 720;
    const tick = (now) => {
      const t = clamp((now - t0) / D, 0, 1);
      const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      const c = {};
      for (const k of KEYS) c[k] = from[k].map((v, j) => v + (to[k][j] - v) * e);
      colours = c;
      applyColours(c);
      if (t < 1) palRaf = requestAnimationFrame(tick);
    };
    palRaf = requestAnimationFrame(tick);
    clearTimeout(palWatch);
    palWatch = setTimeout(() => { cancelAnimationFrame(palRaf); colours = to; applyColours(to); }, D + 250);
  }
  let palWatch = 0;

  /* ------------------------------------------------------------------ */
  /* state                                                               */
  /* ------------------------------------------------------------------ */
  const state = { i: 0, palette: 0, picks: [], imported: false, fresh: false };
  const stage = $('#stage');
  const track = $('#track');
  const cards = $$('.card', track);
  const N = cards.length;
  const live = $('#live');
  const STEP_NAMES = ['hello', 'pick your colours', 'three films you love', 'bring your history', 'done'];
  const announce = (msg) => { live.textContent = ''; setTimeout(() => { live.textContent = msg; }, 30); };

  /* ------------------------------------------------------------------ */
  /* TMDB                                                                */
  /* ------------------------------------------------------------------ */
  // Offline snapshot (js/fallback.js) so cards never look empty when /api/tmdb is slow or down.
  const FB = window.INTERTITLE_FALLBACK || { films: [], trending: [], logos: {} };
  const fbFilm = (id) => FB.films.concat(FB.trending).find((f) => f.id === id) || null;

  const cache = new Map();
  const TIMEOUT = 6000;
  function tmdb(path, params = {}, signal) {
    const q = new URLSearchParams(params).toString();
    const url = `/api/tmdb/${path}${q ? `?${q}` : ''}`;
    if (!signal && cache.has(url)) return cache.get(url);
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(new DOMException('timeout', 'TimeoutError')), TIMEOUT);
    if (signal) {
      if (signal.aborted) ctl.abort(signal.reason);
      else signal.addEventListener('abort', () => ctl.abort(signal.reason), { once: true });
    }
    const p = fetch(url, { signal: ctl.signal })
      .then((r) => { if (!r.ok) throw new Error(`tmdb ${r.status}`); return r.json(); })
      .finally(() => clearTimeout(timer));
    if (!signal) { cache.set(url, p); p.catch(() => cache.delete(url)); }
    return p;
  }
  const filmFrom = (m) => ({
    id: m.id, title: m.title || m.name || 'untitled', year: (m.release_date || '').slice(0, 4),
    poster: m.poster_path, backdrop: m.backdrop_path,
  });
  function loadImg(img, src) {
    if (!src) return;
    img.decoding = 'async';
    img.addEventListener('load', () => img.classList.add('ok'), { once: true });
    img.src = src;
  }

  /* ------------------------------------------------------------------ */
  /* build: giant type, ticks, swatches                                  */
  /* ------------------------------------------------------------------ */
  $$('.giant').forEach((h) => {
    const lines = h.dataset.text.split('|');
    let ci = 0;
    const inner = document.createElement('span');
    inner.className = 'gi';
    inner.setAttribute('aria-hidden', 'true');
    lines.forEach((line) => {
      const l = document.createElement('span');
      l.className = 'gl';
      for (const ch of line) {
        const s = document.createElement('span');
        s.className = 'ch';
        s.style.setProperty('--ci', ci++);
        s.textContent = ch === ' ' ? ' ' : ch;
        l.append(s);
      }
      inner.append(l);
    });
    const sr = document.createElement('span');
    sr.className = 'sr-only';
    sr.textContent = lines.join(' ');
    h.append(sr, inner);
  });

  cards.forEach((c, k) => {
    const ol = $('.ticks', c);
    for (let j = 0; j < N; j++) {
      const li = document.createElement('li');
      if (j === k) li.className = 'on';
      else if (j < k) li.className = 'done';
      ol.append(li);
    }
  });

  const swWrap = $('#swatches');
  PALETTES.forEach((p, k) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'swatch';
    b.style.cssText = `--sp:${p.paper};--si:${p.ink};--so:${p.pop};--k:${k}`;
    b.setAttribute('aria-pressed', String(k === 0));
    b.setAttribute('aria-label', `${p.name}: ${p.blurb}`);
    b.innerHTML = `<span class="chips" aria-hidden="true"><i></i><i></i></span><span class="nm" aria-hidden="true">${p.name}</span><span class="bl" aria-hidden="true">${p.blurb}</span><span class="ck" aria-hidden="true">✓</span>`;
    b.addEventListener('click', () => {
      if (state.palette === k) return;
      setPalette(k);
      announce(`${p.name} — ${p.blurb}. the whole stack is recoloured.`);
    });
    swWrap.append(b);
  });

  /* ------------------------------------------------------------------ */
  /* layout + fit text                                                   */
  /* ------------------------------------------------------------------ */
  let cw = 375, ch = 812, gap = 14, step = cw + gap, offset = 0;
  let x = 0, v = 0, target = 0, running = false, lastT = 0;
  const posFor = (i) => offset - i * step;

  function fitAll() {
    $$('.giant').forEach((h) => {
      const inner = $('.gi', h);
      h.style.fontSize = '100px';
      const w = inner.offsetWidth || 1;
      const avail = (cw - 32) * (parseFloat(h.dataset.fit) || 0.9);
      h.style.fontSize = `${Math.min(300, (100 * avail) / w).toFixed(1)}px`;
    });
  }

  function layout() {
    const W = innerWidth, H = innerHeight;
    if (W >= 900) {
      ch = Math.round(Math.min(812, H - 96));
      cw = Math.round((ch * 375) / 812);
      gap = 44;
    } else {
      cw = W; ch = H; gap = 14;
    }
    step = cw + gap;
    offset = (W - cw) / 2;
    root.style.setProperty('--cw', `${cw}px`);
    root.style.setProperty('--ch', `${ch}px`);
    root.style.setProperty('--gap', `${gap}px`);
    fitAll();
    x = target = posFor(state.i);
    v = 0;
    render();
  }

  function render() {
    track.style.transform = `translate3d(${x.toFixed(2)}px,0,0)`;
    const vc = innerWidth / 2;
    const par = reduce ? 0 : 1;
    for (let k = 0; k < N; k++) {
      const d = (x + k * step + cw / 2 - vc) / step;
      const s = cards[k].style;
      s.setProperty('--d', (clamp(d, -2, 2) * par).toFixed(4));
      s.setProperty('--ad', Math.min(1, Math.abs(d)).toFixed(4));
    }
  }

  /* ------------------------------------------------------------------ */
  /* spring                                                              */
  /* ------------------------------------------------------------------ */
  const K = 230;                       // stiffness
  const C = 2 * Math.sqrt(K) * 0.8;   // slightly under-damped → a little overshoot
  function loop(now) {
    if (!running) return;
    let dt = Math.min(0.05, (now - lastT) / 1000 || 0.016);
    lastT = now;
    const sub = 4;
    dt /= sub;
    for (let s = 0; s < sub; s++) {
      const a = -K * (x - target) - C * v;
      v += a * dt;
      x += v * dt;
    }
    if (Math.abs(v) < 4 && Math.abs(x - target) < 0.4) { x = target; v = 0; running = false; }
    render();
    if (running) requestAnimationFrame(loop);
  }
  function springTo(t) {
    target = t;
    if (reduce || document.hidden) { x = t; v = 0; running = false; render(); return; }
    if (!running) { running = true; lastT = performance.now(); requestAnimationFrame(loop); }
    // watchdog: if frames stop arriving (hidden/throttled tab), settle instead of freezing mid-way
    clearTimeout(watchdog);
    const chk = () => {
      if (!running) return;
      if (performance.now() - lastT > 160) { running = false; x = target; v = 0; render(); return; }
      watchdog = setTimeout(chk, 160);
    };
    watchdog = setTimeout(chk, 160);
  }
  let watchdog = 0;

  /* ------------------------------------------------------------------ */
  /* navigation                                                          */
  /* ------------------------------------------------------------------ */
  const onEnter = {};
  function setActive(n, dir) {
    const changed = n !== state.i;
    state.i = n;
    cards.forEach((c, k) => {
      const on = k === n;
      c.inert = !on;
      c.classList.toggle('is-active', on);
    });
    if (changed || dir === 0) {
      enter(cards[n], dir);
      if (onEnter[n]) onEnter[n]();
    }
  }
  // Entrance choreography is a bonus: content is fully visible without the .enter class, and the class is
  // always removed afterwards, so throttled/paused animations (background tabs) can never leave a card blank.
  function enter(card, dir) {
    clearTimeout(card._enterT);
    card.classList.remove('enter');
    if (reduce || document.hidden) return;
    card.style.setProperty('--from', `${(dir || 1) * 90}px`);
    card.style.setProperty('--fromdeg', `${(dir || 1) * 3}deg`);
    void card.offsetWidth;
    card.classList.add('enter');
    card._enterT = setTimeout(() => card.classList.remove('enter'), 2400);
  }
  function go(n, opts = {}) {
    n = clamp(n, 0, N - 1);
    const dir = Math.sign(n - state.i) || 0;
    if (n !== state.i) {
      setActive(n, dir);
      announce(`step ${n + 1} of ${N}: ${STEP_NAMES[n]}`);
      if (opts.focus !== false) {
        const h = $('.giant', cards[n]);
        h.focus({ preventScroll: true });
      }
    }
    springTo(posFor(n));
  }

  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-next],[data-prev]');
    if (!t) return;
    go(state.i + (t.hasAttribute('data-next') ? 1 : -1));
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { closeMenu(); closeSheet(); return; }
    if (e.target.closest('input, textarea')) return;
    if (!$('.sheet').hidden || !menu.hidden) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); go(state.i + 1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); go(state.i - 1); }
  });

  /* ------------------------------------------------------------------ */
  /* drag + fling                                                        */
  /* ------------------------------------------------------------------ */
  let drag = null;
  let suppressClick = false;
  stage.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || e.target.closest('input, .sheet, .sheet-scrim')) return;
    drag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, x0: x, lock: null, samples: [[performance.now(), e.clientX]] };
  });
  stage.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
    if (!drag.lock) {
      if (Math.hypot(dx, dy) < 8) return;
      drag.lock = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
      if (drag.lock === 'x') {
        try { stage.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
        stage.classList.add('dragging');
        running = false;
        drag.x0 = x;
        drag.sx = e.clientX;
      }
    }
    if (drag.lock !== 'x') return;
    e.preventDefault();
    let nx = drag.x0 + (e.clientX - drag.sx);
    const max = posFor(0), min = posFor(N - 1);
    if (nx > max) nx = max + (nx - max) * 0.32;          // rubber band
    if (nx < min) nx = min + (nx - min) * 0.32;
    x = nx;
    const now = performance.now();
    drag.samples.push([now, e.clientX]);
    while (drag.samples.length > 2 && now - drag.samples[0][0] > 90) drag.samples.shift();
    render();
  });
  function endDrag(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag;
    drag = null;
    if (d.lock !== 'x') return;
    stage.classList.remove('dragging');
    suppressClick = true;
    setTimeout(() => { suppressClick = false; }, 0);
    const s0 = d.samples[0], s1 = d.samples[d.samples.length - 1];
    const dt = (s1[0] - s0[0]) / 1000;
    v = dt > 0.008 ? (s1[1] - s0[1]) / dt : 0;
    if (performance.now() - s1[0] > 80) v = 0;            // finger paused before release
    const projected = x + v * 0.2;
    let n = Math.round((offset - projected) / step);
    n = clamp(n, state.i - 1, state.i + 1);
    go(n, { focus: false });
  }
  stage.addEventListener('pointerup', endDrag);
  stage.addEventListener('pointercancel', endDrag);
  window.addEventListener('click', (e) => {
    if (suppressClick) { e.stopPropagation(); e.preventDefault(); suppressClick = false; }
  }, true);

  // desktop: clicking a dimmed neighbour brings it into focus (inert cards don't receive the click)
  // remember whether the press began on the active card: a button there may already have moved us on by
  // the time this click bubbles up, and we must not read that as "clicked the neighbour"
  let downOnActive = false;
  stage.addEventListener('pointerdown', (e) => { downOnActive = !!e.target.closest('.card.is-active'); }, true);
  stage.addEventListener('click', (e) => {
    if (e.detail === 0 || downOnActive || e.target.closest('.card.is-active')) return; // detail 0 = keyboard activation
    const rel = e.clientX - x;
    const k = Math.floor(rel / step);
    if (k >= 0 && k < N && rel - k * step <= cw && k !== state.i) go(k);
  });

  /* ------------------------------------------------------------------ */
  /* menu                                                                */
  /* ------------------------------------------------------------------ */
  const menu = $('#menu');
  let menuBtn = null;
  function openMenu(btn) {
    menuBtn = btn;
    const r = btn.getBoundingClientRect();
    menu.style.top = `${r.bottom + 6}px`;
    menu.style.right = `${Math.max(10, innerWidth - r.right)}px`;
    menu.hidden = false;
    btn.setAttribute('aria-expanded', 'true');
    $('button', menu).focus();
  }
  function closeMenu(refocus = true) {
    if (menu.hidden) return;
    menu.hidden = true;
    if (menuBtn) { menuBtn.setAttribute('aria-expanded', 'false'); if (refocus) menuBtn.focus({ preventScroll: true }); }
  }
  $$('.menu-btn').forEach((b) => b.addEventListener('click', (e) => {
    e.stopPropagation();
    if (menu.hidden) openMenu(b); else closeMenu();
  }));
  menu.addEventListener('click', (e) => {
    const b = e.target.closest('[data-go]');
    if (!b) return;
    closeMenu(false);
    go(+b.dataset.go);
  });
  document.addEventListener('pointerdown', (e) => { if (!menu.hidden && !e.target.closest('#menu, .menu-btn')) closeMenu(false); });

  /* ------------------------------------------------------------------ */
  /* art                                                                 */
  /* ------------------------------------------------------------------ */
  // Known paths render immediately from the snapshot; the API is only asked when the snapshot lacks one.
  $$('img[data-movie]').forEach(async (img) => {
    const id = +img.dataset.movie;
    const poster = img.dataset.kind === 'poster';
    const size = poster ? 'w780' : 'w1280';
    const f = fbFilm(id);
    const known = f && (poster ? f.poster : f.backdrop);
    if (known) { loadImg(img, IMG(size, known)); return; }
    try {
      const m = await tmdb(`movie/${id}`);
      loadImg(img, IMG(size, poster ? m.poster_path : m.backdrop_path));
    } catch (_) { /* art is decorative; the coloured shape stays */ }
  });
  (async () => {
    let paths = (FB.logos && FB.logos.strip389) || [];
    if (!paths.length) {
      try {
        const d = await tmdb('movie/389/images', { include_image_language: 'en,null' });
        paths = (d.backdrops || []).filter((b) => !b.iso_639_1).slice(0, 8).map((b) => b.file_path);
      } catch (_) { /* decorative */ }
    }
    const pick = [paths[1], paths[3], paths[5]].map((p, k) => p || paths[k]).filter(Boolean);
    $$('#strip img').forEach((img, k) => pick[k] && loadImg(img, IMG('w780', pick[k])));
  })();

  /* ------------------------------------------------------------------ */
  /* 3 · three films                                                     */
  /* ------------------------------------------------------------------ */
  const CLASSICS = [3777, 14696, 129, 843, 496243, 670, 238, 76, 389, 37165];
  const grid = $('#grid');
  const gridWrap = $('#grid-wrap');
  const input = $('#q');
  const clearBtn = $('.c3 .clear');
  const counter = $('#counter');
  const slots = $$('.c3 .slot');
  const nextLbl3 = $('.c3 [data-next] .lbl');
  const searchStatus = $('#search-status');
  const films = new Map();
  let baseList = [];
  const rot = (id) => (((id * 9301 + 49297) % 233280) / 233280 - 0.5) * 6;

  function interleave(c, t) {
    c = c.slice(); t = t.slice();
    const out = [];
    const seen = new Set();
    // 2 classics, 1 trending
    while (c.length || t.length) {
      for (const f of [c.shift(), c.shift(), t.shift()]) {
        if (f && f.poster && !seen.has(f.id)) { seen.add(f.id); out.push(f); }
      }
    }
    return out;
  }
  let gridTouched = false;
  async function loadBase() {
    // 1) snapshot first, so the picker is never empty
    baseList = interleave(CLASSICS.map(fbFilm).filter(Boolean), FB.trending || []);
    if (baseList.length) renderGrid(baseList);
    else grid.innerHTML = '<p class="empty">rolling the reels…</p>';
    // 2) live data replaces it, unless the person has already started picking/scrolling
    const [classics, trending] = await Promise.all([
      Promise.all(CLASSICS.map((id) => fbFilm(id) || tmdb(`movie/${id}`).then(filmFrom).catch(() => null))),
      tmdb('trending/movie/week').then((d) => d.results || []).catch(() => null),
    ]);
    if (!trending) {
      if (!baseList.length) grid.innerHTML = '<p class="empty">the projector jammed (no connection). try search in a sec?</p>';
      return;
    }
    const live = interleave(classics.filter(Boolean), trending.map(filmFrom));
    if (!live.length) return;
    baseList = live;
    if (!input.value.trim() && !gridTouched) renderGrid(baseList);
  }
  gridWrap.addEventListener('scroll', () => { gridTouched = true; }, { passive: true });

  function renderGrid(list) {
    grid.textContent = '';
    if (!list.length) {
      grid.innerHTML = '<p class="empty">nothing. not even a straight-to-dvd sequel. try another spelling?</p>';
      return;
    }
    const frag = document.createDocumentFragment();
    list.forEach((f, k) => {
      films.set(f.id, f);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'poster';
      b.dataset.id = f.id;
      b.style.setProperty('--r', `${rot(f.id).toFixed(2)}deg`);
      b.style.setProperty('--k', k);
      b.setAttribute('aria-label', `${f.title}${f.year ? ` (${f.year})` : ''}`);
      b.innerHTML = `<span class="pimg"><img class="duo" alt="" loading="lazy" src="${IMG('w342', f.poster)}"></span><span class="pt" aria-hidden="true">${esc(f.title)}</span><span class="pn" aria-hidden="true"></span>`;
      frag.append(b);
    });
    grid.append(frag);
    syncPicks();
    // drop the deal-in animation once it's done (never leave posters stuck at frame 0 in a throttled tab)
    grid.classList.remove('settled');
    clearTimeout(grid._settleT);
    if (document.hidden || reduce) grid.classList.add('settled');
    else grid._settleT = setTimeout(() => grid.classList.add('settled'), 1400);
  }

  function syncPicks() {
    const ids = state.picks.map((p) => p.id);
    $$('.poster', grid).forEach((b) => {
      const k = ids.indexOf(+b.dataset.id);
      b.setAttribute('aria-pressed', String(k >= 0));
      $('.pn', b).textContent = k >= 0 ? String(k + 1) : '';
    });
    slots.forEach((s, k) => {
      const f = state.picks[k];
      const cur = s.dataset.id ? +s.dataset.id : null;
      if (f && cur !== f.id) {
        s.dataset.id = f.id;
        s.innerHTML = `<img alt="" src="${IMG('w185', f.poster)}">`;
        s.classList.add('filled');
      } else if (!f && cur) {
        delete s.dataset.id;
        s.textContent = '';
        s.classList.remove('filled');
      }
    });
    $('b', counter).textContent = state.picks.length;
    nextLbl3.textContent = state.picks.length === 3 ? 'lock in' : 'skip';
  }

  function fly(fromEl, slot, k) {
    const img = $('img', fromEl);
    if (reduce || !img) return;
    const r1 = img.getBoundingClientRect();
    const r2 = slot.getBoundingClientRect();
    const c = img.cloneNode();
    c.className = 'flyer';
    c.removeAttribute('loading');
    Object.assign(c.style, { left: `${r1.left}px`, top: `${r1.top}px`, width: `${r1.width}px`, height: `${r1.height}px` });
    document.body.append(c);
    slot.classList.add('incoming');
    const dx = r2.left - r1.left, dy = r2.top - r1.top;
    const sx = r2.width / r1.width, sy = r2.height / r1.height;
    const sr = [-7, 3, 9][k];
    const a = c.animate([
      { transform: 'translate(0,0) rotate(0deg) scale(1,1)' },
      { transform: `translate(${dx * 0.45}px, ${dy * 0.45 - 70}px) rotate(-12deg) scale(${(1 + sx) / 1.7}, ${(1 + sy) / 1.7})`, offset: 0.5 },
      { transform: `translate(${dx}px, ${dy}px) rotate(${sr}deg) scale(${sx}, ${sy})` },
    ], { duration: 640, easing: 'cubic-bezier(.35,.6,.2,1)' });
    const done = () => {
      c.remove();
      slot.classList.remove('incoming');
      slot.classList.remove('land');
      void slot.offsetWidth;
      slot.classList.add('land');
    };
    a.onfinish = done;
    a.oncancel = done;
  }

  grid.addEventListener('click', (e) => {
    const b = e.target.closest('.poster');
    if (!b) return;
    const id = +b.dataset.id;
    const f = films.get(id);
    const at = state.picks.findIndex((p) => p.id === id);
    if (at >= 0) {
      state.picks.splice(at, 1);
      syncPicks();
      announce(`removed ${f.title}. ${state.picks.length} of 3 picked.`);
      return;
    }
    if (state.picks.length >= 3) {
      counter.classList.remove('shake');
      void counter.offsetWidth;
      counter.classList.add('shake');
      announce("that's three already. tap one of them to swap it out.");
      return;
    }
    state.picks.push(f);
    const k = state.picks.length - 1;
    syncPicks();
    b.classList.remove('pick-pop');
    void b.offsetWidth;
    b.classList.add('pick-pop');
    fly(b, slots[k], k);
    announce(`picked ${f.title}. ${state.picks.length} of 3.`);
    if (state.picks.length === 3) setTimeout(() => announce('three. a fine trio. tap lock in when ready.'), 700);
  });
  // tapping a filled slot un-picks it
  $('.c3 .slots').addEventListener('click', (e) => {
    const s = e.target.closest('.slot.filled');
    if (!s) return;
    const at = state.picks.findIndex((p) => p.id === +s.dataset.id);
    if (at >= 0) { state.picks.splice(at, 1); syncPicks(); }
  });

  let searchCtl = null, searchTimer = 0;
  input.addEventListener('input', () => {
    clearTimeout(searchTimer);
    const q = input.value.trim();
    clearBtn.hidden = !q;
    if (!q) {
      if (searchCtl) searchCtl.abort();
      gridWrap.classList.remove('loading');
      searchStatus.textContent = '';
      renderGrid(baseList);
      return;
    }
    gridWrap.classList.add('loading');
    searchTimer = setTimeout(() => runSearch(q), 220);
  });
  clearBtn.addEventListener('click', () => {
    input.value = '';
    input.dispatchEvent(new Event('input'));
    input.focus();
  });
  async function runSearch(q) {
    if (searchCtl) searchCtl.abort();
    const ctl = new AbortController();
    searchCtl = ctl;
    try {
      const d = await tmdb('search/movie', { query: q, include_adult: 'false' }, ctl.signal);
      if (ctl.signal.aborted) return;
      const list = (d.results || []).filter((m) => m.poster_path).slice(0, 24).map(filmFrom);
      renderGrid(list);
      gridWrap.scrollTop = 0;
      searchStatus.textContent = `${list.length} film${list.length === 1 ? "" : "s"} for ${q}`;
    } catch (err) {
      if (searchCtl === ctl && !ctl.signal.aborted) {
        // offline: search the snapshot instead of showing nothing
        const needle = q.toLowerCase();
        const local = FB.films.concat(FB.trending).filter((f, k, all) => f.title.toLowerCase().includes(needle) && all.findIndex((g) => g.id === f.id) === k);
        renderGrid(local);
        if (!local.length) grid.textContent = '';
        const note = document.createElement('p');
        note.className = 'empty';
        note.textContent = local.length
          ? "can't reach the film archive right now, so these are from the shelf we already had."
          : "can't reach the film archive right now. try again in a sec?";
        grid.prepend(note);
        searchStatus.textContent = `${local.length} film${local.length === 1 ? "" : "s"} for ${q}, offline`;
      }
    } finally {
      if (searchCtl === ctl) gridWrap.classList.remove('loading');
    }
  }

  /* ------------------------------------------------------------------ */
  /* 4 · import                                                          */
  /* ------------------------------------------------------------------ */
  const sheet = $('.sheet');
  const scrim = $('.sheet-scrim');
  const choice = $('.import-choice');
  const progress = $('.import-progress');
  const nextLbl4 = $('.c4 [data-next] .lbl');
  let importing = false;

  function openSheet() {
    scrim.hidden = false;
    sheet.hidden = false;
    sheet.classList.remove('out');
    $('#btn-file').focus({ preventScroll: true });
  }
  function closeSheet(after) {
    if (sheet.hidden) return;
    const finish = () => { sheet.hidden = true; scrim.hidden = true; if (after) after(); };
    if (reduce) { finish(); return; }
    sheet.classList.add('out');
    setTimeout(finish, 260);
  }
  $('#btn-import').addEventListener('click', openSheet);
  $('.sheet-cancel').addEventListener('click', () => closeSheet(() => $('#btn-import').focus({ preventScroll: true })));
  scrim.addEventListener('click', () => closeSheet());
  $('#btn-file').addEventListener('click', () => closeSheet(runImport));
  $('#btn-fresh').addEventListener('click', () => {
    state.fresh = true;
    state.imported = false;
    go(4);
  });

  function runImport() {
    if (importing) return;
    importing = true;
    choice.hidden = true;
    progress.hidden = false;
    const bar = $('.ip-bar');
    const fill = $('i', bar);
    const pct = $('#ip-pct');
    const label = $('#ip-label');
    const log = $('#ip-log');
    log.textContent = '';
    const steps = [
      ['diary.csv', '1,284 entries', 24],
      ['ratings.csv', '1,097 ratings', 46],
      ['reviews.csv', '212 reviews', 63],
      ['watchlist.csv', '96 films', 80],
      ['likes/films.csv', '340 hearts', 100],
    ];
    const per = reduce ? 60 : 560;
    const set = (p) => { fill.style.transform = `scaleX(${p / 100})`; pct.textContent = `${p}%`; bar.setAttribute('aria-valuenow', p); };
    set(4);
    steps.forEach(([file, what, p], k) => {
      setTimeout(() => {
        const li = document.createElement('li');
        li.innerHTML = `<span>✓ ${file}</span><b>${what}</b>`;
        log.append(li);
        set(p);
        label.textContent = k < steps.length - 1 ? `reading ${steps[k + 1][0]}…` : 'all home.';
      }, per * (k + 1));
    });
    setTimeout(() => {
      log.textContent = '';
      const li = document.createElement('li');
      li.className = 'big';
      li.textContent = '1,284 films, 212 reviews and 96 maybes. all moved in.';
      log.append(li);
      state.imported = true;
      state.fresh = false;
      importing = false;
      nextLbl4.textContent = 'next';
      announce('import finished. 1,284 films, 212 reviews, 96 on the watchlist.');
    }, per * (steps.length + 1) + 200);
  }

  /* ------------------------------------------------------------------ */
  /* 5 · done                                                            */
  /* ------------------------------------------------------------------ */
  const FALLBACK = [843, 129, 238];
  const logoCache = new Map();
  async function logoFor(id) {
    if (logoCache.has(id)) return logoCache.get(id);
    if (FB.logos && FB.logos[id]) return IMG('w500', FB.logos[id]);
    const p = tmdb(`movie/${id}/images`, { include_image_language: 'en,null' })
      .then((d) => {
        const ls = d.logos || [];
        const l = ls.find((x) => x.iso_639_1 === 'en' && !x.file_path.endsWith('.svg')) || ls.find((x) => !x.file_path.endsWith('.svg'));
        return l ? IMG('w500', l.file_path) : null;
      })
      .catch(() => null);
    logoCache.set(id, p);
    return p;
  }

  async function buildDone() {
    let picks = state.picks.slice();
    if (!picks.length) {
      picks = (await Promise.all(FALLBACK.map((id) => fbFilm(id) || tmdb(`movie/${id}`).then(filmFrom).catch(() => null)))).filter(Boolean);
    }
    const key = picks.map((p) => p.id).join(',') + '|' + state.imported + state.fresh;
    const cap = $('#done-caption');
    const stat = state.imported
      ? '1,284 films already on your shelf.'
      : state.fresh ? 'blank page. very auteur of you.' : '';
    cap.innerHTML = `you're in. lights are down.<br>your first entry is whatever you watch tonight.${stat ? `<span class="stat">${stat}</span>` : ''}`;
    $('#picks-sr').textContent = state.picks.length ? `your three: ${picks.map((p) => p.title).join(', ')}.` : '';
    const mq = $('#mq');
    if (mq.dataset.key === key) return;
    mq.dataset.key = key;

    // fan of posters
    const fan = $('#fan');
    const pos = [['0px', '18px', '-11deg'], ['52px', '0px', '2deg'], ['104px', '22px', '12deg']];
    fan.innerHTML = picks.slice(0, 3).map((p, k) => `<div class="fan-p" style="--fx:${pos[k][0]};--fy:${pos[k][1]};--fr:${pos[k][2]};--k:${k}"><img class="duo fade" alt="Screen-printed poster for ${esc(p.title)}" src="${IMG('w342', p.poster)}"></div>`).join('');
    $$('img', fan).forEach((img) => { if (img.complete) img.classList.add('ok'); else img.addEventListener('load', () => img.classList.add('ok'), { once: true }); });

    // marquee: text first, swap to flat logos when they arrive
    const item = (p) => `<span class="mq-item" data-id="${p.id}"><span class="mq-title">${esc(p.title)}</span></span><span class="mq-star">✶</span>`;
    const set = picks.map(item).join('');
    mq.innerHTML = set + set + set + set;
    picks.forEach(async (p) => {
      const src = await logoFor(p.id);
      if (!src || mq.dataset.key !== key) return;
      const pre = new Image();
      pre.onload = () => {
        $$(`.mq-item[data-id="${p.id}"]`, mq).forEach((el) => {
          el.innerHTML = `<img alt="" src="${src}">`;
        });
      };
      pre.src = src;
    });
  }
  onEnter[4] = buildDone;
  onEnter[3] = () => { picksPrefetch(); };
  function picksPrefetch() { state.picks.forEach((p) => logoFor(p.id)); }

  const toast = $('#toast');
  let toastT = 0;
  $('#btn-open').addEventListener('click', () => {
    toast.textContent = '✶ diary opened (in spirit — this is a prototype). go watch something.';
    toast.classList.add('show');
    clearTimeout(toastT);
    toastT = setTimeout(() => toast.classList.remove('show'), 3200);
  });

  /* ------------------------------------------------------------------ */
  /* boot                                                                */
  /* ------------------------------------------------------------------ */
  // deep links for review: ?step=3&pal=2
  const qs = new URLSearchParams(location.search);
  const startStep = clamp((parseInt(qs.get('step'), 10) || 1) - 1, 0, N - 1);
  setPalette(clamp(parseInt(qs.get('pal'), 10) || 0, 0, PALETTES.length - 1), true);
  state.i = startStep;
  layout();
  setActive(startStep, null);
  addEventListener('resize', layout);
  // rAF stops in hidden tabs: settle anything mid-flight so we never resume half-way
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) return;
    if (running) { running = false; x = target; v = 0; render(); }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && palRaf) { cancelAnimationFrame(palRaf); colours = toSet(PALETTES[state.palette]); applyColours(colours); }
  });
  if (document.fonts) document.fonts.addEventListener('loadingdone', fitAll);
  loadBase();
  const start = () => { fitAll(); setActive(state.i, 0); };
  if (document.fonts && document.fonts.ready) {
    Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 1500))]).then(start);
  } else start();

  // tiny debug handle for verification
  window.__intertitle = { state, go, setPalette, PALETTES };
})();
