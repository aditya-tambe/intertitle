/* Intertitle · app mockup shell: hash router, printed-card page moves (view transitions), poster→film morph there and
   back, entrances (full once, quick on revisits, below-fold on scroll), patch-not-rebuild data updates, carousel memory,
   search-from-anywhere (⌘K, /, pull-down), keyboard, palette rail. Motion rules live at the top of css/motion.css. */
import { $, $$, prefs, PALETTES, setPalette, pickPalette, initFilters, syncMotionClass, fitGiants, enter, animOK, toast, settleImages, onPalette, announce, haptic, countUp } from './core.js';
import { onData } from './data.js';
import { closeMenu, initPills, syncPills, segPill } from './ui.js';
import * as today from './today.js';
import * as diary from './diary.js';
import * as shelf from './shelf.js';
import * as stats from './stats.js';
import * as settings from './settings.js';
import * as film from './film.js';
import * as search from './search.js';
import * as log from './log.js';

const VIEWS = { today, diary, shelf, stats, settings, film };
const ORDER = { today: 0, diary: 1, shelf: 2, stats: 3, settings: 4, film: 5 };
const main = $('#main');
const view = $('#view');
const html = document.documentElement;

/* ---------------- boot visuals ---------------- */
syncMotionClass();
html.classList.toggle('grain', !!prefs.grain);
initFilters();
initPills();

/* ---------------- routing ---------------- */
function parse(hash) {
  const p = (hash || '').replace(/^#/, '') || '/today';
  let m;
  if ((m = p.match(/^\/film\/(movie|tv)\/(\d+)$/))) return { name: 'film', path: p, params: { type: m[1], id: +m[2] } };
  if (p === '/search' || p.startsWith('/search?')) return { name: 'search', overlay: true, path: p };
  if ((m = p.match(/^\/log(?:\/(movie|tv)\/(\d+)|\/edit\/(\w+))?$/))) return { name: 'log', overlay: true, path: p, params: m[3] ? { edit: m[3] } : m[1] ? { type: m[1], id: +m[2] } : {} };
  const [bare, query = ''] = p.split('?');
  const n = bare.replace(/^\//, '');
  if (VIEWS[n] && n !== 'film') return { name: n, path: p, params: Object.fromEntries(new URLSearchParams(query)) };
  return { name: 'today', path: '/today', params: {} };
}

let current = null;          // { name, path, params, mod }
let morphKey = null;         // poster → film shared element
let morphSrc = null;         // the exact pixels the poster was showing, so the hero lands on them
let morphFrom = null;        // where the poster came from, so the hero can fly home to it
let activeVT = null;
const pendingNames = new Set();   // elements named before a transition starts (the clicked poster)
const scrolls = new Map();
const carMem = new Map();         // path → Map(carousel label → scrollLeft)
const seen = new Set();           // routes that have had their full entrance this session
export const state = { get current() { return current; } };

const routeKey = (r) => (r.name === 'film' ? `film:${r.params.type}:${r.params.id}` : r.name);
const titleOf = (r, mod) => (mod && mod.title ? mod.title(r.params) : r.name);

/* push into film (and film to film), pop out of it, tabs wipe by their order */
function dirFor(from, to) {
  if (!from || to.name === 'film') return 'push';
  if (from.name === 'film') return 'pop';
  return (ORDER[to.name] ?? 0) >= (ORDER[from.name] ?? 0) ? 'right' : 'left';
}

function updateNav(name) {
  $$('[data-tab]').forEach((a) => {
    const on = a.dataset.tab === name;
    if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  syncPills();
}

/* carousels keep their place across rebuilds and revisits (the week strip never jumps to 0) */
const carKey = (tr, i) => tr.getAttribute('aria-label') || tr.id || `#${i}`;
function saveCars(path) {
  const m = new Map();
  $$('.car-track', view).forEach((tr, i) => m.set(carKey(tr, i), tr.scrollLeft));
  carMem.set(path, m);
}
function restoreCars(path, page) {
  const m = carMem.get(path);
  if (!m) return;
  $$('.car-track', page).forEach((tr, i) => { const v = m.get(carKey(tr, i)); if (v != null && v !== tr.scrollLeft) tr.scrollLeft = v; });
}

/* quick rise: revisits and active-tab taps */
function quickRise(el, ms = 700) {
  if (!el || !animOK()) return;
  clearTimeout(el._qT);
  el.classList.remove('quick-rise');
  void el.offsetWidth;
  el.classList.add('quick-rise');
  el._qT = setTimeout(() => el.classList.remove('quick-rise'), ms);
}

/* below-fold giants, badges and counters wait under the line and rise as they scroll in */
let io = null;
function armBelowFold(page, mode) {
  if (!animOK() || document.hidden || !('IntersectionObserver' in window)) return;
  const top = main.getBoundingClientRect().top;
  const lim = main.clientHeight;
  const els = $$('.giant, .badge, [data-count]', page).filter((el) => { const b = el.getBoundingClientRect(); return b.height > 0 && b.top - top > lim; });
  if (!els.length) return;
  const obs = new IntersectionObserver((ents) => ents.forEach((en) => {
    if (!en.isIntersecting) return;
    obs.unobserve(en.target);
    reveal(en.target, mode);
  }), { root: main, rootMargin: '0px 0px -8% 0px', threshold: 0 });
  io = obs;
  els.forEach((el) => { el.classList.add('armed'); obs.observe(el); });
}
function reveal(el, mode) {
  el.classList.remove('armed');   // always, even if motion is off by now
  if (mode === 'quick') { quickRise(el, 700); return; }
  enter(el, 1600);
  if (el.matches('[data-count]')) countUp({ querySelectorAll: () => [el] });
}
function disarmVisible() {
  const b = main.getBoundingClientRect();
  $$('.armed', view).forEach((el) => {
    const r = el.getBoundingClientRect();
    if (r.bottom > b.top && r.top < b.bottom) { el.classList.remove('armed'); if (io) io.unobserve(el); }
  });
}

function build(r, { keepScroll = false, entrance = true } = {}) {
  if (current && current.mod.unmount) current.mod.unmount();
  if (current) { scrolls.set(current.path, main.scrollTop); saveCars(current.path); }
  if (io) { io.disconnect(); io = null; }
  const mod = VIEWS[r.name];
  const prevScroll = keepScroll ? main.scrollTop : (scrolls.get(r.path) || 0);
  const rk = routeKey(r);
  const mode = !entrance ? 'none' : seen.has(rk) ? 'quick' : 'full';
  if (mode !== 'none') seen.add(rk);
  view.dataset.view = r.name;
  view.dataset.entrance = mode;
  view.innerHTML = `<div class="page">${mod.render(r.params, { morphKey, morphSrc })}</div>`;
  const page = view.firstElementChild;
  current = { ...r, mod };
  updateNav(r.name === 'film' ? '' : r.name);
  fitGiants(page);
  $$('.giant', page).forEach((g) => g.style.setProperty('--n', String($$('.ch', g).length || 1)));
  if (mod.mount) mod.mount(page, r.params);
  $$('.seg', page).forEach(segPill);
  settleImages(view);
  main.scrollTop = r.name === 'film' && !keepScroll ? 0 : prevScroll;
  restoreCars(r.path, page);
  if (mode === 'full') enter(view);
  else if (mode === 'quick') quickRise(page, 700);
  if (mode !== 'none') armBelowFold(page, mode);
  document.title = `${titleOf(r, mod)} · Intertitle`;
  return page;
}

/* focus follows the route: keyboard/tab nav keeps its place and hears the title; everything else lands on the giant */
function settleFocus(page) {
  const ae = document.activeElement;
  if (ae && ae.closest && ae.closest('.tabbar, .rail')) { announce(`${titleOf(current, current.mod)}.`); return; }
  const g = $('.giant', page);
  if (g) g.focus({ preventScroll: true });
}

/* hold the reveal (≤80ms) until the art on screen is decoded, so pages arrive printed, not blank */
async function decodeVisible(page, toFilm) {
  const H = innerHeight;
  let imgs = $$('img', page).filter((i) => { if (i.classList.contains('base')) return false; const b = i.getBoundingClientRect(); return b.top < H && b.bottom > 0; });
  const hero = toFilm ? $('.film-hero-img', page) : null;
  if (hero) imgs = [hero, ...imgs.filter((i) => i !== hero)];
  imgs = imgs.slice(0, 6);
  if (!imgs.length) return;
  const done = (i) => i.classList.add('ok', 'no-fade');
  if (imgs.every((i) => i.complete && i.naturalWidth)) { imgs.forEach(done); return; }
  await Promise.race([
    Promise.all(imgs.map((i) => (i.decode ? i.decode() : Promise.resolve()).then(() => done(i)).catch(() => {}))),
    new Promise((res) => setTimeout(res, 80)),
  ]);
}

/* the way home: the poster this film came from, else any card or link for it that's on screen */
function findReturnTarget(r, { type, id }) {
  const href = `#/film/${type}/${id}`;
  const key = `${type}:${id}`;
  const vis = (img) => { const b = img.getBoundingClientRect(); return b.width > 0 && b.bottom > 0 && b.top < innerHeight && b.right > 0 && b.left < innerWidth; };
  const linkImgs = () => $$(`a[href="${href}"] img:not(.base)`, view);
  const mf = morphFrom && morphFrom.key === key ? morphFrom : null;
  if (mf && mf.routePath === r.path) {
    const at = linkImgs()[mf.index];
    if (at && vis(at)) return at;
    const sec = mf.sectionId && view.querySelector(`[id="${mf.sectionId}"]`);
    const inSec = sec ? $$(`a[href="${href}"] img:not(.base)`, sec).find(vis) : null;
    if (inSec) return inSec;
  }
  return $$(`.pc[data-key="${key}"] img:not(.base)`, view).find(vis) || linkImgs().find(vis) || null;
}

function clearPending() { pendingNames.forEach((el) => { el.style.viewTransitionName = ''; }); pendingNames.clear(); }

function show(r, opts = {}) {
  if (activeVT) { try { activeVT.skipTransition(); } catch (_) { /* already done */ } }
  const from = current;
  const dir = dirFor(from, r);
  const leavingFilm = from && from.name === 'film' && r.name !== 'film' ? { type: from.params.type, id: from.params.id } : null;
  const canVT = document.startViewTransition && animOK() && !opts.instant && from;
  if (!canVT) {
    clearPending();
    const page = build(r, opts);
    morphKey = null; morphSrc = null;
    if (leavingFilm) morphFrom = null;
    if (animOK() && from && !opts.instant) {
      view.classList.remove('slide-in', 'back');
      void view.offsetWidth;
      view.classList.add('slide-in');
      if (dir === 'pop' || dir === 'left') view.classList.add('back');
      setTimeout(() => view.classList.remove('slide-in', 'back'), 400);
    }
    if (from) settleFocus(page);
    return;
  }
  html.dataset.dir = dir;
  delete html.dataset.morph;
  const owned = new Set(pendingNames);
  pendingNames.clear();
  // morph back: the film hero flies home into the poster it came from
  if (leavingFilm) { const h = $('.film-hero-img', view); if (h) { h.style.viewTransitionName = 'poster'; owned.add(h); } }
  const toFilm = r.name === 'film';
  let updated = false;
  const vt = document.startViewTransition(async () => {
    updated = true;
    const page = build(r, opts);
    morphKey = null; morphSrc = null;
    $$('[style*="view-transition-name"]', view).forEach((el) => owned.add(el));
    if (leavingFilm) {
      const t = findReturnTarget(r, leavingFilm);
      if (t) { t.style.viewTransitionName = 'poster'; owned.add(t); html.dataset.morph = 'home'; } else html.dataset.morph = 'none';
      morphFrom = null;
    }
    settleFocus(page);
    await decodeVisible(page, toFilm);
  });
  activeVT = vt;
  // no rendering frames (hidden or throttled page): never leave the old page up waiting for a capture
  setTimeout(() => { if (!updated) { try { vt.skipTransition(); } catch (_) { /* done */ } } }, 250);
  const clean = () => {
    owned.forEach((el) => { el.style.viewTransitionName = ''; });
    if (activeVT === vt) { activeVT = null; delete html.dataset.morph; }
  };
  vt.ready.catch(() => {});
  vt.updateCallbackDone.catch((e) => console.warn(e));
  vt.finished.then(clean, clean);
}

function route() {
  const r = parse(location.hash);
  closeMenu(false, { instant: true });
  if (r.overlay) {
    if (!current) build(parse(`#${overlayBase || '/today'}`), { entrance: false });
    if (r.name === 'search') { log.close(true); search.open(); }
    else { search.close(true); log.open(r.params); }
    return;
  }
  overlayPushed = false;          // back on a screen: whatever overlay entry there was is behind us
  const hadOverlay = search.isOpen() || log.isOpen();
  search.close(true);
  log.close(true);
  if (current && current.path === r.path) { clearPending(); morphKey = null; morphSrc = null; return; }
  // same screen, new query (#/shelf → #/shelf?want, #/diary?uid=…): let the screen patch itself in place
  if (current && current.name === r.name && r.name !== 'film' && current.mod.patch) {
    const page = $('.page', view);
    let ok = false;
    try { ok = !!(page && current.mod.patch(page, { type: 'route', params: r.params })); } catch (err) { console.warn(err); }
    if (ok) { scrolls.set(r.path, main.scrollTop); current = { ...current, path: r.path, params: r.params }; return; }
  }
  show(r, { instant: hadOverlay && r.name !== 'film' });
}
let navCount = 0;
addEventListener('hashchange', (e) => {
  navCount++;
  // an overlay opened by a plain link or location.hash (diary "edit", shelf menus, toasts) still pushed a history
  // entry: remember the screen underneath so closing returns there, not to today
  const was = parse(new URL(e.oldURL).hash), now = parse(location.hash);
  if (now.overlay && !was.overlay && !overlayPushed) { overlayBase = was.path; overlayPushed = true; }
  route();
});

/* overlays push a history entry so back/esc closes them */
let overlayBase = null;
let overlayPushed = false;
export function openOverlay(path) {
  if (location.hash === `#${path}`) return;
  const cur = parse(location.hash);
  if (!cur.overlay) { overlayBase = cur.path; overlayPushed = true; location.hash = path; }
  else location.replace(`#${path}`);
}
export function closeOverlay() {
  const cur = parse(location.hash);
  if (!cur.overlay) return;
  if (overlayPushed) { overlayPushed = false; history.back(); }
  else location.replace(`#${overlayBase || '/today'}`);
}
search.init({ close: closeOverlay });
/* open the panel (and focus its field) in the same tick as the key, then let the router catch up: nothing typed is lost */
function openSearch() { if (!log.isOpen()) search.open(); openOverlay('/search'); }
log.init({ close: closeOverlay, openOverlay });

/* poster → film morph: name the clicked poster (and remember where it lives) before the hash changes */
const filmLink = (t) => (t instanceof Element ? t.closest('a[href^="#/film/"]') : null);
const posterImg = (a) => $('img.top', a) || $('img:not(.base)', a);
document.addEventListener('click', (e) => {
  const a = filmLink(e.target);
  if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
  clearPending();
  const href = a.getAttribute('href');
  const img = posterImg(a);
  morphKey = href.replace('#/film/', '').replace('/', ':');
  morphSrc = img ? (img.currentSrc || img.src) : null;
  if (img && current && view.contains(img)) {
    const list = $$(`a[href="${href}"] img:not(.base)`, view);
    const sec = img.closest('[id]');
    morphFrom = { key: morphKey, routePath: current.path, sectionId: sec && view.contains(sec) ? sec.id : '', index: Math.max(0, list.indexOf(img)) };
  } else morphFrom = { key: morphKey, routePath: null, sectionId: '', index: 0 };
  if (img && document.startViewTransition && animOK()) { img.style.viewTransitionName = 'poster'; pendingNames.add(img); }
}, true);

/* preload the film's big art on hover intent / press (image.tmdb.org always loads); prime the record on press only */
const preloaded = new Set();
function preloadArt(a) {
  const img = a && posterImg(a);
  const s = img && (img.currentSrc || img.src);
  if (!s || !/\/t\/p\/w\d+\//.test(s)) return;
  const u = s.replace(/\/w\d+\//, '/w780/');
  if (preloaded.has(u)) return;
  preloaded.add(u);
  const pre = new Image();
  pre.crossOrigin = 'anonymous';
  pre.decoding = 'async';
  pre.src = u;
}
const primed = new Set();
let primeAC = null;
function primeFilm(a) {
  if (typeof film.prime !== 'function') return;
  const m = (a.getAttribute('href') || '').match(/^#\/film\/(movie|tv)\/(\d+)$/);
  if (!m) return;
  const key = `${m[1]}:${m[2]}`;
  if (primed.has(key)) return;
  primed.add(key);
  if (primeAC) primeAC.abort();
  const ac = new AbortController();
  primeAC = ac;
  const to = setTimeout(() => ac.abort(), 2500);
  Promise.resolve().then(() => film.prime(key, { signal: ac.signal })).catch(() => {}).finally(() => {
    clearTimeout(to);
    if (ac.signal.aborted) primed.delete(key);
    if (primeAC === ac) primeAC = null;
  });
}
let hoverT = 0, hoverA = null;
document.addEventListener('pointerover', (e) => {
  if (e.pointerType !== 'mouse') return;
  const a = filmLink(e.target);
  if (!a || a === hoverA || !posterImg(a)) return;
  hoverA = a;
  clearTimeout(hoverT);
  hoverT = setTimeout(() => preloadArt(a), 80);
}, { passive: true });
document.addEventListener('pointerout', (e) => {
  if (!hoverA) return;
  if (e.relatedTarget instanceof Node && hoverA.contains(e.relatedTarget)) return;
  clearTimeout(hoverT);
  hoverA = null;
}, { passive: true });
document.addEventListener('pointerdown', (e) => { const a = filmLink(e.target); if (a) { preloadArt(a); primeFilm(a); } }, { passive: true, capture: true });
document.addEventListener('keydown', (e) => { if (e.key !== 'Enter') return; const a = filmLink(e.target); if (a) { preloadArt(a); primeFilm(a); } }, true);

/* data changes: let the screen patch itself; otherwise rebuild in place (scroll and carousels kept) */
onData((change) => {
  if (!current) return;
  const page = $('.page', view);
  if (current.mod.patch && change && page) {
    try { if (current.mod.patch(page, change)) return; } catch (err) { console.warn(err); }
  }
  build(current, { keepScroll: true, entrance: false });
});

/* ---------------- open log / search from anywhere ---------------- */
document.addEventListener('click', (e) => {
  const l = e.target.closest('[data-open-log]');
  if (l) { e.preventDefault(); const k = l.dataset.openLog; openOverlay(k ? `/log/${k.replace(':', '/')}` : '/log'); return; }
  const s = e.target.closest('[data-open-search]');
  if (s) { e.preventDefault(); openSearch(); }
});

/* tapping the tab you're on: back to the top, or (already there) the title rises again */
document.addEventListener('click', (e) => {
  const a = e.target instanceof Element && e.target.closest('[data-tab][aria-current="page"]');
  if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
  e.preventDefault();
  if (main.scrollTop > 4) main.scrollTo({ top: 0, behavior: animOK() ? 'smooth' : 'auto' });
  else if (animOK()) quickRise($('.page .giant', view), 600);
  haptic(6);
});

/* ---------------- keyboard: ⌘K, /, L, g-chords, esc ---------------- */
const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
$$('.mod-k').forEach((k) => { k.textContent = isMac ? '⌘K' : 'Ctrl K'; });
let gArmed = 0;
document.addEventListener('keydown', (e) => {
  const tgt = e.target instanceof Element ? e.target : document.body;
  const typing = tgt.closest('input, textarea, select, [contenteditable="true"]');
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); if (search.isOpen()) search.focus(); else openSearch(); return; }
  if (e.key === 'Escape') {
    if (closeMenu()) return;
    if (log.isOpen()) { e.preventDefault(); log.requestClose(); return; }
    if (search.isOpen()) { e.preventDefault(); closeOverlay(); return; }
    return;
  }
  if (typing || e.metaKey || e.ctrlKey || e.altKey) return;
  if (search.isOpen() || log.isOpen()) return;
  if (e.key === '/') { e.preventDefault(); openSearch(); return; }
  if (e.key === 'l' || e.key === 'L') { e.preventDefault(); openOverlay('/log'); return; }
  if (e.key === '?') { toast('⌘K search · L log · G then T / D / S / Y to jump · esc closes', { ms: 4200 }); return; }
  if (e.key === 'g') { gArmed = Date.now(); return; }
  if (gArmed && Date.now() - gArmed < 1000) {
    const to = { t: 'today', d: 'diary', s: 'shelf', y: 'stats', m: 'settings' }[e.key];
    gArmed = 0;
    if (to) { e.preventDefault(); location.hash = `#/${to}`; }
  }
});

/* ---------------- pull down to search (phone) ---------------- */
const pull = $('#pull');
let pd = null;
main.addEventListener('touchstart', (e) => {
  if (main.scrollTop > 0 || e.touches.length > 1 || innerWidth >= 1000) return;
  if (e.target.closest('.car-track, .deck, .stars-in, .swipe-row, input, textarea')) return;
  pd = { y: e.touches[0].clientY, x: e.touches[0].clientX, dy: 0 };
}, { passive: true });
main.addEventListener('touchmove', (e) => {
  if (!pd) return;
  const dy = e.touches[0].clientY - pd.y, dx = e.touches[0].clientX - pd.x;
  if (dy < 0 || Math.abs(dx) > Math.abs(dy)) { if (dy < -4) resetPull(); return; }
  pd.dy = dy;
  const p = Math.min(1, dy / 110);
  pull.style.transform = `translate(-50%, ${-80 + p * 100}px) rotate(${(1 - p) * -8}deg)`;
  pull.classList.toggle('armed', p >= 1);
  view.style.transform = `translateY(${Math.min(dy * 0.4, 70)}px)`;
}, { passive: true });
function resetPull() {
  pd = null;
  pull.classList.remove('armed');
  pull.style.transition = view.style.transition = 'transform .5s cubic-bezier(.2,1.3,.32,1)';
  pull.style.transform = ''; view.style.transform = '';
  setTimeout(() => { pull.style.transition = view.style.transition = ''; }, 520);
}
main.addEventListener('touchend', () => {
  if (!pd) return;
  const go = pd.dy >= 110;
  resetPull();
  if (go) openOverlay('/search');
});
main.addEventListener('touchcancel', resetPull);

/* ---------------- palette rail (desktop) ---------------- */
const pals = $('.rail-pals');
if (pals) {
  pals.innerHTML = PALETTES.map((p, n) => `<button type="button" style="--sp:${p.paper};--si:${p.ink}" aria-label="${p.name}: ${p.blurb}" aria-pressed="${n === prefs.palette}" data-pal="${n}"></button>`).join('');
  pals.addEventListener('click', (e) => {
    const b = e.target.closest('[data-pal]');
    if (!b) return;
    const n = +b.dataset.pal;
    const rc = b.getBoundingClientRect();
    const origin = { x: rc.left + rc.width / 2, y: rc.top + rc.height / 2, dir: 'ltr' };
    const where = typeof pickPalette === 'function' ? pickPalette(n, origin) : (setPalette(n, { origin }), 'app');
    if (where !== 'film') announce(`${PALETTES[n].name}. everything's reprinted.`);
  });
  onPalette((n) => $$('[data-pal]', pals).forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.pal === n))));
}

/* ---------------- layout ---------------- */
let rz = 0;
addEventListener('resize', () => { cancelAnimationFrame(rz); rz = requestAnimationFrame(() => { fitGiants(document); if (current && current.mod.resize && view.firstElementChild) current.mod.resize(view.firstElementChild); }); });
if (document.fonts) document.fonts.addEventListener('loadingdone', () => fitGiants(document));
document.addEventListener('visibilitychange', () => { if (document.hidden) return; fitGiants(document); disarmVisible(); });

/* ---------------- boot ---------------- */
const first = parse(location.hash);
if (first.overlay) {
  build(parse('#/today'), { entrance: false });
  overlayBase = '/today';
  route();
} else build(first);
const ready = () => { fitGiants(document); syncPills(); };
if (document.fonts && document.fonts.ready) Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 1500))]).then(ready);
else ready();

window.__intertitle = {
  go: (p) => { location.hash = p; }, setPalette, state, openOverlay, closeOverlay,
  canBack: () => navCount > 0,
  rerender: () => { if (current) build(current, { keepScroll: true, entrance: false }); },
  skipVT: () => { if (activeVT) { try { activeVT.skipTransition(); } catch (_) { /* done */ } } },
};
