/* Intertitle · shared helpers: palette engine, prefs, toast, giant type, stars, formatting. */
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const IMG = (size, p) => (p ? `https://image.tmdb.org/t/p/${size}${p}` : '');
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const SPRING = 'cubic-bezier(.2, 1.3, .32, 1)';
export const SOFT = 'cubic-bezier(.2, 1, .3, 1)';

/* ---------------- storage ---------------- */
const NS = 'intertitle.e.';
export const store = {
  get(k, d) { try { const v = localStorage.getItem(NS + k); return v == null ? d : JSON.parse(v); } catch (_) { return d; } },
  set(k, v) { try { localStorage.setItem(NS + k, JSON.stringify(v)); } catch (_) { /* private mode: fine */ } },
  del(k) { try { localStorage.removeItem(NS + k); } catch (_) { /* ignore */ } },
};

export const prefs = Object.assign({ palette: 0, grain: true, motion: 'system', autoColour: true, haptics: true }, store.get('prefs', {}));
export const savePrefs = () => store.set('prefs', prefs);

const rmq = matchMedia('(prefers-reduced-motion: reduce)');
export const reduce = () => prefs.motion === 'reduce' || (prefs.motion === 'system' && rmq.matches);
export function syncMotionClass() { document.documentElement.classList.toggle('rm', reduce()); }
rmq.addEventListener('change', syncMotionClass);
export const animOK = () => !reduce() && !document.hidden;

/* ---------------- palettes ---------------- */
// popOn: text/icons on a pop fill. popEdge: pop marks under 24px sitting straight on paper/ink with no disc or keyline.
export const PALETTES = [
  { name: 'matinee', blurb: 'butter & cobalt', paper: '#FBE38E', ink: '#2F4FC8', pop: '#F0642F', deep: '#141F5C', popOn: '#141F5C', popEdge: '#F0642F' },
  { name: 'night bus', blurb: 'sodium & midnight', paper: '#E4EE78', ink: '#241E58', pop: '#FF6FA3', deep: '#0B0926', popOn: '#0B0926', popEdge: '#FF6FA3' },
  /* OWNER DECISION: technicolor green lifted #1F8B5B → #28A36C so text on pop buttons reads (deep on pop 3.80 → 5.07). revert = change this one hex. */
  { name: 'technicolor', blurb: 'cream & lipstick', paper: '#FBEBD3', ink: '#BA1B2B', pop: '#28A36C', deep: '#45070F', popOn: '#45070F', popEdge: '#28A36C' },
  { name: 'last reel', blurb: 'silver & soot', paper: '#ECE7DC', ink: '#1D1C21', pop: '#E3A52B', deep: '#000000', popOn: '#000000', popEdge: '#000000' },
  { name: 'drive-in', blurb: 'peach & pine', paper: '#FFCBB0', ink: '#0F5849', pop: '#F7D046', deep: '#03261E', popOn: '#03261E', popEdge: '#03261E' },
];
const KEYS = ['paper', 'ink', 'pop', 'deep', 'popOn', 'popEdge'];
const cssVar = (k) => `--${k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`;   // popOn → --pop-on
const hex2rgb = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const rgbStr = (c) => `rgb(${c.map((v) => Math.round(v)).join(',')})`;
const toSet = (p) => Object.fromEntries(KEYS.map((k) => [k, hex2rgb(p[k])]));
export const paletteVars = (n) => KEYS.map((k) => `${cssVar(k)}:${PALETTES[n][k]}`).join(';');

const root = document.documentElement;
const bandsOf = (c) => [c.deep, c.ink, c.ink, c.pop, c.paper, c.paper];
function writeMap(map, c) {
  if (!map) return;
  const bands = bandsOf(c);
  $$('feFuncR, feFuncG, feFuncB', map).forEach((f, ch) => f.setAttribute('tableValues', bands.map((b) => (b[ch] / 255).toFixed(4)).join(' ')));
}
// writes the root tokens and the live #duo filter only; the fixed #duo-0..4 maps are never touched
function applyColours(c) {
  for (const k of KEYS) root.style.setProperty(cssVar(k), rgbStr(c[k]));
  writeMap($('.duo-map[data-pal="live"]'), c);
  $$('.flood').forEach((f) => f.setAttribute('flood-color', rgbStr(c[f.dataset.k])));
}
const setThemeColour = (n) => { const meta = $('meta[name="theme-color"]'); if (meta) meta.content = PALETTES[n].deep; };
/* fixed filters #duo-0..4 for film pages that print in their own pair */
export function initFilters() {
  const defs = $('#filter-defs');
  const live = $('#duo');
  PALETTES.forEach((p, n) => {
    const f = live.cloneNode(true);
    f.id = `duo-${n}`;
    const map = $('.duo-map', f);
    map.dataset.pal = String(n);
    writeMap(map, toSet(p));
    defs.append(f);
  });
  applyColours(toSet(PALETTES[prefs.palette] || PALETTES[0]));
  setThemeColour(prefs.palette);
  syncRailNote();
}

/* ---- print state: the app pair (prefs.palette) vs the pair the whole shell is printed in right now ---- */
let shellPal = null;                                   // null = the app pair; a number = a film's own pair
export const shellPalette = () => shellPal;
// app.js can register search.isOpen() || log.isOpen(); until then, read the dialogs' hidden state
let overlayOpen = () => { const s = document.getElementById('search'), l = document.getElementById('log'); return !!((s && !s.hidden) || (l && !l.hidden)); };
export const setOverlayCheck = (fn) => { overlayOpen = fn; };
let vtFlag = false, vtCount = 0;
export const markVT = (busy) => { vtFlag = !!busy; };
const vtBusy = () => vtFlag || vtCount > 0;
// count every view transition on the page (nav slides, morphs, reprints) so a recolour never stacks on one
if (document.startViewTransition && !document.startViewTransition.counted) {
  const orig = document.startViewTransition.bind(document);
  const counted = (cb) => {
    const vt = orig(cb);
    vtCount++;
    const done = () => { vtCount = Math.max(0, vtCount - 1); };
    vt.finished.then(done, done);
    return vt;
  };
  counted.counted = true;
  document.startViewTransition = counted;
}
const forcedColours = matchMedia('(forced-colors: active)');

const palListeners = new Set();
export const onPalette = (fn) => palListeners.add(fn);
// listeners get (the pair on screen now, { app, shell }) so rail swatches can mark the shell pair on film pages
const notify = (shown) => palListeners.forEach((fn) => fn(shown, { app: prefs.palette, shell: shown }));

function syncRailNote() {
  const note = $('.rail-pals-note');
  if (!note) return;
  note.textContent = `film only · app stays ${PALETTES[prefs.palette].name}`;
  note.hidden = shellPal === null;
}

/* reprint: the new print is dragged across the old one behind a pop-coloured squeegee bead, on an 8° angle */
function reprint(n, origin, instant) {
  const set = toSet(PALETTES[n]);
  if (instant || !animOK() || !document.startViewTransition || overlayOpen() || vtBusy() || forcedColours.matches) { applyColours(set); return; }
  const dir = (origin && origin.dir) || (origin && origin.x < innerWidth * 0.4 ? 'ltr' : origin && origin.y < innerHeight * 0.5 ? 'ttb' : 'ltr');
  $$('[style*="view-transition-name"]').forEach((el) => { el.style.viewTransitionName = ''; });
  root.dataset.dir = 'reprint';
  root.dataset.wipe = dir;
  root.classList.add('reprinting');
  $$('.squeegee').forEach((s) => s.parentNode.removeChild(s));
  const sq = document.createElement('i');
  sq.className = 'squeegee';
  sq.setAttribute('aria-hidden', 'true');
  sq.style.viewTransitionName = 'squeegee';
  sq.style.background = PALETTES[n].pop;
  document.body.append(sq);
  let vt = null;
  try { vt = document.startViewTransition(() => applyColours(set)); } catch (_) { vt = null; }
  let landed = false, watch = 0;
  const done = () => {
    if (landed) return;
    landed = true;
    clearTimeout(watch);
    if (sq.parentNode) sq.parentNode.removeChild(sq);
    root.classList.remove('reprinting');
    if (root.dataset.dir === 'reprint') delete root.dataset.dir;
    delete root.dataset.wipe;
    document.dispatchEvent(new CustomEvent('reprinted', { detail: { palette: n } }));
  };
  if (!vt) { applyColours(set); done(); return; }
  vt.ready.catch(() => {});
  vt.updateCallbackDone.catch(() => {});
  vt.finished.then(done, done);
  // a document that isn't painting frames never runs the transition: land the new print anyway
  watch = setTimeout(() => { if (landed) return; try { vt.skipTransition(); } catch (_) { /* ignore */ } applyColours(set); done(); }, 1400);
}

export function setPalette(n, opts = {}) {
  const { origin = null, instant = false } = opts && typeof opts === 'object' ? opts : { instant: !!opts };
  prefs.palette = n;
  savePrefs();
  syncRailNote();
  if (shellPal !== null) { notify(shellPal); return; }   // a film owns the print right now: save, don't recolour
  notify(n);
  setThemeColour(n);
  reprint(n, origin, instant);
}

/* one print per screen: a film page reprints the whole app (chrome included) in its own pair; null = back to the app pair */
export function printShell(n, { animate = false, origin = null } = {}) {
  if (n === undefined) n = null;
  if (n === shellPal) return;
  shellPal = n;
  const target = n ?? prefs.palette;
  if (n === null) delete root.dataset.shell; else root.dataset.shell = 'film';
  setThemeColour(target);
  syncRailNote();
  notify(target);
  reprint(target, origin, !animate);
  if (n !== null && /audit/.test(location.search)) auditPalettes(n);
}

/* rail swatches: on a film page they print just that film; elsewhere they change the app pair.
   film.js registers how to store a per-film override with onFilmOverride(fn(n)). */
let filmOverride = null;
export const onFilmOverride = (fn) => { filmOverride = fn; };
export function pickPalette(n, origin = null) {
  if (root.dataset.shell === 'film') {
    if (filmOverride) filmOverride(n);
    else {
      // nobody registered a per-film store: still print just this film (the page and its label), never the app default
      const f = $('.film');
      if (f) {
        f.dataset.pal = String(n);
        f.setAttribute('style', paletteVars(n));
        const b = $('[data-cycle] b', f);
        if (b) b.textContent = PALETTES[n].name;
      }
    }
    printShell(n, { animate: true, origin: { ...(origin || {}), dir: (origin && origin.dir) || 'ltr' } });
    announce(`printed in ${PALETTES[n].name}. just this film.`);
    return 'film';
  }
  setPalette(n, { origin });
  return 'app';
}

/* the log ring and rail button log the current film when you're on its page */
export function setLogTarget(key) {
  $$('.logbtn, .rail-log').forEach((b) => b.setAttribute('data-open-log', key || ''));
  const lb = $('.logbtn');
  if (lb) lb.setAttribute('aria-label', key ? 'Log this' : 'Log a film or show');
  const tp = $('.logbtn .ring textPath');
  if (tp) tp.textContent = key ? 'log this ✶ log this ✶ log this ✶ ' : 'log it ✶ log it ✶ log it ✶ log it ✶ ';
  // the rail button says the same thing as the ring
  const rl = $('.rail-log');
  if (rl) {
    const t = [...rl.childNodes].find((n) => n.nodeType === 3 && n.textContent.trim());
    if (t) t.textContent = key ? 'log this ' : 'log it ';
    rl.setAttribute('aria-label', key ? 'log this' : 'log a film or show');
  }
}

/* hue of each palette's ink, for "auto colour" film pages */
export function rgb2hsl([r, g, b]) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  let h = 0, s = 0;
  if (mx !== mn) {
    const d = mx - mn;
    s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
    h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h *= 60;
  }
  return [h, s, l];
}
export const PAL_HUES = PALETTES.map((p) => rgb2hsl(hex2rgb(p.ink)));

/* ---------------- feedback ---------------- */
// only after a real tap: Chrome logs a console error for every vibrate() before the first user activation
export function haptic(p = 8) {
  if (!prefs.haptics || !navigator.vibrate) return;
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
  try { navigator.vibrate(p); } catch (_) { /* ignore */ }
}
const live = () => $('#live');
export function announce(msg) { const l = live(); l.textContent = ''; setTimeout(() => { l.textContent = msg; }, 30); }

/* toast: one announcer (#live), pausable drain bar, undo by ⌘/Ctrl+Z, fling to dismiss, never focusable once gone */
export const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || '');
const TS = { timer: 0, hideT: 0, remain: 0, started: 0, undo: null, paused: false, wired: false };
const toastEl = () => $('#toast');
function toastRun() {
  clearTimeout(TS.timer);
  TS.started = performance.now();
  TS.timer = setTimeout(hideToast, TS.remain);
}
function toastPause() {
  const t = toastEl();
  if (!t || TS.paused || !t.classList.contains('show')) return;
  TS.paused = true;
  clearTimeout(TS.timer);
  TS.remain = Math.max(600, TS.remain - (performance.now() - TS.started));
  t.classList.add('paused');
}
function toastResume() {
  const t = toastEl();
  if (!t || !TS.paused) return;
  TS.paused = false;
  t.classList.remove('paused');
  if (t.classList.contains('show')) toastRun();
}
function wireToast(t) {
  if (TS.wired) return;
  TS.wired = true;
  t.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') toastPause(); });
  t.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && !t.contains(document.activeElement) && !drag) toastResume(); });
  t.addEventListener('focusin', toastPause);
  t.addEventListener('focusout', (e) => { if (!t.contains(e.relatedTarget) && !t.matches(':hover')) toastResume(); });
  t.addEventListener('click', (e) => {
    if (dragJustEnded) { e.preventDefault(); e.stopPropagation(); return; }
    if (e.target.closest('.toast-undo')) { const fn = TS.undo; hideToast(); if (fn) fn(); return; }
    if (e.target.closest('.toast-act')) hideToast();          // let the link navigate
  }, true);
  // fling sideways (or swipe down) to dismiss; below the threshold it springs back
  let drag = null, dragJustEnded = false;
  t.addEventListener('pointerdown', (e) => {
    if (!t.classList.contains('show') || (e.pointerType === 'mouse' && e.button !== 0)) return;
    drag = { x: e.clientX, y: e.clientY, dx: 0, dy: 0, id: e.pointerId, moved: false, samples: [[performance.now(), e.clientX]] };
  });
  t.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    drag.dx = e.clientX - drag.x; drag.dy = e.clientY - drag.y;
    drag.samples.push([performance.now(), e.clientX]);
    if (drag.samples.length > 5) drag.samples.shift();
    if (!drag.moved && Math.hypot(drag.dx, drag.dy) > 8) {
      drag.moved = true;
      try { t.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
      t.classList.add('dragging');
      toastPause();
    }
    if (drag.moved) t.style.transform = `translate(calc(-50% + ${drag.dx}px), ${Math.max(0, drag.dy)}px) rotate(${(drag.dx / 28).toFixed(2)}deg)`;
  });
  const end = (e) => {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    const g = drag; drag = null;
    if (!g.moved) return;
    dragJustEnded = true; setTimeout(() => { dragJustEnded = false; }, 60);
    t.classList.remove('dragging');
    const [t0, x0] = g.samples[0], [t1, x1] = g.samples[g.samples.length - 1];
    const vx = (x1 - x0) / Math.max(1, t1 - t0);
    const side = Math.abs(g.dx) > 60 || Math.abs(vx) > 0.5;
    const down = g.dy > 40 && g.dy > Math.abs(g.dx) * 1.5;
    if (side || down) {
      const s = Math.sign(g.dx || vx) || 1;
      t.style.transition = 'transform .22s cubic-bezier(.4,0,1,1), opacity .22s';
      t.style.transform = down && !side ? 'translate(-50%, 140px)' : `translate(calc(-50% + ${s * (innerWidth * 0.8)}px), ${Math.max(0, g.dy)}px) rotate(${s * 14}deg)`;
      t.style.opacity = '0';
      setTimeout(() => { hideToast(); t.style.transition = 'none'; t.style.transform = ''; t.style.opacity = ''; void t.offsetWidth; t.style.transition = ''; }, 220);
    } else {
      t.style.transform = '';      // the base transition springs it home
      toastResume();
    }
  };
  t.addEventListener('pointerup', end);
  t.addEventListener('pointercancel', end);
}
// ⌘Z / Ctrl+Z undoes whatever the visible toast offers (never while typing; no bare Z)
document.addEventListener('keydown', (e) => {
  if (!(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== 'z') return;
  const tgt = e.target instanceof Element ? e.target : document.body;
  if (tgt.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]')) return;
  const t = toastEl();
  const u = t && t.classList.contains('show') && $('.toast-undo', t);
  if (!u) return;
  e.preventDefault();
  u.click();
});

export function toast(msg, opts = {}) {
  const t = toastEl();
  if (!t) return;
  wireToast(t);
  const replacing = t.classList.contains('show');
  clearTimeout(TS.hideT);
  $('.toast-msg', t).textContent = msg;
  const acts = $('.toast-acts', t);
  if (acts) {
    let h = '';
    if (opts.action) h += `<a class="toast-act" href="${esc(opts.action.href)}">${esc(opts.action.label)}</a>`;
    if (opts.undo) h += `<button class="toast-undo" type="button">undo<kbd class="toast-kbd" aria-hidden="true">${isMac ? '⌘Z' : 'Ctrl Z'}</kbd></button>`;
    acts.innerHTML = h;
  }
  TS.undo = opts.undo || null;
  const ms = opts.ms ?? (opts.undo ? 8000 : 3200);
  TS.remain = ms; TS.paused = false;
  t.classList.remove('paused', 'dragging');
  t.style.setProperty('--toast-ms', `${ms}ms`);
  const bar = $('.toast-bar', t);
  if (bar) { bar.style.animation = 'none'; void bar.offsetWidth; bar.style.animation = ''; }
  t.removeAttribute('inert');
  if (replacing) {
    if (animOK()) { t.classList.remove('nudge'); void t.offsetWidth; t.classList.add('nudge'); }
  } else {
    t.style.transform = ''; t.style.opacity = '';
    t.classList.add('show');
  }
  announce(opts.speak || msg);
  if (opts.logged) ringSpin();
  toastRun();
}
export function hideToast() {
  const t = toastEl();
  if (!t) return;
  clearTimeout(TS.timer);
  TS.undo = null; TS.paused = false;
  if (t.contains(document.activeElement)) { const m = $('#main'); if (m) m.focus({ preventScroll: true }); }
  t.classList.remove('show', 'paused', 'nudge');
  t.setAttribute('inert', '');
  clearTimeout(TS.hideT);
  TS.hideT = setTimeout(() => { if (!t.classList.contains('show')) { const a = $('.toast-acts', t); if (a) a.innerHTML = ''; } }, 250);
}

/* the log ring whirls once when something gets logged */
export function ringSpin() {
  const b = $('.logbtn');
  if (!b || !animOK()) return;
  b.classList.remove('burst');
  void b.offsetWidth;
  b.classList.add('burst');
  clearTimeout(b._burstT);
  const off = () => { b.classList.remove('burst'); clearTimeout(b._burstT); };
  b.addEventListener('animationend', function h(e) { if (e.animationName === 'ringburst') { b.removeEventListener('animationend', h); off(); } });
  b._burstT = setTimeout(off, 1500);
}

/* search tab mirrors the overlay: pressed while it's open */
const sxEl = $('#search');
if (sxEl && 'MutationObserver' in window) {
  const syncSx = () => $$('.tab[data-open-search]').forEach((b) => b.setAttribute('aria-expanded', String(!sxEl.hidden)));
  new MutationObserver(syncSx).observe(sxEl, { attributes: true, attributeFilter: ['hidden'] });
  syncSx();
}

/* ---------------- contrast audit (?audit) ---------------- */
const lum = (h) => hex2rgb(h).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
export const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
export function auditPalettes(only = null) {
  const rows = {};
  PALETTES.forEach((p, n) => {
    if (only != null && n !== only) return;
    const checks = [
      ['pop/paper', p.pop, p.paper, 3], ['pop/ink', p.pop, p.ink, 3], ['popOn/pop', p.popOn, p.pop, 4.5],
      ['ink/paper', p.ink, p.paper, 4.5], ['deep/paper', p.deep, p.paper, 4.5],
      ['focus ink on paper', p.ink, p.paper, 3], ['focus paper on ink', p.paper, p.ink, 3],
    ];
    const row = {};
    checks.forEach(([k, a, b, min]) => {
      const c = contrast(a, b);
      row[k] = +c.toFixed(2);
      if (c < min) console.warn(`[audit] ${p.name}: ${k} ${c.toFixed(2)}:1 is under ${min}:1`);
    });
    rows[only != null ? `${p.name} (film)` : p.name] = row;
  });
  console.table(rows);
  return rows;
}
const AUDIT = /audit/.test(location.search);
if (AUDIT) setTimeout(() => auditPalettes(), 0);

/* ---------------- giant type ---------------- */
// "today." → per-letter spans inside clipped lines, so letters can rise in on a spring. "|" breaks lines.
export function giant(text, { tag = 'h1', fit = 0.96, max = 320, maxD = 0, cls = '', id = '' } = {}) {
  const lines = String(text).split('|');
  let ci = 0;
  const inner = lines.map((line) => `<span class="gl">${[...line].map((ch) => `<span class="ch" style="--ci:${ci++}">${ch === ' ' ? '&nbsp;' : esc(ch)}</span>`).join('')}</span>`).join('');
  const desc = /[gjpqy,]/.test(lines[lines.length - 1]) ? ' desc' : '';
  return `<${tag} class="giant${desc} ${cls}" data-fit="${fit}" data-max="${max}"${maxD ? ` data-max-d="${maxD}"` : ''}${id ? ` id="${id}"` : ''} tabindex="-1"><span class="sr-only">${esc(lines.join(' '))}</span><span class="gi" aria-hidden="true">${inner}</span></${tag}>`;
}
export function fitGiants(scope = document) {
  $$('.giant[data-fit]', scope).forEach((h) => {
    const inner = $('.gi', h);
    if (!inner) return;
    const avail = h.clientWidth;
    if (!avail) return;
    h.style.fontSize = '100px';
    h.style.letterSpacing = ''; h.style.fontVariationSettings = ''; h.style.fontOpticalSizing = '';
    // measure counting numerals at their final value, not wherever the count-up happens to be
    const counting = $$('[data-count]', h).map((el) => [el, el.textContent]);
    counting.forEach(([el]) => { el.textContent = (+el.dataset.count).toLocaleString('en-GB'); });
    const w = inner.offsetWidth || 1;
    const cap = (innerWidth >= 1000 && +h.dataset.maxD) || +h.dataset.max || 320;
    const target = avail * (+h.dataset.fit || 0.96);
    let fs = Math.min(cap, (100 * target) / w);
    // tracking tiers: small giants open up and use optical sizing; ≥120px keeps the CSS -.05em / opsz 144
    const tier = (s) => {
      h.style.fontSize = `${s.toFixed(1)}px`;
      h.style.letterSpacing = s < 30 ? '-.005em' : s < 60 ? '-.02em' : s < 120 ? '-.035em' : '';
      if (s < 60) { h.style.fontVariationSettings = '"SOFT" 100, "WONK" 1'; h.style.fontOpticalSizing = 'auto'; }
      else { h.style.fontVariationSettings = ''; h.style.fontOpticalSizing = ''; }
    };
    tier(fs);
    // looser tracking and optical sizing widen the line after the 100px measure: shrink once more so it never overruns
    const w2 = inner.offsetWidth;
    if (w2 > target + 0.5) { fs *= target / w2; h.style.fontSize = `${fs.toFixed(1)}px`; }
    counting.forEach(([el, t]) => { el.textContent = t; });
  });
  pinBadges(scope);
}

/* a badge may bite at most the outer half of the giant's final period: pin it to the last glyph, never to fixed coordinates.
   opt in with data-pin="#giantId" on the .badge */
export function pinBadge(badgeEl, giantEl, { dx = -10, dy = -18 } = {}) {
  if (!badgeEl || !giantEl) return;
  const last = $$('.ch', giantEl).pop();
  const par = badgeEl.offsetParent;
  if (!last || !par) return;
  const r = last.getBoundingClientRect(), pr = par.getBoundingClientRect();
  if (!r.width || !pr.width) return;
  const left = r.left - pr.left, top = r.top - pr.top;
  const bw = badgeEl.offsetWidth;
  const x = clamp(left + r.width - r.width * 0.5 + dx, 8, Math.max(8, pr.width - bw - 8));
  const y = top - badgeEl.offsetHeight + r.height * 0.35 + dy;
  badgeEl.style.left = `${x.toFixed(1)}px`;
  badgeEl.style.top = `${y.toFixed(1)}px`;
  badgeEl.style.right = 'auto';
  badgeEl.style.bottom = 'auto';
}
export function pinBadges(scope = document) {
  $$('[data-pin]', scope).forEach((b) => {
    let g = null;
    try { g = document.querySelector(b.dataset.pin); } catch (_) { g = null; }
    if (g) pinBadge(b, g, { dx: +(b.dataset.pinDx || -10), dy: +(b.dataset.pinDy || -18) });
  });
}

/* duotone hero art that overlaps the giant type and bleeds off an edge of its block */
// src may be a string or a list (the first usable one wins). w / wD (phone / desktop width) land as --w / --wD for the host's CSS.
export function heroArt(src, { shape = 'rect', bleed = '', tilt = 0, sticker = '', alt = '', w = '', wD = '', cls = '' } = {}) {
  const s = Array.isArray(src) ? src.filter(Boolean)[0] : src;
  if (!s) return '';
  const sh = ['arch', 'circle', 'rect'].includes(shape) ? shape : 'rect';
  const vars = `--tilt:${+tilt || 0}deg${w ? `;--w:${esc(w)}` : ''}${wD ? `;--wD:${esc(wD)}` : ''}`;
  return `<figure class="hero-art ha-${sh}${bleed && bleed !== 'none' ? ` bleed-${bleed}` : ''}${cls ? ` ${esc(cls)}` : ''}" style="${vars}" aria-hidden="true"><span class="ha-shadow"></span><img class="duo fade" src="${esc(s)}" alt="${esc(alt)}" decoding="async" crossorigin="anonymous">${sticker ? badge(sticker, { cls: 'ha-sticker' }) : ''}</figure>`;
}

/* entrance choreography is decoration: content is visible without .enter, and .enter is always removed */
export function enter(el, ms = 2600) {
  if (!el) return;
  clearTimeout(el._enterT);
  el.classList.remove('enter');
  if (!animOK()) return;
  void el.offsetWidth;
  el.classList.add('enter');
  el._enterT = setTimeout(() => el.classList.remove('enter'), ms);
}

/* count numerals up; final value is in the DOM from the start */
export function countUp(scope) {
  if (!animOK()) return;
  $$('[data-count]', scope).forEach((el) => {
    const to = +el.dataset.count;
    if (!to) return;
    const t0 = performance.now(), D = 1100;
    const fmt = (v) => Math.round(v).toLocaleString('en-GB');
    let raf;
    const tick = (now) => {
      const t = clamp((now - t0) / D, 0, 1);
      el.textContent = fmt(to * (1 - Math.pow(1 - t, 4)));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    setTimeout(() => { cancelAnimationFrame(raf); el.textContent = fmt(to); }, D + 300);
  });
}

/* ---------------- stars ---------------- */
const STAR = 'M12 2.6l2.75 6.2 6.75.6-5.1 4.45 1.52 6.6L12 16.98 6.08 20.45l1.52-6.6L2.5 9.4l6.75-.6z';
export function starsSVG(r, cls = '') {
  if (!r) return '';
  const full = Math.floor(r), half = r % 1 >= 0.5;
  let s = '';
  for (let i = 0; i < full; i++) s += `<svg viewBox="0 0 24 24"><path d="${STAR}"/></svg>`;
  if (half) s += `<svg viewBox="0 0 24 24" class="half"><path d="${STAR}" style="clip-path:inset(0 50% 0 0)"/></svg>`;
  return `<span class="stars ${cls}" role="img" aria-label="${starWords(r)}">${s}</span>`;
}
export const STAR_PATH = STAR;
export function starText(r) { if (!r) return ''; return '★'.repeat(Math.floor(r)) + (r % 1 ? '½' : ''); }
export function starWords(r) {
  if (!r) return 'not rated';
  const w = ['zero', 'one', 'two', 'three', 'four', 'five'][Math.floor(r)];
  return r < 1 ? 'half a star' : r % 1 ? `${w} and a half stars` : `${w} star${r >= 2 ? 's' : ''}`;
}
export const RATING_QUIPS = {
  0: 'no rating. mysterious.',
  0.5: 'half a star. a crime against cinema.',
  1: 'one star. you stayed till the end, at least.',
  1.5: 'the popcorn was good though.',
  2: 'fine. it was fine.',
  2.5: 'a solid, load-bearing shrug.',
  3: 'would watch on a long-haul flight.',
  3.5: 'good! genuinely good.',
  4: "you're telling people about this one.",
  4.5: "you'll still be talking about it in march.",
  5: 'cinema. pure cinema. no notes.',
};

/* ---------------- dates & numbers ---------------- */
export const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
export const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
export const parseD = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const isoD = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const todayISO = () => isoD(new Date());
export const daysAgo = (s) => Math.round((parseD(todayISO()) - parseD(s)) / 864e5);
export function fmtDay(s) {
  const n = daysAgo(s);
  if (n === 0) return 'today';
  if (n === 1) return 'yesterday';
  const d = parseD(s);
  return `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}`;
}
export function fmtRuntime(m) { if (!m) return ''; const h = Math.floor(m / 60), r = m % 60; return h ? `${h}h${r ? ` ${r}m` : ''}` : `${r}m`; }
export const pad4 = (n) => String(n).padStart(4, '0');
export const plural = (n, a, b) => `${n} ${n === 1 ? a : (b || `${a}s`)}`;

/* deterministic wobble per id, for the hand-placed look */
export const wob = (id, amt = 3) => ((((id * 9301 + 49297) % 233280) / 233280) - 0.5) * 2 * amt;

/* rotating sticker badge */
let badgeN = 0;
export function badge(text, { cls = '', len = 272 } = {}) {
  const id = `bd${++badgeN}`;
  return `<div class="badge ${cls}" aria-hidden="true"><svg viewBox="0 0 120 120"><defs><path id="${id}" d="M60 60 m-44 0 a44 44 0 1 1 88 0 a44 44 0 1 1 -88 0"/></defs><circle cx="60" cy="60" r="58" class="badge-bg"/><text class="badge-txt"><textPath href="#${id}" textLength="${len}">${esc(text)}</textPath></text><path class="badge-star" d="M60 44 l4.2 11.4 12 .6-9.4 7.6 3.2 11.6L60 68.6 50 75.2l3.2-11.6-9.4-7.6 12-.6z"/></svg></div>`;
}

export const ICON = {
  search: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.2" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M15.3 15.3 20 20" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>',
  back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  heart: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.3s-7.6-4.6-9.2-9.4C1.6 7.2 4 4 7.3 4c2 0 3.6 1.1 4.7 2.7C13.1 5.1 14.7 4 16.7 4 20 4 22.4 7.2 21.2 10.9 19.6 15.7 12 20.3 12 20.3z"/></svg>',
  re: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 12a7.5 7.5 0 0 1 13-5.1M19.5 12a7.5 7.5 0 0 1-13 5.1" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="M18.6 2.8v4.6H14M5.4 21.2v-4.6H10" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg>',
  plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/></svg>',
  check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/></svg>',
  undo: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 7H5V3M5.4 7A8 8 0 1 1 4 12" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  shuffle: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h3.5c4.5 0 6.5 10 11 10H21M3 17h3.5c1.6 0 2.8-1.2 3.9-2.8M13.6 9.8C14.7 8.2 15.9 7 17.5 7H21M18.5 4.5 21 7l-2.5 2.5M18.5 14.5 21 17l-2.5 2.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  dots: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5.5" cy="12" r="2.1" fill="currentColor"/><circle cx="12" cy="12" r="2.1" fill="currentColor"/><circle cx="18.5" cy="12" r="2.1" fill="currentColor"/></svg>',
  arrow: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h15M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  bookmark: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 3.5h11v17l-5.5-4-5.5 4z" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linejoin="round"/></svg>',
  palette: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="2.3"/><path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor"/></svg>',
  trash: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  pencil: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1-4.5L15.5 5a2.1 2.1 0 0 1 3 3L8 18.5zM13.5 7l3 3" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linejoin="round"/></svg>',
};

/* image fade-in, globally: never leaves a loaded image invisible */
document.addEventListener('load', (e) => { const t = e.target; if (t.tagName === 'IMG') t.classList.add('ok'); }, true);
export function settleImages(scope) { $$('img', scope).forEach((img) => { if (img.complete && img.naturalWidth) img.classList.add('ok'); }); }
