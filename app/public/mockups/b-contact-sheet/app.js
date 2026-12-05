// Intertitle · B · Contact Sheet — router, screens and interactions.
import {
  TODAY, KEY, img, tmdb, diary, diaryFor, lastRating, addLog, removeLog, watchlist, inWatchlist,
  setWatchlist, metaStore, norm, remember, loadMeta, loadAll, genres, posterColor, tones, LS,
} from './data.js';

/* ------------------------------------------------------------- utils ---- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const RM = matchMedia('(prefers-reduced-motion: reduce)');
const desktop = () => matchMedia('(min-width: 1024px)').matches;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** Await an animation, but never longer than its duration (background tabs don't tick). */
const settle = (anim, ms) => Promise.race([anim.finished.catch(() => {}), sleep(ms + 80)]);
const main = $('#main');
const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
$$('[data-kbd]').forEach((k) => (k.textContent = isMac ? '⌘K' : 'Ctrl K'));

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const D = (s) => new Date(s + 'T12:00:00');
const fmtDay = (s) => { const d = D(s); return `${d.getDate()} ${MONTHS[d.getMonth()]}`; };
const fmtLong = (s) => { const d = D(s); return `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`; };
const daysAgo = (s) => Math.round((D(TODAY) - D(s)) / 864e5);
const shiftDay = (s, n) => { const d = D(s); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
const half = (r) => (r == null ? '' : `${Math.floor(r)}${r % 1 ? '½' : ''}`);
const seed = (str, salt = 0) => { let x = 2166136261 ^ salt; for (const c of str) x = Math.imul(x ^ c.charCodeAt(0), 16777619); return ((x >>> 0) % 1000) / 1000; };
let shuffleSalt = 0;

const STAR = 'M12 2.6l2.85 6.06 6.6.78-4.88 4.53 1.3 6.53L12 17.2 6.13 20.5l1.3-6.53L2.55 9.44l6.6-.78z';
const I = {
  search: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/></svg>',
  x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4.5 12.5 5 5 10-11"/></svg>',
  undo: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/></svg>',
  back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
  plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  heart: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5s-7.5-4.6-9.2-9.3C1.6 7.8 3.9 4.5 7.3 4.5c2 0 3.6 1.1 4.7 2.8 1.1-1.7 2.7-2.8 4.7-2.8 3.4 0 5.7 3.3 4.5 6.7-1.7 4.7-9.2 9.3-9.2 9.3z"/></svg>',
  loop: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17 2.5 20.5 6 17 9.5"/><path d="M3.5 11V9.5a3.5 3.5 0 0 1 3.5-3.5h13.5"/><path d="M7 21.5 3.5 18 7 14.5"/><path d="M20.5 13v1.5a3.5 3.5 0 0 1-3.5 3.5H3.5"/></svg>',
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l12.5-7.5z" fill="currentColor"/></svg>',
  bookmark: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 3.5h11v17L12 16.5l-5.5 4z"/></svg>',
  open: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17 17 7M8 7h9v9"/></svg>',
  link: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1"/><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1"/></svg>',
  dots: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5.5" cy="12" r="1.3" fill="currentColor"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/><circle cx="18.5" cy="12" r="1.3" fill="currentColor"/></svg>',
  clock: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
  down: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 10 5 5 5-5"/></svg>',
  moon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a9 9 0 1 0 9 9 7 7 0 0 1-9-9z"/></svg>',
  star: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${STAR}"/></svg>`,
};
const starsHTML = (r) => {
  let s = '';
  for (let i = 1; i <= 5; i++) {
    const f = r >= i ? 1 : r >= i - .5 ? .5 : 0;
    s += `<svg viewBox="0 0 24 24"><path d="${STAR}" style="opacity:${f ? 1 : .22}" ${f === .5 ? 'clip-path="inset(0 50% 0 0)"' : ''}/></svg>`;
  }
  return `<span class="stars" aria-label="${r} out of 5 stars">${s}</span>`;
};

/** Poster image with skeleton + graceful no-image fallback. */
function ph(path, alt, size = 'w342', title = '', extra = '') {
  return `<div class="ph shimmer"${extra}>${path ? `<img src="${img(path, size)}" alt="${esc(alt)}" loading="lazy" decoding="async" draggable="false" onload="this.classList.add('ok');this.parentNode.classList.remove('shimmer')" onerror="this.parentNode.classList.add('noimg');this.parentNode.classList.remove('shimmer');this.remove()">` : ''}<div class="ph-fallback"${path ? ' hidden' : ''}>${esc(title)}</div></div>`;
}
document.addEventListener('error', (e) => { const f = e.target?.parentNode?.querySelector?.('.ph-fallback'); if (f) f.hidden = false; }, true);
document.addEventListener('load', (e) => { if (e.target.tagName === 'IMG') e.target.parentNode?.classList?.remove('shimmer'); }, true);

/* -------------------------------------------------------------- toast --- */
let toastT;
function toast(msg, action) {
  const t = $('#toast');
  t.innerHTML = `<span>${esc(msg)}</span>${action ? `<button type="button">${esc(action.label)}</button>` : ''}`;
  if (action) t.querySelector('button').onclick = () => { action.fn(); t.classList.remove('show'); };
  t.classList.add('show');
  clearTimeout(toastT);
  toastT = setTimeout(() => t.classList.remove('show'), action ? 5200 : 2600);
}

/* -------------------------------------------------------------- theme --- */
function toggleTheme() {
  const cur = document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  const next = cur === 'dark' ? 'light' : 'dark';
  const apply = () => { document.documentElement.dataset.theme = next; LS.set('theme', next); try { localStorage.setItem('intertitle.b.theme', next); } catch {} };
  if (document.startViewTransition && !RM.matches && !document.hidden) { const vt = document.startViewTransition(apply); vt.ready.catch(() => {}); setTimeout(() => { if (document.documentElement.dataset.theme !== next) { vt.skipTransition(); apply(); } }, 350); } else apply();
}
document.addEventListener('click', (e) => { if (e.target.closest('[data-theme-toggle]')) toggleTheme(); });

/* ============================================================= router === */
function parse() {
  const p = location.hash.replace(/^#\/?/, '').split('?')[0].split('/').filter(Boolean);
  if (p[0] === 'film') {
    if (p.length === 2) return { name: 'film', type: 'movie', id: +p[1] };
    return { name: 'film', type: p[1] === 'tv' ? 'tv' : 'movie', id: +p[2] };
  }
  if (p[0] === 'search') return { name: 'search' };
  if (p[0] === 'diary') return { name: 'diary' };
  return { name: 'today' };
}
const scrollMemo = new Map();
let current = null;
let heroPending = null;
let navCount = 0;

async function navigate() {
  const r = parse();
  if (current) scrollMemo.set(current, scrollY);
  const hash = location.hash || '#/today';
  current = hash;
  navCount++;
  if (!$('#searchOverlay').hidden) closeSearch(true);
  closeRadial();
  $$('.tab[data-tab]').forEach((t) => (t.dataset.tab === r.name ? t.setAttribute('aria-current', 'page') : t.removeAttribute('aria-current')));
  const run = async () => {
    main.style.transform = '';
    if (r.name !== 'film') document.title = 'Intertitle · Contact Sheet';
    if (r.name === 'film') await renderFilm(r.type, r.id);
    else if (r.name === 'search') renderSearchPage();
    else if (r.name === 'diary') renderDiary();
    else renderToday();
    window.scrollTo(0, r.name === 'film' ? 0 : scrollMemo.get(hash) || 0);
  };
  if (document.startViewTransition && !RM.matches && !document.hidden && navCount > 1) {
    let ran = false;
    const once = () => (ran ? undefined : ((ran = true), run()));
    const vt = document.startViewTransition(once);
    vt.ready.catch(() => {}); vt.updateCallbackDone.catch(() => {});
    // If the page can't paint (background tab), don't let the transition hold the render hostage.
    setTimeout(() => { if (!ran) { vt.skipTransition(); once(); } }, 350);
    vt.finished.catch(() => {}).finally(() => { $$('[style*="hero-poster"]').forEach((el) => (el.style.viewTransitionName = '')); heroPending = null; });
  } else { await run(); heroPending = null; }
}
window.addEventListener('hashchange', navigate);

// Shared-element poster: tag the tapped poster so it morphs into the film hero.
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[data-film]');
  if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey) return;
  const card = a.closest('.tile, .rcard, .deck-card, .top-result, .ticket') || a;
  if (card.classList.contains('wide')) return;
  const im = card.querySelector('.ph img.ok');
  if (im && !RM.matches) { im.style.viewTransitionName = 'hero-poster'; heroPending = { src: im.currentSrc || im.src }; }
});

/* ============================================================== TODAY === */
let todayFirst = true;
function renderToday() {
  const d = diary();
  const wl = watchlist();
  const all = [...d, ...wl];
  const missing = all.some((e) => !metaStore.get(KEY(e.type, e.id))?.full);
  main.innerHTML = '';
  const page = h(`<div class="page today"></div>`);
  main.append(page);
  if (missing) {
    page.innerHTML = todayHTML(d, true);
    loadAll(all).then((res) => {
      if (parse().name !== 'today') return;
      if (res.every((x) => x.status === 'rejected')) { page.innerHTML = errorHTML('The projector jammed.', 'We couldn’t reach the film archive. Check your connection and try again.'); page.querySelector('[data-retry]').onclick = renderToday; return; }
      page.innerHTML = todayHTML(diary(), false);
      wireToday(page);
    });
    return;
  }
  page.innerHTML = todayHTML(d, false);
  wireToday(page);
}

function todayHTML(d, skel) {
  const nov = d.filter((e) => e.date.startsWith(TODAY.slice(0, 7)));
  const fives = nov.filter((e) => e.rating === 5).length;
  const mins = nov.reduce((a, e) => a + (e.type === 'movie' ? metaStore.get(KEY(e.type, e.id))?.runtime || 0 : 0), 0);
  const avg = nov.length ? (nov.reduce((a, e) => a + e.rating, 0) / nov.length).toFixed(1) : '0';
  const rew = nov.filter((e) => e.rewatch).length;
  const week = d.filter((e) => daysAgo(e.date) < 7);
  const earlier = d.filter((e) => daysAgo(e.date) >= 7 && e.date.startsWith(TODAY.slice(0, 7)));
  const older = d.filter((e) => !e.date.startsWith(TODAY.slice(0, 7)));
  const td = D(TODAY);
  const wall = (list, off) => `<div class="wall" data-first="${off === 0 ? 1 : 0}">${list.map((e, i) => (skel ? `<div class="tile skel shimmer ${e.rating === 5 ? 'big' : ''}" style="--r:${(seed(e.date + e.id) * 4 - 2).toFixed(2)}deg"></div>` : tileHTML(e, i + off))).join('')}</div>`;
  return `
  <div class="today-grid">
    <div class="today-main">
  <section class="masthead" aria-labelledby="mast-h">
    <div class="kicker mono"><span class="dot"></span>Roll ${td.getMonth() + 1} · ${DAYS[td.getDay()]} ${td.getDate()} ${MONTHS[td.getMonth()]}</div>
    <h1 class="mast-title" id="mast-h"><span class="num">${nov.length}</span>things stuck to the wall this ${MONTHS_LONG[td.getMonth()]}. <b>${fives}</b> got the full five.</h1>
    <div class="mast-actions">
      <button class="icon-btn" type="button" data-open-search aria-label="Search">${I.search}</button>
      <button class="icon-btn theme-btn" type="button" data-theme-toggle aria-label="Toggle light or dark theme">${I.moon}</button>
    </div>
    <div class="mast-stats">
      <span class="mast-stat" style="--r:-1.5deg"><b>${Math.floor(mins / 60)}h${mins % 60 ? ` ${mins % 60}m` : ''}</b><span>in the dark</span></span>
      <span class="mast-stat" style="--r:1deg"><b>${avg}</b><span>avg stars</span></span>
      <span class="mast-stat" style="--r:-.6deg"><b>${rew}</b><span>rewatches</span></span>
    </div>
  </section>
      <div class="sec-head"><h2 id="wk-h">This <em>week</em></h2><span class="mono">${week.length} frames · 24A–${24 + week.length}A</span></div>
      ${wall(week, 0)}
      <div class="today-side-slot"></div>
      <div class="sec-head"><h2>Earlier in <em>${MONTHS_LONG[td.getMonth()]}</em></h2><span class="mono">${earlier.length} frames</span></div>
      ${wall(earlier, week.length)}
      <div class="edge mono">Intertitle 400TX · Roll ${td.getMonth()}</div>
      <div class="sec-head"><h2><em>${MONTHS_LONG[(td.getMonth() + 11) % 12]}</em></h2><span class="mono">${older.length} frames</span></div>
      ${wall(older, week.length + earlier.length)}
    </div>
    <aside class="today-side" aria-labelledby="tn-h">
      <div class="sec-head"><h2 id="tn-h">Tonight<em>?</em></h2><span class="mono">from your watchlist</span></div>
      <div class="deck-wrap">
        <div class="deck" tabindex="0" aria-label="Tonight deck. Use left and right arrow keys, or the buttons below, to skip or log." aria-describedby="deck-hint"></div>
        <div class="deck-ctrls">
          <button class="round" type="button" data-deck="skip" aria-label="Skip for tonight">${I.x}</button>
          <button class="round small" type="button" data-deck="undo" aria-label="Undo last skip" disabled>${I.undo}</button>
          <button class="round go" type="button" data-deck="log" aria-label="Log it">${I.check}</button>
        </div>
        <p class="deck-hint mono" id="deck-hint">Swipe right to log · left to skip</p>
      </div>
    </aside>
  </div>`;
}

function tileHTML(e, i) {
  const k = KEY(e.type, e.id);
  const m = metaStore.get(k) || { title: '', year: '' };
  const big = e.rating === 5;
  const r = (seed(e.date + k, shuffleSalt) * 4.4 - 2.2).toFixed(2);
  const tape = seed(k + e.date, shuffleSalt + 7) > .62;
  const label = `${m.title}${m.year ? `, ${m.year}` : ''}. Rated ${e.rating} stars on ${fmtLong(e.date)}${e.liked ? ', liked' : ''}${e.rewatch ? ', rewatch' : ''}`;
  return `<article class="tile ${big ? 'big' : ''} ${todayFirst ? 'enter' : ''}" style="--r:${r}deg;--i:${i}" data-key="${k}" data-type="${e.type}" data-id="${e.id}" data-poster="${m.poster || ''}" data-backdrop="${m.backdrop || ''}" data-frame="${String(i + 14).padStart(2, '0')}A ▸ ${esc(m.title).toUpperCase()}">
    <a class="tile-link" href="#/film/${e.type}/${e.id}" data-film aria-label="${esc(label)}"></a>
    ${ph(m.poster, '', big ? 'w500' : 'w342', m.title)}
    ${tape ? `<span class="tape" style="--tr:${(seed(k) * 10 - 5).toFixed(1)}deg" aria-hidden="true"></span>` : ''}
    <span class="date-tag" aria-hidden="true">${fmtDay(e.date).toUpperCase()}</span>
    ${e.liked ? `<span class="sticker heart" aria-hidden="true">${I.heart}</span>` : ''}
    ${e.rewatch ? `<span class="stub mint" aria-hidden="true">Rewatch</span>` : ''}
    <span class="sticker" style="--sr:${(seed(k, 3) * 24 - 14).toFixed(0)}deg" aria-hidden="true">${half(e.rating)}</span>
    <button class="more-btn" type="button" aria-label="Quick actions for ${esc(m.title)}">${I.dots}</button>
  </article>`;
}

function wireToday(page) {
  // Move deck to sit between walls on phone; it lives in the side column on desktop.
  const side = $('.today-side', page);
  const slot = $('.today-side-slot', page);
  const place = () => { if (desktop()) { if (side.parentNode !== $('.today-grid', page)) $('.today-grid', page).append(side); } else if (side.parentNode !== slot) slot.append(side); };
  place();
  mqDesk.onchange = () => { if (parse().name === 'today') place(); };
  $$('.tile', page).forEach(wireTile);
  $$('.wall', page).forEach(packWall);
  initDeck(page);
  setTimeout(() => (todayFirst = false), 50);
}
const mqDesk = matchMedia('(min-width: 1024px)');

/** Contact-sheet packer: no holes at the end of a wall. Small posters that would leave
 *  gaps become wide "frames" (the backdrop still), like a strip cut from the negative. */
function simulate(spans, cols) {
  const grid = [];
  const free = (r, c, w, hh) => { if (c + w > cols) return false; for (let y = r; y < r + hh; y++) for (let x = c; x < c + w; x++) if (grid[y]?.[x]) return false; return true; };
  let rows = 0;
  for (const [w, hh] of spans) {
    let placed = false;
    for (let r = 0; !placed; r++) for (let c = 0; c < cols && !placed; c++) if (free(r, c, w, hh)) {
      for (let y = r; y < r + hh; y++) { grid[y] ||= []; for (let x = c; x < c + w; x++) grid[y][x] = 1; }
      rows = Math.max(rows, r + hh); placed = true;
    }
  }
  let holes = 0;
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) if (!grid[y]?.[x]) holes++;
  return holes;
}
function packWall(wall) {
  const cols = +getComputedStyle(wall).getPropertyValue('--cols') || 3;
  const tiles = $$('.tile', wall);
  const kind = tiles.map((t) => (t.classList.contains('big') ? 'big' : 'small'));
  const spanOf = (k) => (k === 'big' ? [2, 2] : k === 'wide' ? [2, 1] : [1, 1]);
  let holes = simulate(kind.map(spanOf), cols);
  for (let guard = 0; holes > 0 && guard < 8; guard++) {
    let best = null;
    for (let i = kind.length - 1; i >= 0; i--) {
      if (kind[i] !== 'small' || !tiles[i].dataset.backdrop) continue;
      const trial = kind.slice(); trial[i] = 'wide';
      const hh = simulate(trial.map(spanOf), cols);
      if (hh < holes && (!best || hh < best.h)) best = { i, h: hh };
    }
    if (!best) break;
    kind[best.i] = 'wide'; holes = best.h;
  }
  // Any gap that's left becomes an unexposed frame — the first one is a shortcut to log.
  $$('.tile-filler', wall).forEach((f) => f.remove());
  for (let i = 0; i < holes; i++) {
    const first = i === 0 && wall.dataset.first === '1';
    wall.append(h(first
      ? `<button class="tile-filler log" type="button" data-quick-log style="--r:${(seed(String(i)) * 3 - 1.5).toFixed(2)}deg">${I.plus}<span>Next frame</span><small class="mono">Log tonight</small></button>`
      : `<div class="tile-filler" aria-hidden="true" style="--r:${(seed(wall.dataset.first + i) * 3 - 1.5).toFixed(2)}deg"><small class="mono">No exposure</small></div>`));
  }
  tiles.forEach((t, i) => {
    const wide = kind[i] === 'wide';
    if (t.classList.contains('wide') === wide) return;
    t.classList.toggle('wide', wide);
    const im = t.querySelector('.ph img');
    if (im) { im.classList.remove('ok'); im.src = wide ? img(t.dataset.backdrop, 'w780') : img(t.dataset.poster, 'w342'); }
  });
}
let packT;
addEventListener('resize', () => { clearTimeout(packT); packT = setTimeout(() => $$('.wall').forEach(packWall), 150); });

/* tiles: press-tilt, hover-tilt, long-press radial, context menu */
function wireTile(t) {
  let lp, sx, sy, fired = false;
  const tilt = (e, amt) => {
    const r = t.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
    t.style.setProperty('--ry', `${(x * amt).toFixed(2)}deg`);
    t.style.setProperty('--rx', `${(-y * amt).toFixed(2)}deg`);
  };
  t.addEventListener('pointerdown', (e) => {
    if (e.button > 0 || e.target.closest('.more-btn')) return;
    fired = false; sx = e.clientX; sy = e.clientY;
    if (!RM.matches) { t.classList.add('pressing'); tilt(e, 14); }
    lp = setTimeout(() => { fired = true; t.classList.remove('pressing'); navigator.vibrate?.(12); openRadial(t, e.clientX, e.clientY); }, 460);
  });
  t.addEventListener('pointermove', (e) => {
    if (lp && Math.hypot(e.clientX - sx, e.clientY - sy) > 9) { clearTimeout(lp); lp = null; t.classList.remove('pressing'); }
    if (e.pointerType === 'mouse' && !RM.matches) tilt(e, t.classList.contains('pressing') ? 14 : 7);
  });
  const end = () => { clearTimeout(lp); lp = null; t.classList.remove('pressing'); };
  t.addEventListener('pointerup', end);
  t.addEventListener('pointercancel', end);
  t.addEventListener('pointerleave', () => { end(); t.style.setProperty('--rx', '0deg'); t.style.setProperty('--ry', '0deg'); });
  t.addEventListener('click', (e) => { if (fired) { e.preventDefault(); e.stopPropagation(); fired = false; } }, true);
  t.addEventListener('contextmenu', (e) => { e.preventDefault(); if (!$('#radial').hidden) return; openRadial(t, e.clientX, e.clientY); });
  t.querySelector('.more-btn')?.addEventListener('click', (e) => { const r = e.currentTarget.getBoundingClientRect(); openRadial(t, r.left + r.width / 2, r.top + r.height / 2, true); });
  t.addEventListener('keydown', (e) => { if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) { e.preventDefault(); const r = t.getBoundingClientRect(); openRadial(t, r.left + r.width / 2, r.top + r.height / 2, true); } });
}

/* ------------------------------------------------------ radial menu ----- */
let radialReturn = null;
function openRadial(tile, x, y, viaKeyboard = false) {
  const type = tile.dataset.type, id = +tile.dataset.id, k = KEY(type, id);
  const m = metaStore.get(k) || {};
  const rad = $('#radial');
  radialReturn = document.activeElement;
  const inWL = inWatchlist(k);
  const items = [
    { label: 'Log again', icon: I.plus, fn: () => openLogger(m, tile.querySelector('.ph')) },
    { label: 'Open', icon: I.open, fn: () => (location.hash = `#/film/${type}/${id}`) },
    { label: inWL ? 'Unlist' : 'Watchlist', icon: I.bookmark, fn: () => { setWatchlist(type, id, !inWL); toast(inWL ? 'Off the watchlist' : 'Pinned to your watchlist'); } },
    { label: 'Copy link', icon: I.link, fn: () => { const u = `${location.origin}${location.pathname}#/film/${type}/${id}`; navigator.clipboard?.writeText(u).then(() => toast('Link copied'), () => toast('Couldn’t copy')); } },
  ];
  const W = innerWidth, H = innerHeight, R = 96;
  const cx = clamp(x, R + 34, W - R - 34), cy = clamp(y, R + 40, H - R - 60);
  // Fan the items toward the open side of the screen.
  const toward = Math.atan2(H / 2 - cy, W / 2 - cx);
  const spread = Math.PI * .95;
  rad.innerHTML = `<div class="scrim"></div><div class="hub" style="left:${cx}px;top:${cy}px">
    <span class="r-center" aria-hidden="true">${I.dots}</span>
    ${items.map((it, i) => { const a = toward - spread / 2 + (spread * i) / (items.length - 1); return `<button class="r-item" role="menuitem" type="button" style="--i:${i};--x:${(Math.cos(a) * R).toFixed(1)}px;--y:${(Math.sin(a) * R).toFixed(1)}px" aria-label="${it.label}">${it.icon}<span class="r-label" aria-hidden="true">${it.label}</span></button>`; }).join('')}
  </div>`;
  rad.setAttribute('aria-label', `Quick actions for ${m.title || 'film'}`);
  rad.hidden = false;
  void rad.offsetWidth; rad.classList.add('open');
  const btns = $$('.r-item', rad);
  btns.forEach((b, i) => (b.onclick = () => { closeRadial(); items[i].fn(); }));
  $('.scrim', rad).onclick = closeRadial;
  // Release-to-select for touch: lift your finger over an item.
  rad.onpointerup = (e) => { const b = document.elementFromPoint(e.clientX, e.clientY)?.closest('.r-item'); if (b && !viaKeyboard) b.click(); };
  rad.onkeydown = (e) => {
    const i = btns.indexOf(document.activeElement);
    if (e.key === 'Escape') { e.preventDefault(); closeRadial(); }
    else if (['ArrowRight', 'ArrowDown'].includes(e.key)) { e.preventDefault(); btns[(i + 1) % btns.length].focus(); }
    else if (['ArrowLeft', 'ArrowUp'].includes(e.key)) { e.preventDefault(); btns[(i - 1 + btns.length) % btns.length].focus(); }
    else if (e.key === 'Tab') { e.preventDefault(); btns[(i + (e.shiftKey ? -1 : 1) + btns.length) % btns.length].focus(); }
  };
  setTimeout(() => btns[0].focus({ preventScroll: true }), viaKeyboard ? 0 : 60);
}
function closeRadial() {
  const rad = $('#radial');
  if (rad.hidden) return;
  rad.classList.remove('open');
  rad.hidden = true;
  rad.innerHTML = '';
  if (radialReturn && document.contains(radialReturn)) radialReturn.focus({ preventScroll: true });
  radialReturn = null;
}

/* ------------------------------------------------------ tonight deck ---- */
let deckOrder = null;
const deckHistory = [];
function initDeck(page) {
  const deck = $('.deck', page);
  if (!deck) return;
  const wl = watchlist();
  const wlKeys = wl.map((w) => KEY(w.type, w.id));
  if (!deckOrder) deckOrder = wlKeys;
  deckOrder = [...deckOrder.filter((k) => wlKeys.includes(k)), ...wlKeys.filter((k) => !deckOrder.includes(k))];
  const why = new Map(wl.map((w) => [KEY(w.type, w.id), w.why]));
  const undoBtn = $('[data-deck="undo"]', page);

  const cardHTML = (k) => {
    const m = metaStore.get(k) || {};
    const [type, id] = k.split(':');
    return `<div class="deck-card" data-key="${k}" role="group" aria-roledescription="card" aria-label="${esc(m.title)}${m.year ? `, ${m.year}` : ''}">
      <a href="#/film/${type}/${id}" data-film tabindex="-1" draggable="false" aria-hidden="true">${ph(m.poster, '', 'w500', m.title)}</a>
      <span class="stamp log" aria-hidden="true">Log it</span><span class="stamp skip" aria-hidden="true">Nah</span>
      <div class="deck-meta"><div><h3>${esc(m.title)}</h3><span class="mono">${m.year || ''}${m.runtime ? ` · ${m.runtime} min` : ''}${type === 'tv' ? ' · Series' : ''}</span></div><span class="why">${esc(why.get(k) || '')}</span></div>
    </div>`;
  };
  const layout = (animateIn) => {
    const shown = deckOrder.slice(0, 3);
    // keep existing nodes for smooth restacking
    const existing = new Map($$('.deck-card[data-key]', deck).map((c) => [c.dataset.key, c]));
    deck.querySelector('.deck-empty')?.remove();
    existing.forEach((c, k) => { if (!shown.includes(k)) c.remove(); });
    shown.slice().reverse().forEach((k) => { let c = existing.get(k); if (!c) { c = h(cardHTML(k)); if (animateIn === k) c.style.opacity = '0'; } deck.append(c); });
    shown.forEach((k, d) => {
      const c = deck.querySelector(`.deck-card[data-key="${CSS.escape(k)}"]`);
      c.dataset.depth = d;
      c.style.zIndex = 10 - d;
      c.style.transform = d ? `translateY(${d * 14}px) scale(${1 - d * .055}) rotate(${d % 2 ? 2.4 : -2}deg)` : 'none';
      c.querySelectorAll('.stamp').forEach((s) => (s.style.opacity = 0));
      if (d === 0) wireDrag(c);
    });
    if (animateIn) {
      const c = deck.querySelector(`.deck-card[data-key="${CSS.escape(animateIn.key || animateIn)}"]`);
      if (c && !RM.matches) {
        c.style.opacity = '';
        c.animate([{ transform: `translate(${animateIn.from || -420}px, 30px) rotate(${(animateIn.from || -420) > 0 ? 24 : -24}deg)` }, { transform: 'none' }], { duration: 560, easing: 'cubic-bezier(.22,1.2,.36,1)' });
      } else if (c) c.style.opacity = '';
    }
    if (!shown.length) deck.append(h(`<div class="deck-empty"><div><b>Deck’s clear.</b>Nothing left on tonight’s pile.<br><br><button class="pill hot" type="button" data-open-search>${I.search} Find something</button></div></div>`));
    $$('[data-deck="skip"],[data-deck="log"]', page).forEach((b) => (b.disabled = !shown.length));
    undoBtn.disabled = !deckHistory.length;
  };

  const top = () => deck.querySelector('.deck-card[data-depth="0"]');
  async function fling(dir, card = top(), vx = 0, vy = 0) {
    if (!card || card.dataset.flying) return;
    card.dataset.flying = '1';
    const k = card.dataset.key;
    const cur = getComputedStyle(card).transform;
    const dist = innerWidth * .9 + 200;
    const endX = dir * dist, endY = clamp(vy * 300, -200, 300);
    card.classList.add('dragging');
    $('.stamp.' + (dir > 0 ? 'log' : 'skip'), card).style.opacity = 1;
    // promote next card immediately
    deckOrder = deckOrder.filter((x) => x !== k);
    if (dir < 0) { deckOrder.push(k); deckHistory.push(k); }
    const ghost = card;
    ghost.dataset.depth = 'out';
    ghost.style.pointerEvents = 'none';
    const dur = RM.matches ? 1 : clamp(420 - Math.abs(vx) * 80, 220, 420);
    const anim = ghost.animate([{ transform: cur === 'none' ? 'none' : cur }, { transform: `translate(${endX}px, ${endY}px) rotate(${dir * 32}deg)`, opacity: .6 }], { duration: dur, easing: 'cubic-bezier(.3,.7,.4,1)', fill: 'forwards' });
    const remaining = deckOrder.slice(0, 3);
    // relayout others without the flying one
    ghost.removeAttribute('data-key');
    layout();
    await settle(anim, dur);
    ghost.remove();
    if (dir > 0) {
      const m = metaStore.get(k);
      const saved = await openLogger(m, deck);
      if (saved) { setWatchlist(m.type, m.id, false); deckOrder = deckOrder.filter((x) => x !== k); layout(); }
      else { deckOrder = [k, ...deckOrder]; layout({ key: k, from: 460 }); }
    } else {
      layout();
      announce(`Skipped ${metaStore.get(k)?.title}. ${remaining.length ? '' : 'Deck empty.'}`);
    }
  }
  function undo() {
    const k = deckHistory.pop();
    if (!k) return;
    deckOrder = [k, ...deckOrder.filter((x) => x !== k)];
    layout({ key: k, from: -460 });
  }

  function wireDrag(card) {
    if (card.dataset.wired) return;
    card.dataset.wired = '1';
    let sx, sy, dx = 0, dy = 0, samples = [], dragging = false, id = null, moved = false;
    card.addEventListener('pointerdown', (e) => {
      if (card.dataset.depth !== '0' || e.button > 0) return;
      id = e.pointerId; sx = e.clientX; sy = e.clientY; dx = dy = 0; samples = [{ x: sx, y: sy, t: e.timeStamp }]; dragging = true; moved = false;
      try { card.setPointerCapture(id); } catch {}
      card.classList.add('dragging');
    });
    card.addEventListener('pointermove', (e) => {
      if (!dragging || e.pointerId !== id) return;
      dx = e.clientX - sx; dy = e.clientY - sy;
      if (Math.abs(dx) > 6) moved = true;
      samples.push({ x: e.clientX, y: e.clientY, t: e.timeStamp });
      if (samples.length > 6) samples.shift();
      card.style.transform = `translate(${dx}px, ${dy * .35}px) rotate(${dx * .06}deg)`;
      const p = clamp(Math.abs(dx) / 110, 0, 1);
      $('.stamp.log', card).style.opacity = dx > 0 ? p : 0;
      $('.stamp.skip', card).style.opacity = dx < 0 ? p : 0;
      const next = deck.querySelector('.deck-card[data-depth="1"]');
      if (next) next.style.transform = `translateY(${14 - 14 * p}px) scale(${.945 + .055 * p}) rotate(${2.4 - 2.4 * p}deg)`;
    });
    const release = (e) => {
      if (!dragging || e.pointerId !== id) return;
      dragging = false;
      card.classList.remove('dragging');
      const s0 = samples[0], s1 = samples[samples.length - 1];
      const dt = Math.max(1, s1.t - s0.t);
      const vx = (s1.x - s0.x) / dt, vy = (s1.y - s0.y) / dt;
      if (e.type !== 'pointercancel' && !moved && Math.abs(dy) < 8) { card.style.transform = 'none'; card.querySelector('a[data-film]')?.click(); return; }
      if (e.type !== 'pointercancel' && (dx > 110 || (vx > .55 && dx > 30))) fling(1, card, vx, vy);
      else if (e.type !== 'pointercancel' && (dx < -110 || (vx < -.55 && dx < -30))) fling(-1, card, vx, vy);
      else {
        card.style.transform = 'none';
        $$('.stamp', card).forEach((s) => (s.style.opacity = 0));
        const next = deck.querySelector('.deck-card[data-depth="1"]');
        if (next) next.style.transform = 'translateY(14px) scale(.945) rotate(2.4deg)';
      }
    };
    card.addEventListener('pointerup', release);
    card.addEventListener('pointercancel', release);
    card.addEventListener('click', (e) => { if (moved) { e.preventDefault(); e.stopPropagation(); } }, true);
    card.addEventListener('dragstart', (e) => e.preventDefault());
  }

  $('[data-deck="skip"]', page).onclick = () => fling(-1);
  $('[data-deck="log"]', page).onclick = () => fling(1);
  undoBtn.onclick = undo;
  deck.onkeydown = (e) => {
    if (e.key === 'ArrowLeft') { e.preventDefault(); fling(-1); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); fling(1); }
    else if (e.key === 'Enter') { const t = top(); if (t) location.hash = t.querySelector('a').getAttribute('href'); }
    else if ((e.metaKey || e.ctrlKey) && e.key === 'z') { e.preventDefault(); undo(); }
  };
  layout();
}
function announce(msg) {
  let l = $('#live');
  if (!l) { l = h('<p id="live" class="sr" aria-live="polite"></p>'); document.body.append(l); }
  l.textContent = msg;
}

/* ------------------------------------------------- pull to refresh ------ */
(() => {
  const ptr = $('.ptr'), label = $('.ptr-label'), reel = $('.ptr-reel');
  let y0 = null, dy = 0, active = false;
  window.addEventListener('touchstart', (e) => {
    if (parse().name !== 'today' || scrollY > 2 || !$('#searchOverlay').hidden || !$('#logger').hidden || e.target.closest?.('.deck-card, .tile.pressing, .strip')) { y0 = null; return; }
    y0 = e.touches[0].clientY; dy = 0; active = false;
  }, { passive: true });
  window.addEventListener('touchmove', (e) => {
    if (y0 == null) return;
    const raw = e.touches[0].clientY - y0;
    if (raw <= 0 || scrollY > 2) { if (active) reset(); return; }
    active = true;
    dy = Math.min(raw * .5, 190);
    main.style.transition = 'none';
    main.style.transform = `translateY(${dy}px)`;
    ptr.style.opacity = clamp(dy / 60, 0, 1);
    ptr.style.transform = `translateY(${dy * .45 - 20}px)`;
    reel.style.transform = `rotate(${dy * 3}deg)`;
    const s = dy > 130;
    ptr.classList.toggle('is-search', s);
    label.textContent = s ? 'Release to search' : dy > 70 ? 'Release to reshuffle' : 'Pull to reshuffle';
  }, { passive: true });
  window.addEventListener('touchend', async () => {
    if (y0 == null || !active) { y0 = null; return; }
    y0 = null;
    const d = dy;
    if (d > 130) { reset(); openSearch(); return; }
    if (d > 70) {
      main.style.transition = 'transform .4s var(--spring-soft)';
      main.style.transform = 'translateY(64px)';
      reel.style.transform = '';
      ptr.classList.add('spinning');
      label.textContent = 'Reshuffling…';
      await sleep(650);
      shuffleSalt++; todayFirst = true;
      reset();
      renderToday();
      toast('Wall reshuffled');
      return;
    }
    reset();
  });
  function reset() {
    active = false;
    main.style.transition = 'transform .45s var(--spring-soft)';
    main.style.transform = '';
    ptr.style.opacity = 0; ptr.style.transform = ''; ptr.classList.remove('spinning', 'is-search');
    setTimeout(() => { main.style.transition = ''; }, 460);
  }
})();

/* ============================================================== DIARY === */
function renderDiary() {
  const d = diary();
  main.innerHTML = '';
  const page = h(`<div class="page"></div>`);
  main.append(page);
  const draw = () => {
    const groups = new Map();
    d.forEach((e) => { const k = e.date.slice(0, 7); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(e); });
    page.innerHTML = `<div class="masthead"><div class="kicker mono"><span class="dot"></span>${d.length} entries · ticket stubs</div><h1 class="mast-title"><span class="num">${d.length}</span>stubs in the shoebox.</h1></div>
      ${[...groups].map(([ym, list]) => `<div class="month-head"><h2>${MONTHS_LONG[+ym.slice(5) - 1]}</h2><span class="mono">${ym.slice(0, 4)} · ${list.length}</span></div>
      <div class="stubs">${list.map((e, i) => ticketHTML(e, i, true)).join('')}</div>`).join('')}`;
  };
  if (d.some((e) => !metaStore.get(KEY(e.type, e.id))?.full)) {
    page.innerHTML = `<div class="stubs" style="margin-top:80px">${Array.from({ length: 6 }, () => '<div class="ticket shimmer" style="height:112px"></div>').join('')}</div>`;
    loadAll(d).then(() => parse().name === 'diary' && draw());
  } else draw();
}
function ticketHTML(e, i, withTitle) {
  const m = metaStore.get(KEY(e.type, e.id)) || {};
  return `<a class="ticket fade-in" style="--i:${i}" href="#/film/${e.type}/${e.id}" data-film>
    ${ph(m.poster, '', 'w185', m.title)}
    <div>${withTitle ? `<h3>${esc(m.title)}<span class="flags">${e.liked ? `<svg viewBox="0 0 24 24" class="heart" aria-label="liked"><path d="M12 20.5s-7.5-4.6-9.2-9.3C1.6 7.8 3.9 4.5 7.3 4.5c2 0 3.6 1.1 4.7 2.8 1.1-1.7 2.7-2.8 4.7-2.8 3.4 0 5.7 3.3 4.5 6.7-1.7 4.7-9.2 9.3-9.2 9.3z"/></svg>` : ''}${e.rewatch ? `<span aria-label="rewatch">${I.loop}</span>` : ''}</span></h3>` : ''}
      <span class="mono">${fmtLong(e.date)}${!withTitle && e.rewatch ? ' · Rewatch' : ''}${!withTitle && e.liked ? ' · Liked' : ''}</span>
      ${e.review ? `<p class="review">“${esc(e.review)}”</p>` : ''}</div>
    <div class="score"><b>${half(e.rating)}</b><span class="mono">stars</span></div>
  </a>`;
}

/* ============================================================= SEARCH === */
const DECADES = [2020, 2010, 2000, 1990, 1980, 1970, 1960, 1950, 1940, 1930, 1920];
const MOODS = [
  { name: 'Slow burn & longing', sub: 'Romance', g: 10749 },
  { name: 'Pulse racing', sub: 'Thriller', g: 53 },
  { name: 'Laugh it off', sub: 'Comedy', g: 35 },
  { name: 'Hand-drawn worlds', sub: 'Animation', g: 16 },
  { name: 'Mind benders', sub: 'Sci-fi', g: 878 },
  { name: 'Lights off', sub: 'Horror', g: 27 },
  { name: 'Ghosts & legends', sub: 'Fantasy', g: 14 },
  { name: 'True stories', sub: 'Documentary', g: 99 },
];
const recents = {
  get: () => LS.get('recent', []),
  add(q) { q = q.trim(); if (q.length < 2) return; LS.set('recent', [q, ...recents.get().filter((x) => x.toLowerCase() !== q.toLowerCase())].slice(0, 8)); },
  remove(q) { LS.set('recent', recents.get().filter((x) => x !== q)); },
  clear() { LS.set('recent', []); },
};

class Search {
  constructor(root, { overlay = false } = {}) {
    this.root = root; this.overlay = overlay; this.mode = 'browse';
    this.state = { q: '', type: 'all', decade: null, genre: null, diary: false };
    this.ctrl = null; this.timer = null; this.shown = false; this.topKey = null; this.reqId = 0;
    root.innerHTML = `<div class="search">
      <div class="search-bar">
        <div class="search-field">
          ${I.search}
          <input type="search" placeholder="Films, shows, directors…" aria-label="Search films and shows" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="search" />
          <button class="clear" type="button" aria-label="Clear search" tabindex="-1">${I.x}</button>
          <button class="esc" type="button" aria-label="Close search">Esc</button>
          <span class="progress" aria-hidden="true"></span>
        </div>
        <div class="chips" role="toolbar" aria-label="Filters">
          <div class="seg" role="group" aria-label="Type">
            <button type="button" data-type="all" aria-pressed="true">All</button><button type="button" data-type="movie" aria-pressed="false">Films</button><button type="button" data-type="tv" aria-pressed="false">Shows</button>
          </div>
          <button class="chip" type="button" data-menu="decade" aria-haspopup="menu" aria-expanded="false"><span>Decade</span>${I.down}</button>
          <button class="chip" type="button" data-menu="genre" aria-haspopup="menu" aria-expanded="false"><span>Genre</span>${I.down}</button>
          <button class="chip hot" type="button" data-diary aria-pressed="false">${I.star.replace('<svg', '<svg style="fill:currentColor;stroke:none"')} On my diary</button>
        </div>
      </div>
      <div class="results"></div>
      <p class="sr" aria-live="polite" data-live></p>
    </div>`;
    this.input = $('input', root);
    this.res = $('.results', root);
    this.prog = $('.progress', root);
    this.live = $('[data-live]', root);
    this.wire();
    this.renderZero();
  }
  wire() {
    const r = this.root;
    this.input.addEventListener('input', () => { this.state.q = this.input.value; this.changed(); });
    this.input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); const a = $('.top-result .top-link', this.res) || $('.rcard', this.res); if (a) { recents.add(this.state.q); a.click(); } }
      else if (e.key === 'ArrowDown') { const f = $('.top-result .top-link, .rcard, .recent-row .chip, .mood', this.res); if (f) { e.preventDefault(); f.focus(); } }
      else if (e.key === 'Escape' && !this.overlay && this.input.value) { e.preventDefault(); this.setQuery(''); }
    });
    $('.clear', r).onclick = () => { this.setQuery(''); this.input.focus(); };
    $('.esc', r).onclick = () => closeSearch();
    $$('.seg button', r).forEach((b) => (b.onclick = () => { this.state.type = b.dataset.type; this.syncChips(); this.changed(true); }));
    $('[data-diary]', r).onclick = () => { this.state.diary = !this.state.diary; this.syncChips(); this.changed(true); };
    $$('[data-menu]', r).forEach((b) => (b.onclick = () => this.menu(b)));
    this.res.addEventListener('click', (e) => {
      const a = e.target.closest('a[data-film]');
      if (a && this.state.q) recents.add(this.state.q);
      if (a && this.mode === 'log') {
        e.preventDefault(); e.stopPropagation();
        const m = metaStore.get(a.dataset.key);
        closeSearch();
        if (m) openLogger(m, null);
        return;
      }
      if (a && this.overlay) { e.preventDefault(); closeSearch(true); location.replace(a.getAttribute('href')); }
    });
  }
  setQuery(q) { this.input.value = q; this.state.q = q; this.changed(true); }
  setMode(mode) { this.mode = mode; this.input.placeholder = mode === 'log' ? 'What did you watch?' : 'Films, shows, directors…'; }
  syncChips() {
    const r = this.root, s = this.state;
    $$('.seg button', r).forEach((b) => b.setAttribute('aria-pressed', b.dataset.type === s.type));
    $('[data-diary]', r).setAttribute('aria-pressed', s.diary);
    const dc = $('[data-menu="decade"]', r), gc = $('[data-menu="genre"]', r);
    dc.classList.toggle('on', !!s.decade); dc.querySelector('span').textContent = s.decade ? `${s.decade}s` : 'Decade';
    gc.classList.toggle('on', !!s.genre); gc.querySelector('span').textContent = s.genre ? this.gmap?.get(s.genre) || 'Genre' : 'Genre';
  }
  async menu(btn) {
    const r = this.root;
    $('.chip-menu', r)?.remove();
    if (btn.getAttribute('aria-expanded') === 'true') { btn.setAttribute('aria-expanded', 'false'); return; }
    $$('[data-menu]', r).forEach((b) => b.setAttribute('aria-expanded', 'false'));
    const kind = btn.dataset.menu;
    let opts;
    if (kind === 'decade') opts = [[null, 'Any decade'], ...DECADES.map((d) => [d, `${d}s`])];
    else { this.gmap = await genres(); opts = [[null, 'Any genre'], ...[...this.gmap].sort((a, b) => a[1].localeCompare(b[1])).filter(([, n], i, arr) => arr.findIndex((x) => x[1] === n) === i)]; }
    const cur = this.state[kind];
    const menu = h(`<div class="chip-menu" role="menu">${opts.map(([v, l]) => `<button type="button" role="menuitemradio" aria-checked="${v === cur}" data-v="${v ?? ''}">${esc(l)}${v === cur ? I.check.replace('<svg', '<svg style="width:16px;height:16px"') : ''}</button>`).join('')}</div>`);
    const br = btn.getBoundingClientRect(), rr = $('.search', r).getBoundingClientRect();
    menu.style.left = `${clamp(br.left - rr.left, 0, rr.width - 210)}px`;
    menu.style.top = `${br.bottom - rr.top + 6}px`;
    $('.search', r).append(menu);
    btn.setAttribute('aria-expanded', 'true');
    const items = $$('button', menu);
    (items.find((b) => b.getAttribute('aria-checked') === 'true') || items[0]).focus();
    const close = (refocus) => { menu.remove(); btn.setAttribute('aria-expanded', 'false'); document.removeEventListener('pointerdown', outside, true); if (refocus) btn.focus(); };
    const outside = (e) => { if (!menu.contains(e.target) && e.target !== btn && !btn.contains(e.target)) close(); };
    document.addEventListener('pointerdown', outside, true);
    menu.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; this.state[kind] = b.dataset.v ? +b.dataset.v : null; if (kind === 'genre' && b.dataset.v && this.state.type === 'all') { /* genres differ across types; keep all */ } this.syncChips(); close(true); this.changed(true); };
    menu.onkeydown = (e) => {
      const i = items.indexOf(document.activeElement);
      if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length].focus(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true); }
      else if (e.key === 'Tab') close();
    };
  }
  hasFilters() { const s = this.state; return s.type !== 'all' || s.decade || s.genre || s.diary; }
  changed(now = false) {
    const q = this.state.q.trim();
    $('.clear', this.root).classList.toggle('show', !!this.state.q);
    clearTimeout(this.timer);
    if (!q && !this.hasFilters()) { (this.inflight || []).forEach((f) => f.ctrl.abort()); this.inflight = []; this.prog.classList.remove('on'); this.renderZero(); return; }
    if (q) this.renderDiaryRow(q); // instant, local
    this.timer = setTimeout(() => this.run(), now ? 0 : 120);
  }
  filterItem(m) {
    const s = this.state;
    if (s.type !== 'all' && m.type !== s.type) return false;
    if (s.decade && !(m.year && +m.year >= s.decade && +m.year < s.decade + 10)) return false;
    if (s.genre && !(m.genres || []).includes(s.genre)) return false;
    if (s.diary && !diaryFor(m.key).length) return false;
    return true;
  }
  diaryMatches(q) {
    const seen = new Set();
    return diary().map((e) => metaStore.get(KEY(e.type, e.id))).filter((m) => m && !seen.has(m.key) && seen.add(m.key) && (!q || m.title.toLowerCase().includes(q.toLowerCase())));
  }
  async run() {
    const s = this.state, q = s.q.trim();
    const sig = JSON.stringify({ ...s, q });
    // Abort stale requests — but a request for a prefix of what you're typing is still useful
    // ("kur" while typing "kurosawa"), so let at most one of those finish and paint.
    this.inflight = (this.inflight || []).filter((f) => {
      const keep = f.q && q.startsWith(f.q) && f.filters === JSON.stringify({ ...s, q: '' });
      if (!keep) f.ctrl.abort();
      return keep;
    }).slice(-1);
    const ctrl = new AbortController();
    const id = ++this.reqId;
    const entry = { q, ctrl, id, filters: JSON.stringify({ ...s, q: '' }) };
    this.inflight.push(entry);
    this.lastSig = sig;
    if (!this.shown) this.renderSkeleton(); else this.prog.classList.add('on');
    try {
      let items;
      if (s.diary) {
        await loadAll(diary());
        items = this.diaryMatches(q).filter((m) => this.filterItem(m));
      } else if (q) {
        const path = s.type === 'all' ? 'search/multi' : `search/${s.type}`;
        const pages = s.decade || s.genre ? [1, 2] : [1];
        const js = await Promise.all(pages.map((page) => tmdb(path, { query: q, include_adult: 'false', page }, { signal: ctrl.signal }).catch((e) => { if (page === 1) throw e; return { results: [] }; })));
        const j = { results: js.flatMap((x) => x.results) };
        const out = new Map();
        const ql = q.toLowerCase();
        const match = (name = '') => { const n = name.toLowerCase(); return n === ql ? 4 : n.startsWith(ql) ? 3 : new RegExp(`\\b${ql.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(n) ? 2 : n.includes(ql) ? 1 : 0; };
        // Relevance = how well the title (or the person) matches × how much people care, plus a nudge for your own diary.
        const push = (o, t, via) => {
          if (!o || (o.media_type && !['movie', 'tv'].includes(o.media_type))) return;
          const m = remember(norm(o, t));
          const fame = Math.log10((o.vote_count || 0) + 1);
          const score = (via != null ? via * .8 + fame * .5 : Math.max(match(m.title), match(o.original_title || o.original_name) * .8) * 1.5 + fame * .7 + Math.log10((o.popularity || 0) + 1) * .4) + (diaryFor(m.key).length ? 1.2 : 0);
          if (!out.has(m.key) || out.get(m.key).score < score) out.set(m.key, { m, score });
        };
        j.results.forEach((o) => { if (o.media_type === 'person') { const pm = match(o.name); if (pm) (o.known_for || []).forEach((k) => push(k, undefined, pm)); } else push(o, s.type === 'all' ? undefined : s.type); });
        items = [...out.values()].sort((a, b) => b.score - a.score).map((x) => x.m).filter((m) => this.filterItem(m)).slice(0, 31);
      } else {
        const t = s.type === 'tv' ? 'tv' : 'movie';
        const p = { sort_by: 'popularity.desc', 'vote_count.gte': s.decade && s.decade < 1980 ? 60 : 400, include_adult: 'false' };
        if (s.genre) p.with_genres = s.genre;
        if (s.decade) { const f = t === 'tv' ? 'first_air_date' : 'primary_release_date'; p[`${f}.gte`] = `${s.decade}-01-01`; p[`${f}.lte`] = `${s.decade + 9}-12-31`; }
        const j = await tmdb(`discover/${t}`, p, { signal: ctrl.signal });
        items = j.results.map((o) => remember(norm(o, t))).filter((m) => this.filterItem(m));
      }
      this.inflight = this.inflight.filter((f) => f !== entry);
      // Paint if this is the newest answer we've got; never let an older response overwrite a newer one.
      if (id < (this.painted || 0) || ctrl.signal.aborted) return;
      if (!this.state.q.trim() && !this.hasFilters()) return; // user cleared meanwhile
      this.painted = id;
      if (id === this.reqId) this.prog.classList.remove('on');
      this.renderResults(items, q);
    } catch (err) {
      this.inflight = (this.inflight || []).filter((f) => f !== entry);
      if (err.name === 'AbortError' || id !== this.reqId) return;
      this.prog.classList.remove('on');
      this.shown = false; this.topKey = null;
      this.res.innerHTML = errorHTML('The projector jammed.', 'Search couldn’t reach the film archive. Your diary still works offline.');
      $('[data-retry]', this.res).onclick = () => this.run();
    }
  }
  renderDiaryRow(q, topKey) {
    let row = $('.res-diary', this.res);
    const hits = this.diaryMatches(q).filter((m) => this.filterItem(m) && m.key !== (topKey ?? this.topKey)).slice(0, 8);
    if (!this.shown) return; // will be included in full render
    if (!row) return;
    row.hidden = !hits.length;
    $('.strip', row).innerHTML = hits.map((m, i) => rcardHTML(m, i)).join('');
  }
  renderSkeleton() {
    this.res.innerHTML = `<div class="top-result shimmer" style="--c:var(--bg-2)"></div><div class="rgrid">${Array.from({ length: 9 }, () => '<div><div class="ph shimmer" style="aspect-ratio:2/3;border-radius:9px"></div></div>').join('')}</div>`;
  }
  renderResults(items, q) {
    const res = this.res;
    if (!this.shown) {
      res.innerHTML = `<section class="res-diary" hidden><div class="zone-title"><h3>On your diary</h3><span class="mono">instant</span></div><div class="strip"></div></section>
        <div class="top-slot"></div><div class="zone-title grid-title"><h3>More results</h3><span class="mono"></span></div><div class="rgrid"></div><div class="res-empty"></div>`;
      this.shown = true; this.topKey = null;
    }
    if (q) this.renderDiaryRow(q, items[0]?.key); else $('.res-diary', res).hidden = true;
    const empty = $('.res-empty', res);
    if (!items.length) {
      $('.top-slot', res).innerHTML = ''; this.topKey = null;
      $('.rgrid', res).innerHTML = ''; $('.grid-title', res).hidden = true;
      empty.innerHTML = `<div class="empty-note fade-in"><b>Nothing on the sheet.</b>${q ? `No ${this.state.type === 'tv' ? 'shows' : this.state.type === 'movie' ? 'films' : 'matches'} for “${esc(q)}”` : 'Nothing matches'}${this.hasFilters() ? ' with these filters.' : '. Try a different spelling?'}${this.hasFilters() ? '<br><br><button class="pill" type="button" data-clear-filters>Clear filters</button>' : ''}</div>`;
      const cf = $('[data-clear-filters]', empty);
      if (cf) cf.onclick = () => { Object.assign(this.state, { type: 'all', decade: null, genre: null, diary: false }); this.syncChips(); this.changed(true); };
      this.live.textContent = 'No results';
      return;
    }
    empty.innerHTML = '';
    this.live.textContent = `${items.length} results`;
    const [top, ...rest] = items;
    const slot = $('.top-slot', res);
    if (this.topKey !== top.key) {
      this.topKey = top.key;
      const el = h(topHTML(top));
      slot.replaceChildren(el);
      if (!RM.matches) el.animate([{ opacity: 0, transform: 'translateY(10px) scale(.98)' }, { opacity: 1, transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.16,1,.3,1)' });
      posterColor(top.poster).then((c) => { const t = tones(c); if (t && el.isConnected) el.style.setProperty('--c', t.deep); });
      $('[data-log]', el).onclick = (e) => { e.preventDefault(); if (this.overlay) closeSearch(); openLogger(top, $('.ph', el)); };
    }
    $('.grid-title', res).hidden = !rest.length;
    $('.grid-title .mono', res).textContent = `${rest.length} frames`;
    flipGrid($('.rgrid', res), rest);
  }
  async renderZero() {
    this.shown = false; this.topKey = null;
    const res = this.res;
    const rec = recents.get();
    const dm = this.diaryMatches('').slice(0, 10);
    res.innerHTML = `
      ${rec.length ? `<section><div class="zone-title"><h3>Recent</h3><button class="link-btn" type="button" data-clear-recent>Clear</button></div>
        <div class="recent-row">${rec.map((q) => `<span class="chip" style="padding-right:4px"><button type="button" data-q="${esc(q)}" style="display:inline-flex;align-items:center;gap:6px;min-height:38px">${I.clock}${esc(q)}</button><button type="button" class="x" aria-label="Remove ${esc(q)}" data-rm="${esc(q)}" style="width:30px;height:30px;margin-left:2px">${I.x}</button></span>`).join('')}</div></section>` : ''}
      <section><div class="zone-title"><h3>Jump back in</h3><span class="mono">from your diary</span></div>
        <div class="strip">${dm.length ? dm.map((m, i) => rcardHTML(m, i)).join('') : Array.from({ length: 6 }, () => '<div class="rcard"><div class="ph shimmer" style="aspect-ratio:2/3;border-radius:9px"></div></div>').join('')}</div></section>
      <section><div class="zone-title"><h3>In the mood for…</h3><span class="mono">tap to browse</span></div>
        <div class="moods">${MOODS.map((m, i) => `<button class="mood fade-in" type="button" data-genre="${m.g}" style="--i:${i};--r:${(seed(m.name) * 2.4 - 1.2).toFixed(2)}deg"><b>${m.name}</b><span>${m.sub}</span></button>`).join('')}</div></section>
      <section><div class="zone-title"><h3>Trending this week</h3><span class="mono">roll 48 · frames 01–10</span></div>
        <div class="strip trending">${Array.from({ length: 6 }, () => '<div class="trend"><div class="rcard"><div class="ph shimmer" style="aspect-ratio:2/3;border-radius:9px"></div></div></div>').join('')}</div></section>`;
    $('[data-clear-recent]', res)?.addEventListener('click', () => { recents.clear(); this.renderZero(); });
    $$('[data-q]', res).forEach((b) => (b.onclick = () => { this.setQuery(b.dataset.q); this.input.focus(); }));
    $$('[data-rm]', res).forEach((b) => (b.onclick = () => { recents.remove(b.dataset.rm); this.renderZero(); }));
    $$('.mood', res).forEach((b) => (b.onclick = () => { this.state.genre = +b.dataset.genre; if (this.state.type === 'tv') this.state.type = 'all'; genres().then((g) => { this.gmap = g; this.syncChips(); }); this.syncChips(); this.changed(true); }));
    if (!dm.length) loadAll(diary()).then(() => { if (!this.shown && !this.state.q) { const s = $('.strip', res.children[rec.length ? 1 : 0]); const d2 = this.diaryMatches('').slice(0, 10); if (s && d2.length) s.innerHTML = d2.map((m, i) => rcardHTML(m, i)).join(''); } });
    // mood tiles tinted with real poster art
    const usedArt = new Set();
    MOODS.forEach(async (mo, i) => {
      try {
        const j = await tmdb('discover/movie', { with_genres: mo.g, sort_by: 'vote_count.desc', include_adult: 'false' });
        const pick = j.results.filter((r) => r.poster_path && !usedArt.has(r.id))[i % 2];
        if (pick) usedArt.add(pick.id);
        const tile = $(`.mood[data-genre="${mo.g}"]`, res);
        if (!pick || !tile) return;
        tile.insertAdjacentHTML('afterbegin', `<img alt="" src="${img(pick.poster_path, 'w185')}" onload="this.classList.add('ok')">`);
        const t = tones(await posterColor(pick.poster_path));
        if (t) tile.style.setProperty('--c', t.deep);
      } catch { /* tile keeps its default tint */ }
    });
    try {
      const j = await tmdb('trending/movie/week');
      const strip = $('.trending', res);
      if (!strip || this.shown) return;
      strip.innerHTML = j.results.slice(0, 10).map((o, i) => { const m = remember(norm(o, 'movie')); return `<div class="trend fade-in" style="--i:${i}"><span class="n" aria-hidden="true">${i + 1}</span>${rcardHTML(m, i, `${String(i + 1).padStart(2, '0')}A`)}</div>`; }).join('');
    } catch { const s = $('.trending', res); if (s) s.innerHTML = '<p class="mono" style="color:var(--ink-3)">Trending is offline right now.</p>'; }
  }
}

function rcardHTML(m, i = 0, frame = '') {
  const r = lastRating(m.key);
  return `<a class="rcard" href="#/film/${m.type}/${m.id}" data-film data-key="${m.key}" style="--i:${i}">
    ${ph(m.poster, '', 'w342', m.title, frame ? ` data-frame="${frame}"` : '')}
    ${r != null ? `<span class="sticker" aria-hidden="true">${half(r)}</span>` : ''}
    <p class="t">${esc(m.title)}</p><p class="y">${m.year || '—'} · ${m.type === 'tv' ? 'Series' : 'Film'}${r != null ? ` · <span class="sr">your rating ${r} stars</span>` : ''}</p>
  </a>`;
}
function topHTML(m) {
  const r = lastRating(m.key);
  return `<article class="top-result grainy">
    <div class="bd">${m.backdrop ? `<img src="${img(m.backdrop, 'w780')}" alt="" onload="this.classList.add('ok')">` : ''}</div>
    <a class="top-link" href="#/film/${m.type}/${m.id}" data-film data-key="${m.key}" aria-label="Top result: ${esc(m.title)} ${m.year}"></a>
    ${ph(m.poster, '', 'w342', m.title)}
    <div>
      <span class="label">Top result · ${m.type === 'tv' ? 'Series' : 'Film'}${m.year ? ` · ${m.year}` : ''}</span>
      <h3>${esc(m.title)}</h3>
      <p>${esc(m.overview)}</p>
      <div class="row">
        <button class="pill hot" type="button" data-log>${I.plus} Log it</button>
        ${r != null ? `<span class="on-diary">On your diary · ${half(r)}★</span>` : ''}
      </div>
    </div>
  </article>`;
}
/** Keyed FLIP reorder: survivors glide, newcomers fade up, leavers drop. */
function flipGrid(grid, items) {
  const before = new Map();
  $$(':scope > .rcard', grid).forEach((el) => before.set(el.dataset.key, { el, r: el.getBoundingClientRect() }));
  const nodes = items.map((m, i) => {
    const o = before.get(m.key);
    if (o) { before.delete(m.key); o.el.dataset.prev = '1'; return o.el; }
    const el = h(rcardHTML(m, i)); el.dataset.fresh = '1'; return el;
  });
  const prevRects = new Map(nodes.filter((n) => n.dataset.prev).map((n) => [n, [...grid.children].includes(n) ? n.getBoundingClientRect() : null]));
  before.forEach((o) => o.el.remove());
  grid.append(...nodes);
  if (RM.matches) { nodes.forEach((n) => { delete n.dataset.prev; delete n.dataset.fresh; }); return; }
  let k = 0;
  nodes.forEach((n) => {
    if (n.dataset.fresh) {
      delete n.dataset.fresh;
      n.animate([{ opacity: 0, transform: 'translateY(16px) scale(.94) rotate(-1.5deg)' }, { opacity: 1, transform: 'none' }], { duration: 460, delay: Math.min(k++, 12) * 24, easing: 'cubic-bezier(.22,1.2,.36,1)', fill: 'backwards' });
    } else {
      delete n.dataset.prev;
      const a = prevRects.get(n), b = n.getBoundingClientRect();
      if (!a) return;
      const dx = a.left - b.left, dy = a.top - b.top;
      if (Math.abs(dx) + Math.abs(dy) > 1) n.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 480, easing: 'cubic-bezier(.22,1.2,.36,1)' });
    }
  });
}

let pageSearch = null;
function renderSearchPage() {
  main.innerHTML = '';
  const page = h(`<div class="page search-page"></div>`);
  main.append(page);
  // Keep one search instance alive so results/filters survive tab switches.
  if (!pageSearch) pageSearch = new Search(h('<div></div>'));
  page.append(pageSearch.root);
  setTimeout(() => { if (!matchMedia('(pointer: coarse)').matches || !pageSearch.state.q) pageSearch.input.focus({ preventScroll: true }); }, 30);
}

/* overlay — search from anywhere */
let ovSearch = null, ovPushed = false, ovReturn = null;
function openSearch(mode = 'browse') {
  if (parse().name === 'search' && mode === 'browse') { pageSearch?.input.focus(); pageSearch?.input.select(); return; }
  const ov = $('#searchOverlay');
  closeRadial();
  if (!ovSearch) ovSearch = new Search($('.overlay-panel', ov), { overlay: true });
  ovSearch.setMode(mode);
  if (!ov.hidden) { ovSearch.input.focus(); return; }
  ovReturn = document.activeElement;
  ov.hidden = false; ov.classList.remove('closing');
  document.body.style.overflow = 'hidden';
  history.pushState({ ov: 1 }, '', location.href); ovPushed = true;
  ovSearch.input.focus({ preventScroll: true }); ovSearch.input.select();
}
function closeSearch(fromNav = false) {
  const ov = $('#searchOverlay');
  if (ov.hidden) return;
  ov.classList.add('closing');
  document.body.style.overflow = '';
  setTimeout(() => { ov.hidden = true; ov.classList.remove('closing'); }, RM.matches ? 0 : 200);
  if (ovPushed && !fromNav && history.state?.ov) { ovPushed = false; history.back(); }
  ovPushed = false;
  if (!fromNav && ovReturn && document.contains(ovReturn)) ovReturn.focus({ preventScroll: true });
}
window.addEventListener('popstate', () => { if (!$('#searchOverlay').hidden) { ovPushed = false; closeSearch(true); } });
$('#searchOverlay').addEventListener('click', (e) => { if (e.target.matches('[data-close-overlay]')) closeSearch(); });
$('#searchOverlay').addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); closeSearch(); }
  if (e.key === 'Tab') trap(e, $('.overlay-panel'));
});
document.addEventListener('click', (e) => {
  if (e.target.closest('[data-open-search]')) { e.preventDefault(); openSearch(); }
  if (e.target.closest('[data-quick-log]')) { e.preventDefault(); openSearch('log'); }
});
document.addEventListener('keydown', (e) => {
  const typing = e.target.closest?.('input, textarea, [contenteditable]');
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); if (!$('#searchOverlay').hidden) closeSearch(); else openSearch(); }
  else if (e.key === '/' && !typing && $('#logger').hidden) { e.preventDefault(); openSearch(); }
});
function trap(e, box) {
  const f = $$('a[href], button:not([disabled]), input, textarea, [tabindex="0"]', box).filter((x) => x.offsetParent !== null && !x.closest('[hidden]'));
  if (!f.length) return;
  const first = f[0], last = f[f.length - 1];
  if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
}

/* =============================================================== FILM === */
async function renderFilm(type, id) {
  const k = KEY(type, id);
  const known = metaStore.get(k);
  main.innerHTML = '';
  if (!id) { main.append(h(`<div class="page">${errorHTML('No film here.', 'That link doesn’t point at a film or show.', true)}</div>`)); return; }
  const el = h(filmShellHTML(type, id, known));
  main.append(el);
  wireFilmShell(el, type, id);
  // Let the shared-element poster land before the view transition snapshots.
  const pim = $('.film-poster img', el);
  if (heroPending && pim) await Promise.race([pim.decode().catch(() => {}), sleep(260)]);
  loadFilm(el, type, id);
}
function filmShellHTML(type, id, m = {}) {
  m = m || {};
  const posterSrc = heroPending?.src || (m.poster ? img(m.poster, 'w342') : '');
  const r = lastRating(KEY(type, id));
  return `<article class="film" data-key="${KEY(type, id)}">
    <header class="film-hero">
      <div class="bd">${m.backdrop ? `<img src="${img(m.backdrop, 'w1280')}" alt="" onload="this.classList.add('ok')">` : ''}</div>
      <div class="film-top">
        <button class="icon-btn" type="button" data-back aria-label="Back">${I.back}</button>
        <button class="icon-btn" type="button" data-open-search aria-label="Search">${I.search}</button>
      </div>
      <div class="film-head">
        <div class="film-poster">
          <div class="ph ${posterSrc ? '' : 'shimmer'}">${posterSrc ? `<img src="${posterSrc}" alt="Poster for ${esc(m.title || '')}" class="ok" ${heroPending ? 'style="view-transition-name:hero-poster"' : ''}>` : ''}</div>
          ${r != null ? `<span class="sticker" aria-label="Your rating ${r} stars">${half(r)}</span>` : ''}
        </div>
        <div>
          <span class="film-kicker" data-kicker>${type === 'tv' ? 'Series' : 'Film'}${m.year ? ` · ${m.year}` : ''}</span>
          <h1 class="film-title">${esc(m.title || ' ')}</h1>
          <div class="film-meta" data-meta>${m.title ? '&nbsp;' : '<span class="shimmer" style="display:inline-block;width:180px;height:16px;border-radius:4px"></span>'}</div>
        </div>
      </div>
      <p class="film-tagline" data-tagline hidden></p>
      <div class="film-actions">
        <button class="pill hot" type="button" data-log>${I.plus} Log it</button>
        <a class="pill" data-trailer hidden target="_blank" rel="noopener">${I.play} Trailer</a>
        <button class="pill" type="button" data-wl aria-pressed="${inWatchlist(KEY(type, id))}">${I.bookmark} <span>${inWatchlist(KEY(type, id)) ? 'On watchlist' : 'Watchlist'}</span></button>
      </div>
    </header>
    <div class="film-body">
      <div class="film-cols">
        <div>
          <p class="overview" data-overview>${esc(m.overview || '')}</p>
          <div class="film-genres" data-genres></div>
          <section class="history"><div class="sec-head"><h2>Your <em>history</em></h2><span class="mono" data-hcount></span></div><div class="stubs" data-history></div></section>
          <section data-cast-sec><div class="sec-head"><h2>On <em>screen</em></h2></div><div class="strip cast" data-cast>${Array.from({ length: 6 }, () => '<div class="person"><div class="ph shimmer"></div></div>').join('')}</div></section>
        </div>
        <div>
          <section><div class="sec-head"><h2>Where to <em>watch</em></h2><span class="mono" data-region></span></div><div class="providers" data-providers><div class="shimmer" style="height:54px;border-radius:12px"></div></div></section>
        </div>
      </div>
      <section data-more-sec><div class="sec-head"><h2>More like <em>this</em></h2></div><div class="strip" data-more>${Array.from({ length: 6 }, () => '<div class="rcard"><div class="ph shimmer" style="aspect-ratio:2/3;border-radius:9px"></div></div>').join('')}</div></section>
    </div>
    <button class="film-log-fab" type="button" data-log>${I.plus} Log it</button>
  </article>`;
}
function wireFilmShell(el, type, id) {
  $('[data-back]', el).onclick = () => (navCount > 1 ? history.back() : (location.hash = '#/today'));
  $$('[data-log]', el).forEach((b) => (b.onclick = () => { const m = metaStore.get(KEY(type, id)); if (m) openLogger(m, $('.film-poster', el)); }));
  const wl = $('[data-wl]', el);
  wl.onclick = () => {
    const on = wl.getAttribute('aria-pressed') !== 'true';
    setWatchlist(type, id, on);
    wl.setAttribute('aria-pressed', on);
    wl.querySelector('span').textContent = on ? 'On watchlist' : 'Watchlist';
    if (!RM.matches) wl.animate([{ transform: 'scale(.9) rotate(-4deg)' }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.34,1.56,.64,1)' });
    toast(on ? 'Pinned to your watchlist' : 'Off the watchlist');
  };
  renderHistory(el, KEY(type, id));
  const fab = $('.film-log-fab', el), heroLog = $('.film-actions [data-log]', el);
  const io = new IntersectionObserver(([en]) => fab.classList.toggle('show', !en.isIntersecting), { rootMargin: '-60px 0px 0px 0px' });
  io.observe(heroLog);
}
function renderHistory(el, k) {
  const list = diaryFor(k);
  $('[data-hcount]', el).textContent = list.length ? `${list.length} ${list.length > 1 ? 'viewings' : 'viewing'}` : '';
  $('[data-history]', el).innerHTML = list.length
    ? list.map((e, i) => ticketHTML(e, i, false).replace(/<a class="ticket([^"]*)"[^>]*>/, '<div class="ticket$1" style="--i:' + i + '">').replace(/<\/a>\s*$/, '</div>')).join('')
    : `<div class="history-empty"><span>Not on your diary yet. Seen it?</span><button class="pill hot" type="button" data-log-empty>${I.plus} Log it</button></div>`;
  const b = $('[data-log-empty]', el);
  if (b) b.onclick = () => { const m = metaStore.get(k); if (m) openLogger(m, $('.film-poster', el)); };
}
async function loadFilm(el, type, id) {
  let j;
  try {
    j = await tmdb(`${type}/${id}`, { append_to_response: 'credits,videos,recommendations,similar,watch/providers' });
  } catch (err) {
    if (!el.isConnected) return;
    el.querySelector('.film-hero').style.minHeight = '0';
    el.querySelector('.film-body').innerHTML = errorHTML(err.status === 404 ? 'No such film.' : 'The projector jammed.', err.status === 404 ? 'TMDB doesn’t know this one. The id may be wrong.' : 'We couldn’t load this title. Check your connection.', err.status === 404);
    const rb = $('[data-retry]', el); if (rb) rb.onclick = () => renderFilm(type, id);
    $$('.film-actions, .film-log-fab', el).forEach((x) => (x.hidden = true));
    return;
  }
  if (!el.isConnected) return;
  const m = remember({ ...norm(j, type), full: true });
  const hero = $('.film-hero', el);
  document.title = `${m.title} · Intertitle`;
  // colour from the poster
  posterColor(m.poster).then((c) => {
    const t = tones(c);
    if (!t || !el.isConnected) return;
    el.style.setProperty('--c', t.deep);
    el.style.setProperty('--c-soft', t.soft);
  });
  const bd = $('.bd', hero);
  if (!bd.querySelector('img') && m.backdrop) bd.innerHTML = `<img src="${img(m.backdrop, 'w1280')}" alt="" onload="this.classList.add('ok')">`;
  const pimg = $('.film-poster .ph', el);
  if (!pimg.querySelector('img') && m.poster) { pimg.innerHTML = `<img src="${img(m.poster, 'w500')}" alt="Poster for ${esc(m.title)}" onload="this.classList.add('ok');this.parentNode.classList.remove('shimmer')">`; }
  else if (pimg.querySelector('img')) { const hi = new Image(); hi.src = img(m.poster, 'w500'); hi.decode().then(() => { const p = pimg.querySelector('img'); if (p) { p.src = hi.src; p.alt = `Poster for ${m.title}`; } }).catch(() => {}); }
  $('.film-title', el).textContent = m.title;
  const director = type === 'movie' ? (j.credits?.crew || []).filter((c) => c.job === 'Director').map((c) => c.name).slice(0, 2).join(' & ') : (j.created_by || []).map((c) => c.name).slice(0, 2).join(' & ');
  const rt = type === 'movie' ? (j.runtime ? `${Math.floor(j.runtime / 60)}h ${j.runtime % 60}m` : '') : `${j.number_of_seasons} season${j.number_of_seasons === 1 ? '' : 's'}${m.runtime ? ` · ~${m.runtime}m eps` : ''}`;
  $('[data-kicker]', el).textContent = `${type === 'tv' ? 'Series' : 'Film'} · ${(j.production_countries || j.origin_country || []).map((c) => c.iso_3166_1 || c).slice(0, 2).join(' / ')}${j.original_title && j.original_title !== m.title ? ` · ${j.original_title}` : j.original_name && j.original_name !== m.title ? ` · ${j.original_name}` : ''}`;
  $('[data-meta]', el).innerHTML = [m.year, rt, director ? `${type === 'tv' ? 'Created by' : 'Directed by'} <b>${esc(director)}</b>` : ''].filter(Boolean).join(' · ');
  if (j.tagline) { const t = $('[data-tagline]', el); t.textContent = j.tagline; t.hidden = false; }
  $('[data-overview]', el).textContent = j.overview || 'No synopsis on file.';
  $('[data-genres]', el).innerHTML = (j.genres || []).map((g) => `<span>${esc(g.name)}</span>`).join('');
  // trailer
  const vids = (j.videos?.results || []).filter((v) => v.site === 'YouTube');
  const tr = vids.find((v) => v.type === 'Trailer' && v.official) || vids.find((v) => v.type === 'Trailer') || vids.find((v) => v.type === 'Teaser') || vids[0];
  const ta = $('[data-trailer]', el);
  if (tr) { ta.href = `https://www.youtube.com/watch?v=${tr.key}`; ta.hidden = false; ta.setAttribute('aria-label', `Watch trailer on YouTube (opens new tab)`); }
  // cast
  const cast = (j.credits?.cast || []).slice(0, 14);
  $('[data-cast]', el).innerHTML = cast.length ? cast.map((c, i) => `<div class="person fade-in" style="--i:${i}">${c.profile_path ? ph(c.profile_path, c.name, 'w185') : `<div class="ph"><div class="ph-fallback">${esc(c.name.split(' ').map((x) => x[0]).join('').slice(0, 2))}</div></div>`}<b>${esc(c.name)}</b><span>${esc(c.character || '')}</span></div>`).join('') : '<p class="mono" style="color:var(--ink-3)">No cast listed.</p>';
  // providers: IN then US
  const pr = j['watch/providers']?.results || {};
  const region = pr.IN ? 'IN' : pr.US ? 'US' : null;
  const pv = $('[data-providers]', el);
  $('[data-region]', el).textContent = region ? (region === 'IN' ? 'India' : 'United States · not in India') : '';
  if (!region) pv.innerHTML = '<div class="history-empty">Not streaming in India or the US right now. Check back, or hunt down a disc.</div>';
  else {
    const g = pr[region];
    const rows = [['flatrate', 'Stream'], ['free', 'Free'], ['ads', 'With ads'], ['rent', 'Rent'], ['buy', 'Buy']].filter(([key]) => g[key]?.length);
    pv.innerHTML = rows.map(([key, label]) => `<div class="prov-group"><span class="mono">${label}</span>${g[key].slice(0, 4).map((p) => `<a class="prov" href="${esc(g.link)}" target="_blank" rel="noopener"><img src="${img(p.logo_path, 'w92')}" alt="" loading="lazy">${esc(p.provider_name)}</a>`).join('')}</div>`).join('') + '<p class="mono" style="color:var(--ink-3);margin:4px 0 0">Availability via JustWatch</p>';
    if (!rows.length) pv.innerHTML = '<div class="history-empty">No providers listed.</div>';
  }
  // more like this
  const recs = (j.recommendations?.results?.length ? j.recommendations.results : j.similar?.results || []).filter((r) => r.poster_path).slice(0, 14);
  if (recs.length) $('[data-more]', el).innerHTML = recs.map((r, i) => rcardHTML(remember(norm(r, type)), i)).join('');
  else $('[data-more-sec]', el).hidden = true;
}

function errorHTML(title, body, noRetry = false) {
  return `<div class="error-card fade-in" role="alert"><b>${esc(title)}</b><p>${esc(body)}</p>${noRetry ? '<a class="pill" href="#/today">Back to Today</a>' : '<button class="pill hot" type="button" data-retry>Try again</button>'}</div>`;
}

/* ============================================================= LOGGER === */
let loggerResolve = null;
function openLogger(m, originEl) {
  if (!m) return Promise.resolve(null);
  if (loggerResolve) loggerResolve(null);
  const lg = $('#logger');
  const ret = document.activeElement;
  const st = { rating: lastRating(m.key) ?? 0, liked: false, rewatch: diaryFor(m.key).length > 0, date: TODAY };
  const starSVG = (i) => `<svg viewBox="0 0 24 24" aria-hidden="true"><defs><clipPath id="lgc${i}"><rect width="0" height="24"/></clipPath></defs><path class="s-bg" d="${STAR}"/><path class="s-fg" d="${STAR}" clip-path="url(#lgc${i})"/></svg>`;
  lg.innerHTML = `<div class="scrim"></div>
    <div class="flip-stage">
      <div class="flip-card">
        <div class="face front" aria-hidden="true">${ph(m.poster, '', 'w500', m.title)}<span class="sticker"></span></div>
        <div class="face back" role="dialog" aria-modal="true" aria-labelledby="lg-t">
          <div class="lg-top"><div><span class="mono">Logging · ${m.type === 'tv' ? 'Series' : 'Film'}${m.year ? ` · ${m.year}` : ''}</span><h2 class="lg-title" id="lg-t">${esc(m.title)}</h2></div>
            <button class="icon-btn lg-close" type="button" aria-label="Cancel">${I.x}</button></div>
          <div class="rate"><span class="rate-num" aria-hidden="true">–</span>
            <div class="rate-stars" role="slider" tabindex="0" aria-label="Your rating" aria-valuemin="0" aria-valuemax="5" aria-valuenow="0" aria-valuetext="No rating">${[0, 1, 2, 3, 4].map(starSVG).join('')}</div></div>
          <div class="lg-toggles">
            <button class="lg-toggle like" type="button" aria-pressed="false">${I.heart} Liked</button>
            <button class="lg-toggle" type="button" data-rw aria-pressed="${st.rewatch}">${I.loop} Rewatch</button>
          </div>
          <div class="lg-dates" role="group" aria-label="Watched on">
            <button type="button" data-d="${TODAY}" aria-pressed="true">Today</button>
            <button type="button" data-d="${shiftDay(TODAY, -1)}" aria-pressed="false">Yesterday</button>
            <button type="button" data-d="${shiftDay(TODAY, -2)}" aria-pressed="false">${DAYS[D(shiftDay(TODAY, -2)).getDay()]} ${D(shiftDay(TODAY, -2)).getDate()}</button>
          </div>
          <textarea class="lg-review" placeholder="A line for future you (optional)" aria-label="Review"></textarea>
          <button class="lg-save" type="button">${I.check} Stick it on the wall</button>
        </div>
      </div>
    </div>`;
  lg.hidden = false; lg.classList.remove('closing');
  document.body.style.overflow = 'hidden';
  const stage = $('.flip-stage', lg), card = $('.flip-card', lg), stars = $('.rate-stars', lg), num = $('.rate-num', lg), save = $('.lg-save', lg);
  posterColor(m.poster).then((c) => { const t = tones(c); if (t) $('.face.back', lg).style.setProperty('--c', t.deep); });

  const setRating = (v, popIdx) => {
    v = clamp(Math.round(v * 2) / 2, 0, 5);
    if (v === st.rating && popIdx == null) return;
    const changed = v !== st.rating;
    st.rating = v;
    $$('clipPath rect', stars).forEach((r, i) => r.setAttribute('width', String(clamp(v - i, 0, 1) * 24)));
    num.textContent = v ? half(v) : '–';
    stars.setAttribute('aria-valuenow', v);
    stars.setAttribute('aria-valuetext', v ? `${v} stars` : 'No rating');
    if (changed && !RM.matches) {
      num.classList.remove('bump'); void num.offsetWidth; num.classList.add('bump');
      const s = $$('svg', stars)[Math.max(0, Math.ceil(v) - 1)];
      s?.classList.add('pop'); setTimeout(() => s?.classList.remove('pop'), 180);
      navigator.vibrate?.(4);
    }
  };
  st.rating = -1; setRating(lastRating(m.key) ?? 0);
  const fromX = (x) => { const r = stars.getBoundingClientRect(); return Math.ceil(clamp((x - r.left) / r.width, 0.001, 1) * 10) / 2; };
  let rating = false;
  stars.onpointerdown = (e) => { rating = true; try { stars.setPointerCapture(e.pointerId); } catch {} setRating(fromX(e.clientX)); };
  stars.onpointermove = (e) => { if (rating) setRating(fromX(e.clientX)); };
  stars.onpointerup = stars.onpointercancel = () => (rating = false);
  stars.onkeydown = (e) => {
    const map = { ArrowRight: .5, ArrowUp: .5, ArrowLeft: -.5, ArrowDown: -.5 };
    if (e.key in map) { e.preventDefault(); setRating(st.rating + map[e.key]); }
    else if (e.key === 'Home') { e.preventDefault(); setRating(0); }
    else if (e.key === 'End') { e.preventDefault(); setRating(5); }
    else if (/^[0-5]$/.test(e.key)) setRating(+e.key);
  };
  $('.like', lg).onclick = (e) => { st.liked = !st.liked; e.currentTarget.setAttribute('aria-pressed', st.liked); };
  $('[data-rw]', lg).onclick = (e) => { st.rewatch = !st.rewatch; e.currentTarget.setAttribute('aria-pressed', st.rewatch); };
  $$('.lg-dates button', lg).forEach((b) => (b.onclick = () => { st.date = b.dataset.d; $$('.lg-dates button', lg).forEach((x) => x.setAttribute('aria-pressed', x === b)); }));

  // Entrance: fly from origin, then flip to the rating face.
  const reduce = RM.matches;
  if (!reduce) {
    const o = originEl?.getBoundingClientRect?.();
    const s = stage.getBoundingClientRect();
    if (o && o.width) {
      const sx = o.width / s.width, dx = o.left + o.width / 2 - (s.left + s.width / 2), dy = o.top + o.height / 2 - (s.top + s.height / 2);
      stage.animate([{ transform: `translate(${dx}px, ${dy}px) scale(${sx}) rotate(-3deg)` }, { transform: 'none' }], { duration: 520, easing: 'cubic-bezier(.22,1.2,.36,1)' });
    } else stage.animate([{ transform: 'translateY(60px) scale(.85) rotate(-5deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 480, easing: 'cubic-bezier(.22,1.2,.36,1)' });
    setTimeout(() => { card.classList.add('flipped'); setTimeout(() => stars.focus({ preventScroll: true }), 420); }, 360);
  } else { card.style.transition = 'none'; card.classList.add('flipped'); stars.focus(); }

  let done = false;
  const finish = async (saved) => {
    if (done) return; done = true;
    lg.onkeydown = null;
    if (saved) {
      save.disabled = true;
      const sticker = $('.face.front .sticker', lg);
      sticker.textContent = half(st.rating) || '♥';
      card.style.transition = reduce ? 'none' : '';
      card.classList.remove('flipped');
      if (!reduce) await sleep(520);
      sticker.classList.add('stuck');
      if (!reduce) await sleep(650);
      if (!reduce) await settle(stage.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateY(46vh) scale(.3) rotate(-14deg)', opacity: 0 }], { duration: 420, easing: 'cubic-bezier(.5,0,.75,0)', fill: 'forwards' }), 420);
    } else if (!reduce) {
      card.classList.remove('flipped');
      await settle(stage.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(30px) scale(.92)' }], { duration: 260, easing: 'ease-in', fill: 'forwards' }), 260);
    }
    lg.classList.add('closing');
    await sleep(reduce ? 0 : 120);
    lg.hidden = true; lg.innerHTML = '';
    if ($('#searchOverlay').hidden) document.body.style.overflow = '';
    if (ret && document.contains(ret)) ret.focus({ preventScroll: true });
    const r = loggerResolve; loggerResolve = null;
    let entry = null;
    if (saved) {
      entry = addLog({ type: m.type, id: m.id, date: st.date, rating: st.rating, liked: st.liked, rewatch: st.rewatch, review: $('.lg-review', lg)?.value?.trim() || savedReview || undefined });
      afterLogChange(m.key);
      toast(`${m.title} stuck to your wall`, { label: 'Undo', fn: () => { removeLog(entry.uid); afterLogChange(m.key); toast('Unstuck'); } });
    }
    r?.(entry);
  };
  let savedReview = '';
  save.onclick = () => {
    if (!st.rating) { if (!reduce) stars.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-8px)' }, { transform: 'translateX(8px)' }, { transform: 'translateX(-4px)' }, { transform: 'none' }], { duration: 360 }); stars.focus(); toast('Give it some stars first'); return; }
    savedReview = $('.lg-review', lg).value.trim();
    finish(true);
  };
  $('.lg-close', lg).onclick = () => finish(false);
  $('.scrim', lg).onclick = () => finish(false);
  lg.onkeydown = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finish(false); } else if (e.key === 'Tab') trap(e, $('.face.back', lg)); else if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') save.click(); };
  return new Promise((res) => (loggerResolve = res));
}
function afterLogChange(k) {
  const r = parse();
  if (r.name === 'today') { todayFirst = true; renderToday(); }
  else if (r.name === 'diary') renderDiary();
  else if (r.name === 'film') {
    const el = $('.film');
    if (el && el.dataset.key === k) {
      renderHistory(el, k);
      const rr = lastRating(k);
      const poster = $('.film-poster', el);
      poster.querySelector('.sticker')?.remove();
      if (rr != null) {
        const s = h(`<span class="sticker" aria-label="Your rating ${rr} stars">${half(rr)}</span>`);
        poster.append(s);
        if (!RM.matches) s.animate([{ transform: 'scale(2.2) rotate(30deg)', opacity: 0 }, { transform: 'rotate(-10deg)', opacity: 1 }], { duration: 600, easing: 'cubic-bezier(.34,1.56,.64,1)' });
      }
    }
  }
}

/* =============================================================== boot === */
(() => {
  const sp = new URLSearchParams(location.search);
  if (sp.get('id')) history.replaceState(null, '', `${location.pathname}#/film/${sp.get('type') === 'tv' ? 'tv' : 'movie'}/${+sp.get('id')}`);
  if (!location.hash) history.replaceState(null, '', '#/today');
  navigate();
  // warm the metadata cache in the background so search's diary matches are instant
  loadAll([...diary(), ...watchlist()]);
  genres();
})();
