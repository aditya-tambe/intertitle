/* Library-screen kit (film, diary, shelf, stats): thin adapters over shared hooks that other workstreams own
   (core.printShell, core.heroArt, ui.boing / collapseOut / insertIn, tmdb.getHue, setLogTarget). Each one uses the
   shared version when it exists and falls back to a local equivalent with the same contract when it doesn't. */
import * as core from './core.js';
import * as ui from './ui.js';
import * as tm from './tmdb.js';

const { $, $$, esc, PALETTES, paletteVars, prefs, SPRING } = core;
const html = document.documentElement;

/* motion is off when the person asked for it or the tab is hidden (rAF and WAAPI stall there) */
export const still = () => html.classList.contains('rm') || !core.animOK();

export const IMPORT_HREF = '#/settings?import';
export const FULL_DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

/* ---------------- micro-interactions ---------------- */
export function boing(el) {
  if (!el) return;
  if (typeof ui.boing === 'function') { ui.boing(el); return; }
  if (still()) return;
  el.animate([{ transform: 'scale(.6) rotate(-14deg)' }, { transform: 'none' }], { duration: 500, easing: SPRING });
}
/* height → 0, then gone */
export function collapseOut(el) {
  if (!el) return Promise.resolve();
  if (typeof ui.collapseOut === 'function') return Promise.resolve(ui.collapseOut(el));
  if (still()) { el.remove(); return Promise.resolve(); }
  const h = el.getBoundingClientRect().height;
  const cs = getComputedStyle(el);
  el.style.overflow = 'hidden';
  const a = el.animate([
    { height: `${h}px`, opacity: 1, marginTop: cs.marginTop, marginBottom: cs.marginBottom },
    { height: '0px', opacity: 0, marginTop: '0px', marginBottom: '0px' },
  ], { duration: 240, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' });
  return new Promise((res) => {
    const done = () => { el.remove(); res(); };
    a.finished.then(done, done);
    setTimeout(done, 400); // hidden tabs never finish
  });
}
/* 0 → measured height, fade and lift in */
export function insertIn(el) {
  if (!el) return;
  if (typeof ui.insertIn === 'function') { ui.insertIn(el); return; }
  if (still()) return;
  const h = el.getBoundingClientRect().height;
  el.style.overflow = 'hidden';
  const a = el.animate([
    { height: '0px', opacity: 0, transform: 'translateY(8px)' },
    { height: `${h}px`, opacity: 1, transform: 'none' },
  ], { duration: 280, easing: 'cubic-bezier(.2,.7,.2,1)' });
  const done = () => { el.style.overflow = ''; };
  a.finished.then(done, done);
}

/* ---------------- shell pair (film pages print the whole frame in their own two inks) ---------------- */
export const hasShell = () => typeof core.printShell === 'function';
export function printShell(n, opts = {}) {
  if (hasShell()) return core.printShell(n, opts);
  // no shared shell printer yet: scope the pair to the film page itself (the old behaviour)
  const f = $('.film');
  if (!f) return undefined;
  if (n == null) { f.removeAttribute('data-pal'); f.removeAttribute('style'); return undefined; }
  f.dataset.pal = String(n);
  f.setAttribute('style', paletteVars(n));
  return undefined;
}
/* the palette index currently printed on the shell */
export function shellPair() {
  if (typeof core.shellPalette === 'function') { const n = core.shellPalette(); return n == null ? prefs.palette : n; }
  const f = $('.film[data-pal]');
  return f ? +f.dataset.pal : prefs.palette;
}

export function setLogTarget(k, label) {
  if (typeof core.setLogTarget === 'function') return core.setLogTarget(k, label);
  if (typeof ui.setLogTarget === 'function') return ui.setLogTarget(k, label);
  if (window.__intertitle && typeof window.__intertitle.setLogTarget === 'function') return window.__intertitle.setLogTarget(k, label);
  // fallback: point the FAB / rail button at this film
  $$('.logbtn, .rail-log').forEach((b) => {
    if (k) { b.dataset.openLog = k; if (b.classList.contains('logbtn')) b.setAttribute('aria-label', label ? `log ${label}` : 'Log a film'); }
    else { b.dataset.openLog = ''; if (b.classList.contains('logbtn')) b.setAttribute('aria-label', 'Log a film'); }
  });
  return undefined;
}

/* ---------------- hue cache (single source: tmdb.js 'hues') ---------------- */
export function getHue(k) {
  if (typeof tm.getHue === 'function') return tm.getHue(k);
  const h = core.store.get('hues', {});
  return k in h ? h[k] : null;
}

/* ---------------- screen-printed hero cut-outs ---------------- */
// the shared core.heroArt prints one image (arch / circle / rect); the shelf's fan of three is printed here
export function heroArt(srcs, o = {}) {
  const list = (Array.isArray(srcs) ? srcs : [srcs]).filter(Boolean);
  if (!list.length) return '';
  const { shape = 'rect', bleed = null, tilt = 0, w = '58%', wD = '46%', cls = '' } = o;
  if (shape !== 'fan' && typeof core.heroArt === 'function') return core.heroArt(list, Object.assign({}, o, { cls: `shape-${shape} ${cls}`.trim() }));
  const imgs = (shape === 'fan' ? list.slice(0, 3) : list.slice(0, 1))
    .map((s, i) => `<span class="ha-i" style="--k:${i}"><img src="${esc(s)}" alt="" loading="eager" decoding="async" crossorigin="anonymous" style="filter:url(#duo)"></span>`).join('');
  return `<div class="hero-art shape-${shape} bleed-${bleed || 'none'} ${cls}" aria-hidden="true" style="--w:${w};--wD:${wD};--tilt:${tilt}deg;--n:${shape === 'fan' ? Math.min(3, list.length) : 1}">${imgs}</div>`;
}

/* ---------------- giant with an anchorable trailing period ---------------- */
// wraps the final "." in <span class="dot"> and drops `inner` (e.g. a badge) inside it
export function dotGiant(text, opts = {}, inner = '') {
  const h = core.giant(text, Object.assign({}, opts, { dotSpan: true }));
  const end = '>.</span>';
  const i = h.lastIndexOf(end);
  if (i < 0) return h;
  const s = h.lastIndexOf('<span', i);
  let tag = h.slice(s, i + 1);
  if (!/class="[^"]*\bdot\b/.test(tag)) tag = tag.includes('class="') ? tag.replace('class="', 'class="dot ') : tag.replace('<span', '<span class="dot"');
  return `${h.slice(0, s)}${tag}.${inner}</span>${h.slice(i + end.length)}`;
}

/* ---------------- duotone filters in a fixed pair (year card prints in its own pair) ---------------- */
const hex = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
export function duoFor(n) {
  if (document.getElementById(`duo-${n}`)) return `duo-${n}`;
  const id = `lib-duo-${n}`;
  if (document.getElementById(id)) return id;
  const live = document.getElementById('duo');
  const defs = live && live.parentNode;
  if (!live || !defs) return 'duo';
  const f = live.cloneNode(true);
  f.id = id;
  const p = PALETTES[n];
  const bands = [p.deep, p.ink, p.ink, p.pop, p.paper, p.paper].map(hex);
  const maps = f.querySelectorAll('feComponentTransfer');
  const map = maps[maps.length - 1];
  [...map.children].slice(0, 3).forEach((fn, ch) => {
    fn.setAttribute('type', 'discrete');
    fn.setAttribute('tableValues', bands.map((b) => (b[ch] / 255).toFixed(4)).join(' '));
  });
  defs.append(f);
  return id;
}

/* ---------------- menus with titled sections ---------------- */
// ui.openMenu renders flat items; titles are spliced in afterwards and the menu is re-clamped to the viewport
export function sectionMenu(sections, opts = {}) {
  const items = [];
  const starts = [];
  sections.forEach((s) => { starts.push([items.length, s.title]); items.push(...s.items); });
  ui.openMenu(items, opts);
  const m = $('#popmenu');
  if (!m) return;
  const btns = $$('button[data-i]', m);
  starts.forEach(([i, t]) => {
    const b = btns[i];
    if (!b) return;
    const h = document.createElement('div');
    h.className = 'pm-sec';
    h.setAttribute('aria-hidden', 'true');
    h.textContent = t;
    b.before(h);
  });
  const r = m.getBoundingClientRect();
  if (r.bottom > innerHeight - 10) m.style.top = `${Math.max(10, innerHeight - r.height - 10)}px`;
}

/* rect-in-viewport check against the scrolling main */
export function onScreen(el) {
  const b = el.getBoundingClientRect();
  return b.bottom > 0 && b.top < innerHeight && b.right > 0 && b.left < innerWidth;
}

/* drop extra markup (hero art, a badge) inside a giant, just before its closing tag */
export function giantWith(g, inner) {
  if (!inner) return g;
  const i = g.lastIndexOf('</');
  return `${g.slice(0, i)}${inner}${g.slice(i)}`;
}
/* split a title into at most two balanced lines for giant() ("|" breaks) */
export function twoLines(t, at = 14) {
  const s = String(t).replace(/\s+/g, ' ').trim();
  if (s.length <= at || !s.includes(' ')) return s;
  const words = s.split(' ');
  let best = s, score = 1e9;
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(' '), b = words.slice(i).join(' ');
    const sc = Math.max(a.length, b.length);
    if (sc < score) { score = sc; best = `${a}|${b}`; }
  }
  return best;
}

/* batched giant fitting for long lists (diary months, feature titles): core.fitGiants reads and writes per giant,
   which relayouts the whole page each time; this writes all, reads all, writes all. Giants opt in with data-lfit. */
export function lazyFit(html) { return html.replace(' data-fit="', ' data-lfit="'); }
export function fitBatch(scope = document) {
  const gs = $$('.giant[data-lfit]', scope).filter((h) => h.isConnected);
  if (!gs.length) return;
  gs.forEach((h) => { h.style.fontSize = '100px'; h.style.letterSpacing = ''; });
  const m = gs.map((h) => { const gi = $('.gi', h); return [h.clientWidth, gi ? gi.offsetWidth : 0]; });
  const wide = innerWidth >= 1000;
  gs.forEach((h, i) => {
    const [avail, w] = m[i];
    if (!avail || !w) return;
    const cap = (wide && +h.dataset.maxD) || +h.dataset.max || 320;
    const fs = Math.min(cap, (100 * avail * (+h.dataset.lfit || 0.96)) / w);
    h.style.fontSize = `${fs.toFixed(1)}px`;
    h.style.letterSpacing = fs < 30 ? '-.005em' : fs < 60 ? '-.02em' : fs < 120 ? '-.035em' : '';
    h.style.fontVariationSettings = fs < 60 ? '"SOFT" 100, "WONK" 1' : '';
  });
}
