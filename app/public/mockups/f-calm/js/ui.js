/* Shared components: poster cards (print-peel reveal + corner fold), carousels, pop menus (grow from the press point,
   exit), the global poster quick menu, long-press with touch peek, sliding selection pills, FLIP reordering, and the
   patch helpers (collapseOut / insertIn / boing). */
import { $, $$, esc, IMG, ICON, starsSVG, wob, animOK, SPRING, SOFT, clamp, haptic, toast } from './core.js';
import { T } from './tmdb.js';
import { onWatch, toggleWatch } from './data.js';

export const filmHref = (k) => `#/film/${k.replace(':', '/')}`;

/* a poster that links to its film page. The duotone print sits on top; on hover / focus / a held press it peels up to
   reveal the full-colour still, which is only fetched (from cache) the first time the card is touched. */
export function posterCard(k, { sub = '', stars = 0, marks = '', flag = '', size = 'w342', tag = 'a', menu = false, cls = '' } = {}) {
  const r = T[k] || { t: 'unknown', y: '', id: 0 };
  const img = r.p
    ? `<img class="duo fade top" src="${IMG(size, r.p)}" alt="" loading="lazy" decoding="async" crossorigin="anonymous">`
    : `<span class="noart">${esc(r.t)}</span>`;
  const label = `${r.t}${r.y ? `, ${r.y}` : ''}${r.type === 'tv' ? ', series' : ''}`;
  const attrs = tag === 'a' ? `href="${filmHref(k)}"` : 'type="button"';
  return `<div class="pcw ${cls}" data-key="${k}" style="--hr:${wob(r.id || 1, 2.4).toFixed(2)}deg">
    <${tag} class="pc" ${attrs} data-key="${k}" aria-label="${esc(label)}${stars ? `, rated ${stars} of 5` : ''}">
      <span class="pimg${r.p ? ' peel' : ''}">${img}${flag ? `<span class="flag">${esc(flag)}</span>` : ''}</span>
      <span class="pt" aria-hidden="true">${esc(r.t)}</span>
      ${stars || marks || sub ? `<span class="ps" aria-hidden="true">${starsSVG(stars)}${marks}${sub ? `<span class="meta" style="font-size:9.5px">${esc(sub)}</span>` : ''}</span>` : ''}
    </${tag}>
    <button class="pmore" type="button" tabindex="-1" aria-label="More for ${esc(r.t)}" ${menu ? `data-menu="${k}"` : `data-fold="${k}"`}>${ICON.dots}</button>
  </div>`;
}
/* the same peel structure for home / library art. src: a TMDB path (with size) or a full URL. Wrap the art in
   .pcw or .peel-host (or hover the .peel itself) to get the hover peel. */
export function peelImg(src, { size = 'w342', cls = '', alt = '' } = {}) {
  const url = /^https?:/.test(src || '') ? src : IMG(size, src);
  if (!url) return '';
  return `<span class="pimg peel ${cls}"><img class="duo fade top" src="${esc(url)}" alt="${esc(alt)}" loading="lazy" decoding="async" crossorigin="anonymous"></span>`;
}
export const marksSVG = (liked, rewatch) => (liked || rewatch) ? `<span class="marks">${liked ? `<span class="lk" aria-label="liked">${ICON.heart}</span>` : ''}${rewatch ? `<span class="rw" aria-label="rewatch">${ICON.re}</span>` : ''}</span>` : '';

/* lazily slide the colour still under the print, once per card */
function peelPrep(host) {
  if (!host || host.dataset.peel) return;
  host.dataset.peel = '1';
  const list = host.matches('.peel') ? [host] : $$('.peel', host);
  list.forEach((p) => {
    const top = $('img.top', p);
    if (!top || $('img.base', p)) return;
    const b = document.createElement('img');
    b.className = 'base';
    b.alt = '';
    b.setAttribute('aria-hidden', 'true');
    b.decoding = 'async';
    b.crossOrigin = 'anonymous';
    b.src = top.currentSrc || top.src;
    p.insertBefore(b, top);
    const ready = () => p.classList.add('peel-ready');
    b.addEventListener('load', () => setTimeout(ready, 60), { once: true }); // decode() can stall in throttled tabs
    if (b.decode) b.decode().then(ready, () => {});
  });
}
const peelTrigger = (e) => {
  const t = e.target;
  if (!(t instanceof Element)) return;
  const h = t.closest('.pcw, .peel-host, .peel');
  if (h) peelPrep(h);
};
document.addEventListener('pointerover', peelTrigger, { passive: true });
document.addEventListener('focusin', peelTrigger);
document.addEventListener('pointerdown', peelTrigger, { passive: true, capture: true });

/* carousel with buttons for mouse users; scrolling itself is native momentum */
export function carousel(inner, { label = 'carousel', cw = '', cls = '' } = {}) {
  return `<div class="car ${cls}">
    <div class="car-track" role="list" aria-label="${esc(label)}" ${cw ? `style="--cw:${cw}"` : ''}>${inner}</div>
  </div>`;
}
export function carButtons(label) {
  return `<div class="car-btns"><button class="ibtn" type="button" data-car="-1" aria-label="Scroll ${esc(label)} back">${ICON.back}</button><button class="ibtn" type="button" data-car="1" aria-label="Scroll ${esc(label)} forward"><span style="display:grid;transform:scaleX(-1)">${ICON.back}</span></button></div>`;
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-car]');
  if (!b) return;
  const sec = b.closest('section, .blk, .car-host') || document;
  const tr = $('.car-track', sec);
  if (tr) tr.scrollBy({ left: +b.dataset.car * tr.clientWidth * 0.8, behavior: animOK() ? 'smooth' : 'auto' });
});

/* ---------------- pop menu: grows from the press point, items step in, exits in 120ms ---------------- */
let menuOpener = null;
let menuAnim = null;
export function openMenu(items, { at, title = '' } = {}) {
  const m = $('#popmenu');
  const opener = m.contains(document.activeElement) ? menuOpener : document.activeElement;
  if (menuAnim) { menuAnim.cancel(); menuAnim = null; }
  delete m.dataset.closing;
  m.hidden = true;
  void m.offsetWidth; // restart the grow when re-opened mid-exit
  m.innerHTML = (title ? `<div class="pm-h" aria-hidden="true">${esc(title)}</div>` : '') + items.map((it, i) => `<button type="button" role="menuitem" data-i="${i}" style="--i:${Math.min(i, 8)}">${it.icon || ''}<span>${esc(it.label)}</span></button>`).join('');
  m.style.transformOrigin = '';
  m.hidden = false;
  menuOpener = opener;
  const W = innerWidth, H = innerHeight;
  const r = m.getBoundingClientRect();
  let x, y, ax, ay;
  if (at instanceof Element) {
    const a = at.getBoundingClientRect();
    x = a.left + a.width / 2 - r.width / 2; y = a.bottom + 8;
    if (y + r.height > H - 12) y = a.top - r.height - 8;
    ax = a.left + a.width / 2;
    ay = y >= a.bottom ? a.bottom : a.top;
  } else {
    const p = at || { x: W / 2, y: H / 2 };
    x = p.x - r.width / 2; y = p.y + 12;
    if (y + r.height > H - 12) y = p.y - r.height - 12;
    ax = p.x; ay = p.y;
  }
  x = clamp(x, 10, W - r.width - 10); y = clamp(y, 10, H - r.height - 10);
  m.style.left = `${x}px`; m.style.top = `${y}px`;
  m.style.transformOrigin = `${clamp(ax - x, 12, Math.max(12, r.width - 12)).toFixed(1)}px ${y >= ay ? 0 : r.height.toFixed(1)}px`;
  m.onclick = (e) => {
    const b = e.target.closest('[data-i]');
    if (!b || m.dataset.closing) return;
    closeMenu(false);
    items[+b.dataset.i].run();
  };
  const first = $('button', m);
  if (first) first.focus({ preventScroll: true });
  haptic(12);
}
export function closeMenu(refocus = true, { instant = false } = {}) {
  const m = $('#popmenu');
  if (!m || m.hidden) return false;
  const finish = () => { menuAnim = null; delete m.dataset.closing; m.hidden = true; };
  if (m.dataset.closing && !instant) return true;
  if (menuAnim) { menuAnim.cancel(); menuAnim = null; }
  if (!instant && animOK() && m.animate) {
    m.dataset.closing = '1';
    const a = m.animate([{ transform: 'none', opacity: 1 }, { transform: 'scale(.92)', opacity: 0 }], { duration: 120, easing: 'ease-in', fill: 'forwards' });
    menuAnim = a;
    const end = () => { if (menuAnim !== a) return; finish(); a.cancel(); };
    a.finished.then(end, () => {});
    setTimeout(end, 260); // hidden tabs never finish animations
  } else finish();
  if (refocus && menuOpener && menuOpener.focus && menuOpener.isConnected) menuOpener.focus({ preventScroll: true });
  return true;
}
document.addEventListener('pointerdown', (e) => { if (!e.target.closest('#popmenu')) closeMenu(false); }, true);
document.addEventListener('keydown', (e) => {
  const m = $('#popmenu');
  if (m.hidden || m.dataset.closing) return;
  const bs = $$('button', m);
  if (!bs.length) return;
  const i = bs.indexOf(document.activeElement);
  if (e.key === 'ArrowDown') { e.preventDefault(); bs[(i + 1) % bs.length].focus(); }
  if (e.key === 'ArrowUp') { e.preventDefault(); bs[(i - 1 + bs.length) % bs.length].focus(); }
  if (e.key === 'Tab') closeMenu(false);
});

/* long-press → callback (with a visible press ring, and a colour peek at 180ms); suppresses the click that follows.
   opts.contextmenu:false leaves right-click / ContextMenu-key handling to the caller. */
const peelOf = (el) => { const w = el.closest('.pcw'); return (w && $('.peel', w)) || $('.peel', el) || (el.matches('.peel') ? el : null); };
export function longPress(scope, selector, fn, { contextmenu = true } = {}) {
  let t = 0, tp = 0, start = null, fired = false;
  scope.addEventListener('pointerdown', (e) => {
    const el = e.target instanceof Element && e.target.closest(selector);
    if (!el || e.button !== 0) return;
    fired = false;
    const pim = peelOf(el);
    start = { x: e.clientX, y: e.clientY, el, pim };
    el.classList.add('pressing');
    clearTimeout(tp);
    tp = setTimeout(() => { if (start && start.pim) start.pim.classList.add('peeking'); }, 180);
    clearTimeout(t);
    t = setTimeout(() => { fired = true; el.classList.remove('pressing'); fn(el, { x: e.clientX, y: e.clientY }); }, 480);
  });
  const cancel = () => {
    clearTimeout(t); clearTimeout(tp);
    if (start) { start.el.classList.remove('pressing'); if (start.pim) start.pim.classList.remove('peeking'); }
    start = null;
  };
  scope.addEventListener('pointermove', (e) => { if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 9) cancel(); });
  scope.addEventListener('pointerup', cancel);
  scope.addEventListener('pointercancel', cancel);
  scope.addEventListener('click', (e) => { if (fired) { e.preventDefault(); e.stopPropagation(); fired = false; } }, true);
  if (contextmenu) {
    scope.addEventListener('contextmenu', (e) => {
      const el = e.target instanceof Element && e.target.closest(selector);
      if (!el) return;
      e.preventDefault();
      cancel();
      fn(el, { x: e.clientX, y: e.clientY });
    });
  }
}

/* ---------------- global poster quick menu: long-press, right-click, ContextMenu key, the corner fold ---------------- */
const ownMenu = (el) => el.closest('[data-own-menu]');
function quickMenu(pc, at) {
  const k = pc.dataset.key;
  if (!k || !k.includes(':')) return;
  const [type, id] = k.split(':');
  const r = T[k] || { t: '' };
  const want = onWatch(k);
  openMenu([
    { label: 'log it', icon: ICON.plus, run: () => { if (window.__intertitle && window.__intertitle.openOverlay) window.__intertitle.openOverlay(`/log/${type}/${id}`); else location.hash = `#/log/${type}/${id}`; } },
    { label: want ? '− want' : '+ want', icon: ICON.bookmark, run: () => { const on = toggleWatch(k); toast(on ? 'on the list.' : 'off the list.'); } },
    { label: 'copy link', icon: ICON.arrow, run: () => {
      const url = location.href.split('#')[0] + filmHref(k);
      const p = navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(url) : Promise.reject();
      p.then(() => toast('link copied.'), () => toast("couldn't reach the clipboard. it's in the address bar though."));
    } },
  ], { at, title: r.t });
}
longPress(document, '.pc[data-key]', (el, pt) => {
  if (ownMenu(el)) return;
  const m = $('#popmenu');
  if (m && !m.hidden && !m.dataset.closing) return; // a screen's own long-press menu got there first
  quickMenu(el, pt);
}, { contextmenu: false });
document.addEventListener('contextmenu', (e) => {
  const pc = e.target instanceof Element && e.target.closest('.pc[data-key]');
  if (!pc || e.defaultPrevented || ownMenu(pc)) return;
  const kb = (e.clientX === 0 && e.clientY === 0) || e.pointerType === '';
  if (e.shiftKey && !kb) return; // shift + right-click: the browser's own menu (open in new tab, copy link)
  e.preventDefault();
  quickMenu(pc, kb ? pc : { x: e.clientX, y: e.clientY });
});
document.addEventListener('click', (e) => {
  const f = e.target.closest('.pmore[data-fold]');
  if (!f || e.defaultPrevented || ownMenu(f)) return;
  e.preventDefault();
  const w = f.closest('.pcw');
  const pc = w && $('.pc[data-key]', w);
  if (pc) quickMenu(pc, f);
});

/* ---------------- sliding selection pills (tab bar, rail, segmented controls) ---------------- */
function place(pill, el, vertical = false) {
  if (!pill) return;
  if (!el) { if (pill.dataset.placed) pill.classList.add('off'); return; } // never placed: width 0 already hides it
  const w = vertical ? el.offsetHeight : el.offsetWidth;
  if (!w) return; // container not laid out (tab bar on desktop, rail on phone)
  const set = () => {
    if (vertical) { pill.style.setProperty('--y', `${el.offsetTop}px`); pill.style.setProperty('--h', `${el.offsetHeight}px`); }
    else { pill.style.setProperty('--x', `${el.offsetLeft}px`); pill.style.setProperty('--w', `${el.offsetWidth}px`); }
  };
  const wasOff = pill.classList.contains('off');
  if (!pill.dataset.placed || wasOff) {
    // first placement / coming back from nowhere: jump there unseen, then grow in place
    pill.style.transition = 'none';
    set();
    void pill.offsetWidth;
    pill.dataset.placed = '1';
    if (wasOff) { pill.style.transition = ''; pill.classList.remove('off'); }
    else setTimeout(() => { pill.style.transition = ''; }, 34); // a frame or two later (rAF stalls in hidden tabs)
    return;
  }
  set();
}
export function segPill(seg) {
  if (!seg) return;
  let p = $(':scope > .seg-pill', seg);
  if (p && !seg.classList.contains('has-pill')) return; // the screen ships and drives its own pill
  if (!p) {
    p = document.createElement('span');
    p.className = 'seg-pill';
    p.setAttribute('aria-hidden', 'true');
    seg.prepend(p);
    seg.classList.add('has-pill');
  }
  place(p, $('button[aria-pressed="true"]', seg));
}
export function syncPills() {
  const tb = $('#tabbar');
  const tp = tb && $('.tab-pill', tb);
  if (tp) place(tp, $('.tab[aria-current="page"]', tb));
  const rn = $('.rail-nav');
  const rp = rn && $('.rail-pill', rn);
  if (rp) place(rp, $('a[aria-current="page"]', rn), true);
  $$('.seg.has-pill').forEach(segPill);
}
let pillsInit = false;
export function initPills() {
  if (pillsInit) { syncPills(); return; }
  pillsInit = true;
  const tb = $('#tabbar');
  if (tb && !$('.tab-pill', tb)) {
    tb.insertAdjacentHTML('afterbegin', '<span class="tab-pill" aria-hidden="true"></span>');
    tb.classList.add('has-pill');
  }
  const rn = $('.rail-nav');
  if (rn && !$('.rail-pill', rn)) {
    rn.insertAdjacentHTML('beforeend', '<li class="rail-pill" aria-hidden="true" role="presentation"></li>');
    rn.classList.add('has-pill');
  }
  let rz = 0;
  addEventListener('resize', () => { cancelAnimationFrame(rz); rz = requestAnimationFrame(syncPills); });
  if (document.fonts) document.fonts.addEventListener('loadingdone', () => syncPills());
  document.addEventListener('click', (e) => {
    const b = e.target instanceof Element && e.target.closest('.seg button');
    if (!b) return;
    segPill(b.closest('.seg')); // the screen's own handler (on its root) has already flipped aria-pressed
  });
  syncPills();
}

/* ---------------- patch helpers: final state instantly when motion is off ---------------- */
export function collapseOut(el, { ms = 320 } = {}) {
  if (!el) return Promise.resolve();
  if (!animOK() || !el.animate) { el.remove(); return Promise.resolve(); }
  const cs = getComputedStyle(el);
  const h = el.getBoundingClientRect().height;
  el.style.height = `${h}px`;
  el.style.overflow = 'hidden';
  const a = el.animate([
    { height: `${h}px`, marginTop: cs.marginTop, marginBottom: cs.marginBottom },
    { height: '0px', marginTop: '0px', marginBottom: '0px' },
  ], { duration: ms, easing: SOFT, fill: 'forwards' });
  return new Promise((res) => {
    let done = false;
    const end = () => { if (done) return; done = true; el.remove(); res(); };
    a.finished.then(end, end);
    setTimeout(end, ms + 200); // hidden tabs never finish
  });
}
export function insertIn(el, before) {
  if (!el) return;
  if (before !== undefined && before !== null && before.parentNode) before.parentNode.insertBefore(el, before);
  if (!animOK() || !el.animate || !el.isConnected) return;
  const h = el.getBoundingClientRect().height;
  el.style.overflow = 'hidden';
  const a = el.animate([
    { height: '0px', transform: 'translateX(-40%) rotate(-3deg)' },
    { height: `${h}px`, transform: 'none' },
  ], { duration: 420, easing: SPRING });
  const done = () => { el.style.overflow = ''; el.style.height = ''; };
  a.finished.then(done, done);
}
export function boing(el) {
  if (!el || !animOK() || !el.animate) return;
  el.animate([{ transform: 'scale(.6)' }, { transform: 'scale(1.12)' }, { transform: 'scale(1)' }], { duration: 380, easing: SPRING });
}

/* FLIP: reorder keyed children; survivors glide, newcomers deal in, leavers are dropped */
export function flip(container, keys, make, { stagger = 22 } = {}) {
  const old = new Map($$(':scope > [data-key]', container).map((el) => [el.dataset.key, el]));
  const first = new Map();
  const doAnim = animOK();
  if (doAnim) old.forEach((el, k) => first.set(k, el.getBoundingClientRect()));
  const next = keys.map((k, i) => {
    let el = old.get(k);
    if (el) old.delete(k);
    else { const tmp = document.createElement('div'); tmp.innerHTML = make(k, i).trim(); el = tmp.firstElementChild; el._new = true; }
    return el;
  });
  container.replaceChildren(...next);
  if (!doAnim) { next.forEach((el) => { el._new = false; }); return; }
  let n = 0;
  next.forEach((el) => {
    const f = first.get(el.dataset.key);
    if (el._new) {
      el._new = false;
      const d = Math.min(n++, 20) * stagger;
      el.animate([{ transform: 'translateY(26px) scale(.86) rotate(-3deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 560, delay: d, easing: SPRING, fill: 'backwards' });
    } else if (f) {
      const l = el.getBoundingClientRect();
      const dx = f.left - l.left, dy = f.top - l.top;
      if (Math.abs(dx) > 1 || Math.abs(dy) > 1) el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 620, easing: 'cubic-bezier(.25, 1.2, .35, 1)' });
    }
  });
}
