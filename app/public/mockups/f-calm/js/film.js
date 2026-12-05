/* FILM PAGE: arrives already printed in its own two inks (the whole shell reprints with it), giant title over a
   duotone poster, then "you." (your verdict), synopsis + where to watch, cast, more like this. #/film/movie/3777 */
import { $, $$, esc, IMG, ICON, giant, badge, starsSVG, starText, fmtRuntime, pad4, prefs, PALETTES, paletteVars, toast, haptic, fitGiants, announce, parseD, MONTHS } from './core.js';
import * as core from './core.js';
import { T, full, autoPalette, keyOf, apiDown } from './tmdb.js';
import { entriesFor, onWatch, toggleWatch, updateEntry } from './data.js';
import { posterCard, carButtons } from './ui.js';
import { printShell, hasShell, shellPair, setLogTarget, getHue, boing, still } from './lib.js';

const override = new Map();     // key → palette index the person reprinted to this session
let loadingKey = null;
let curKey = null;
let curUids = new Set();
let lastCtx = {};

// rail swatches on a film page print just this film: remember it for the session and relabel the sticker
if (typeof core.onFilmOverride === 'function') {
  core.onFilmOverride((n) => {
    if (!curKey) return;
    override.set(curKey, n);
    const root = $('.page');
    if (root) setReprint(root, n);
  });
}

export const title = (p) => { const r = T[keyOf(p.type, p.id)]; return r ? r.t : 'film'; };

/* ---------------- priming: work out a film's pair before you land on it ---------------- */
const inflight = new Set();
const queue = [];
let active = 0;
function pump() {
  while (active < 2 && queue.length) {
    const k = queue.shift();
    active++;
    inflight.add(k);
    Promise.resolve().then(() => autoPalette(k)).catch(() => null).finally(() => { active--; inflight.delete(k); pump(); });
  }
}
export function prime(k) {
  if (!k || !T[k] || getHue(k) != null || inflight.has(k) || queue.includes(k)) return;
  queue.push(k);
  if (queue.length > 6) queue.shift();
  pump();
}

function wrapTitle(t) {
  const words = t.replace(/\s+/g, ' ').trim().split(' ');
  const len = t.length;
  const longest = Math.max(...words.map((w) => w.length));
  const lines = Math.max(1, Math.round(len / 10));
  const target = Math.max(longest, Math.ceil(len / lines));
  const out = [];
  let cur = '';
  for (const w of words) {
    if (cur && (cur + ' ' + w).length > target + 1) { out.push(cur); cur = w; } else cur = cur ? `${cur} ${w}` : w;
  }
  if (cur) out.push(cur);
  return out.slice(0, 5).join('|').replace(/[.!?]+$/, '') + '.';
}
function pairFor(k) {
  if (override.has(k)) return override.get(k);
  if (typeof prefs.filmPal === 'number') return prefs.filmPal;
  if (prefs.filmPal === 'mine' || prefs.autoColour === false) return null;
  return getHue(k);
}

/* ---------------- pieces ---------------- */
function heroBadge(last) {
  if (last && last.rating) return badge(`your no. ${pad4(last.no)} ✶ rated ${starText(last.rating)} ✶ `, { cls: 'alt fh-badge' });
  return `<span class="sticker stk fh-unseen" aria-hidden="true">${last ? 'unrated.' : 'unseen.'}</span>`;
}
function reprintBtn(cur) {
  const next = (cur + 1) % PALETTES.length;
  return `<button class="sticker stk reprint" type="button" data-cycle aria-label="reprint. now ${esc(PALETTES[cur].name)}, next ${esc(PALETTES[next].name)}">reprint ↻ <b>${esc(PALETTES[cur].name)}</b></button>`;
}
function youInner(k, r, mine) {
  const last = mine[0];
  if (!last) {
    return `<div class="you-l">
      ${giant('you.', { tag: 'h2', fit: 0.96, max: 170, maxD: 150, id: 'you-h' })}
    </div>
    <div class="you-r you-none">
      ${giant('not yet.', { tag: 'p', fit: 0.7, max: 120, maxD: 140 })}
      <p class="cap">seen it? say so.</p>
      <a class="btn popb" href="#/log/${r.type}/${r.id}" data-open-log="${k}">log it <span class="plus" aria-hidden="true">${ICON.plus}</span></a>
    </div>`;
  }
  const d = parseD(last.date);
  const yr = d.getFullYear() !== new Date().getFullYear() ? ` ${d.getFullYear()}` : '';
  return `<div class="you-l">
      ${giant('you.', { tag: 'h2', fit: 0.96, max: 170, maxD: 150, id: 'you-h' })}
      <p class="kick you-d">watched ${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}${yr}${last.liked ? ' · loved' : ''}</p>
      ${last.rating ? `<p class="you-s">${starsSVG(last.rating, 's-40')}</p>` : '<p class="cap">no stars given. mysterious.</p>'}
      <p class="you-row">
        <a class="sticker stk" href="#/log/edit/${last.uid}">edit</a>
        ${mine.length > 1 ? `<a class="sticker stk" href="#/diary?uid=${last.uid}">×${mine.length} rewatches</a>` : ''}
        <button class="btn popb sm" type="button" data-open-log="${k}">log again <span class="plus" aria-hidden="true">${ICON.plus}</span></button>
      </p>
    </div>
    ${last.review ? `<div class="you-r">
      <blockquote class="you-rev" id="you-rev">“${esc(last.review)}”</blockquote>
      <button class="more" type="button" data-more="you-rev" aria-expanded="false" aria-controls="you-rev" hidden>more ↓</button>
    </div>` : ''}`;
}
function splitSyn(r) {
  const ov = (r.ov || '').trim();
  let quote = '', body = ov;
  if (r.tag && r.tag.trim()) quote = r.tag.trim();
  else if (ov) {
    const m = ov.match(/^(.+?[.!?])(\s+|$)/);
    if (m && m[1].length <= 140) { quote = m[1]; body = ov.slice(m[0].length).trim(); }
  }
  if (quote) quote = `${quote.toLowerCase().replace(/[\s.!?…]+$/, '')}.`;
  return { quote, body };
}
function provHTML(pv) {
  if (!pv || !((pv.flat && pv.flat.length) || (pv.rent && pv.rent.length) || (pv.buy && pv.buy.length))) {
    return '<h2 class="disp h3">where to watch.</h2><p class="body pv-none">nothing streaming. yet.</p>';
  }
  const group = (lbl, list) => {
    if (!list || !list.length) return '';
    const shown = list.slice(0, 6);
    const more = list.length - shown.length;
    return `<div class="pv-g"><p class="kick">${lbl}</p><ul class="pvc-row" role="list">${shown.map((x) => `<li class="pvc">${esc(String(x.n).toLowerCase())}.</li>`).join('')}${more > 0 ? `<li class="pvc">+${more}</li>` : ''}</ul></div>`;
  };
  return `<h2 class="disp h3">where to watch.</h2>
    <p class="kick pv-where">${pv.region === 'IN' ? 'in india' : "not streaming in india. here's the us."}</p>
    ${group('stream', pv.flat)}${group('rent', pv.rent)}${group('buy', pv.buy)}
    ${pv.link ? `<a class="btn ghost sm" href="${esc(pv.link)}" target="_blank" rel="noopener">all options <span class="arr" aria-hidden="true">↗</span></a>` : ''}`;
}

/* ---------------- render ---------------- */
export function render(p, ctx = {}) {
  lastCtx = ctx || {};
  const k = keyOf(p.type, p.id);
  const r = T[k];
  const pair = pairFor(k);
  // reprint the shell synchronously so the page transition's new snapshot is already in the film's inks
  if (pair != null && hasShell()) printShell(pair, { animate: false });
  const palAttr = pair != null && !hasShell() ? ` data-pal="${pair}" style="${paletteVars(pair)}"` : '';
  if (!r) {
    return `<div class="film"${palAttr} data-key="${k}"><section class="blk dark film-hero film-loading">
      <header class="topbar"><button class="ibtn" type="button" data-back aria-label="Back">${ICON.back}</button></header>
      ${giant('rolling|the reel…', { fit: 0.96, max: 160 })}
      <p class="cap">${apiDown() ? "the film archive isn't answering. this one isn't in our offline shelf either. try again in a sec?" : 'fetching the print…'}</p>
    </section></div>`;
  }
  const mine = entriesFor(k);
  const last = mine[0];
  const isTv = r.type === 'tv';
  const metaBits = [r.y, isTv ? (r.seasons ? `${r.seasons} season${r.seasons > 1 ? 's' : ''}` : 'series') : fmtRuntime(r.rt), r.dir && r.dir.length ? (isTv ? `created by ${r.dir[0]}` : r.dir.join(' & ')) : ''].filter(Boolean);
  const morph = ctx.morphKey === k ? ' style="view-transition-name:poster"' : '';
  const big = IMG('w780', r.p || r.b);
  const src = ctx.morphSrc || big;
  const cur = pair != null ? pair : prefs.palette;
  const { quote, body } = splitSyn(r);

  return `<div class="film"${palAttr} data-key="${k}">
  <section class="blk dark film-hero" aria-labelledby="ft">
    <header class="topbar">
      <button class="ibtn" type="button" data-back aria-label="Back">${ICON.back}</button>
      <span class="tb-r"><button class="ibtn" type="button" data-open-search aria-label="Search">${ICON.search}</button></span>
    </header>
    <div class="fh-art">
      <span class="fh-shadow" aria-hidden="true"></span>
      <span class="shape fh-shape"><img class="duo ${ctx.morphSrc ? 'ok no-fade' : 'fade'} film-hero-img" src="${esc(src)}" data-big="${esc(big)}" alt="Screen-printed poster for ${esc(r.t)}" crossorigin="anonymous" decoding="async"${morph}></span>
    </div>
    <span class="fh-badge-slot">${heroBadge(last)}</span>
    <div class="fh-type">
      ${giant(wrapTitle(r.t), { fit: 0.98, max: 190, maxD: 250, id: 'ft' })}
      <p class="meta fh-meta rise" style="--i:1">${esc(metaBits.join(' · '))}</p>
      <p class="kick fh-kick rise" style="--i:2">${isTv ? 'a series' : 'a film'}${r.gn && r.gn.length ? ` · ${esc(r.gn.slice(0, 2).join(' / '))}` : ''}</p>
    </div>
    <div class="fh-act rise" style="--i:2">
      <button class="ibtn heart" type="button" data-like aria-pressed="${!!(last && last.liked)}" aria-label="Love">${ICON.heart}</button>
      <button class="ibtn" type="button" data-watch aria-pressed="${onWatch(k)}" aria-label="Watchlist">${ICON.bookmark}</button>
      ${r.trailer ? `<a class="ibtn" href="https://www.youtube.com/watch?v=${esc(r.trailer)}" target="_blank" rel="noopener" aria-label="Watch the trailer on YouTube (new tab)">${ICON.play}</a>` : ''}
    </div>
    ${reprintBtn(cur)}
  </section>

  <section class="blk dark you ${last ? 'logged' : 'unlogged'}" id="you" aria-labelledby="you-h">${youInner(k, r, mine)}</section>

  <section class="blk light film-about" aria-label="About ${esc(r.t)}">
    <div class="fa-grid">
      <div class="fa-syn">
        ${quote ? `<p class="disp fa-quote">${esc(quote)}</p>` : ''}
        ${body ? `<p class="body fa-body" id="fa-body">${esc(body)}</p><button class="more" type="button" data-more="fa-body" aria-expanded="false" aria-controls="fa-body" hidden>more ↓</button>` : ''}
        ${!quote && !body ? `<p class="body">${r.full ? 'no synopsis on file. go in blind, it builds character.' : 'loading the synopsis…'}</p>` : ''}
      </div>
      <div class="fa-side">${provHTML(r.prov)}</div>
    </div>
  </section>

  ${r.cast && r.cast.length ? `<section class="blk dark film-cast car-host" aria-labelledby="fc-h">
    <div class="sec-head"><h2 class="disp" id="fc-h">cast.</h2>${carButtons('cast')}</div>
    <div class="car"><div class="car-track cast-row" role="list">${r.cast.map((c) => `<div class="cast" role="listitem"><span class="shape circ cast-img">${c.p ? `<img class="duo fade" src="${IMG('w185', c.p)}" alt="" loading="lazy" decoding="async" crossorigin="anonymous">` : `<span class="cast-i">${esc(c.n[0])}</span>`}</span><b class="cast-n">${esc(c.n)}</b><span class="meta cast-c">${esc(c.c || '')}</span></div>`).join('')}</div></div>
  </section>` : ''}

  ${r.rec && r.rec.length ? `<section class="blk light film-more car-host" aria-labelledby="fm-h">
    <div class="sec-head"><h2 class="disp" id="fm-h">more like this.</h2>${carButtons('more like this')}</div>
    <div class="car"><div class="car-track" role="list">${r.rec.map((rk) => `<div role="listitem">${posterCard(rk, { sub: T[rk] && T[rk].y })}</div>`).join('')}</div></div>
  </section>` : ''}
  ${!r.full ? `<section class="blk dark"><p class="cap">${apiDown() ? "the archive's napping, so this page is a little thin. the poster's still lovely though." : 'loading the rest of the print…'}</p></section>` : ''}
  </div>`;
}

/* ---------------- clamps with a "more ↓" ---------------- */
function syncClamps(root) {
  $$('[data-more]', root).forEach((b) => {
    const t = document.getElementById(b.dataset.more);
    if (!t || b.getAttribute('aria-expanded') === 'true') return;
    b.hidden = !(t.scrollHeight > t.clientHeight + 2);
  });
}
function toggleClamp(b) {
  const t = document.getElementById(b.dataset.more);
  if (!t) return;
  const open = b.getAttribute('aria-expanded') !== 'true';
  const from = t.getBoundingClientRect().height;
  t.classList.toggle('open', open);
  b.setAttribute('aria-expanded', String(open));
  b.textContent = open ? 'less ↑' : 'more ↓';
  if (still()) return;
  const to = t.getBoundingClientRect().height;
  t.animate([{ maxHeight: `${from}px` }, { maxHeight: `${to}px` }], { duration: 280, easing: 'cubic-bezier(.2,.7,.2,1)' });
}

function heroCentre(root) {
  const h = $('.film-hero-img', root) || $('.film-hero', root);
  if (!h) return null;
  const b = h.getBoundingClientRect();
  return { x: Math.round(b.left + b.width / 2), y: Math.round(b.top + b.height / 2) };
}
function setReprint(root, n) {
  const b = $('[data-cycle]', root);
  if (b) b.outerHTML = reprintBtn(n);
}

/* ---------------- mount ---------------- */
export function mount(root, p) {
  const k = keyOf(p.type, p.id);
  const r = T[k];
  curKey = k;
  curUids = new Set(entriesFor(k).map((e) => e.uid));
  setLogTarget(r ? k : null, r ? r.t : '');
  // pull the full record if the snapshot only had a sketch
  if (!r || !r.full) {
    if (loadingKey !== k) {
      loadingKey = k;
      full(p.type, p.id).then((R) => {
        loadingKey = null;
        if (R && location.hash === `#/film/${p.type}/${p.id}` && window.__intertitle) window.__intertitle.rerender();
      });
    }
  }
  // the hero arrived as the small poster it morphed from: swap to the big one once it has decoded
  const hero = $('.film-hero-img', root);
  if (hero && hero.dataset.big && hero.getAttribute('src') !== hero.dataset.big) {
    const i = new Image();
    i.crossOrigin = 'anonymous';
    i.src = hero.dataset.big;
    i.decode().then(() => { if (hero.isConnected) hero.src = i.src; }, () => {});
  }
  // unknown pair: read the poster, then wipe the shell into its inks from the hero
  if (r && pairFor(k) == null && prefs.autoColour !== false && prefs.filmPal !== 'mine') {
    autoPalette(k).then((n) => {
      if (n == null || curKey !== k || override.has(k) || !root.isConnected) return;
      if (location.hash !== `#/film/${p.type}/${p.id}`) return;
      printShell(n, { animate: true, origin: heroCentre(root) });
      setReprint(root, n);
    }, () => {});
  }
  syncClamps(root);
  requestAnimationFrame(() => syncClamps(root));

  root.addEventListener('click', (e) => {
    if (e.target.closest('[data-back]')) { if (window.__intertitle && window.__intertitle.canBack()) history.back(); else location.hash = '#/today'; return; }
    const more = e.target.closest('[data-more]');
    if (more) { toggleClamp(more); return; }
    const cyc = e.target.closest('[data-cycle]');
    if (cyc) {
      const cur = shellPair();
      const n = (cur + 1) % PALETTES.length;
      override.set(k, n);
      const b = cyc.getBoundingClientRect();
      printShell(n, { animate: true, origin: { x: Math.round(b.left + b.width / 2), y: Math.round(b.top + b.height / 2) } });
      setReprint(root, n);
      const nb = $('[data-cycle]', root);
      boing(nb);
      nb.focus({ preventScroll: true });
      haptic(8);
      announce(`reprinted in ${PALETTES[n].name}`);
      return;
    }
    const like = e.target.closest('[data-like]');
    if (like) {
      const last = entriesFor(k)[0];
      if (!last) { toast('log it first, then you can love it.'); boing(like); return; }
      const on = like.getAttribute('aria-pressed') !== 'true';
      like.setAttribute('aria-pressed', String(on));
      boing(like);
      haptic(on ? [8, 30, 8] : 6);
      setTimeout(() => updateEntry(last.uid, { liked: on }), 380);
      return;
    }
    const w = e.target.closest('[data-watch]');
    if (w) {
      const on = toggleWatch(k);
      toast(on ? 'on the watchlist. it\'ll wait for you.' : 'off the watchlist. no hard feelings.');
    }
  });
}

/* in-place updates: only "you." and the hero toggles change; returns true so the page isn't rebuilt */
export function patch(root, change) {
  if (!change || !curKey || !root) return false;
  if (change.type === 'route') return true;
  if (!['watch', 'like', 'add', 'update', 'remove', 'restore'].includes(change.type)) return false;
  let key = change.key || (change.entry && change.entry.key);
  if (!key && change.uid) {
    const e = entriesFor(curKey).find((x) => x.uid === change.uid);
    key = e || curUids.has(change.uid) ? curKey : null;
  }
  if (key !== curKey) return false;
  const r = T[curKey];
  const you = $('#you', root);
  if (!r || !you) return false;
  const mine = entriesFor(curKey);
  const last = mine[0];
  curUids = new Set(mine.map((e) => e.uid));
  you.className = `blk dark you ${last ? 'logged' : 'unlogged'}`;
  you.innerHTML = youInner(curKey, r, mine);
  fitGiants(you);
  syncClamps(you);
  const slot = $('.fh-badge-slot', root);
  if (slot) slot.innerHTML = heroBadge(last);
  const like = $('[data-like]', root), watch = $('[data-watch]', root);
  if (like) like.setAttribute('aria-pressed', String(!!(last && last.liked)));
  if (watch) watch.setAttribute('aria-pressed', String(onWatch(curKey)));
  const t = r.t.toLowerCase();
  if (change.type === 'watch') { boing(watch); announce(onWatch(curKey) ? 'added to watchlist' : 'removed from watchlist'); }
  else if (change.type === 'like' || (change.type === 'update' && change.patch && 'liked' in change.patch)) { boing(like); announce(last && last.liked ? `loved ${t}` : `unloved ${t}`); }
  else if (change.type === 'add' || change.type === 'restore') { boing($('.you-row .btn', you) || you); announce(`logged ${t}`); }
  else if (change.type === 'remove') announce(`removed a log of ${t}`);
  else announce(`updated ${t}`);
  return true;
}

export function unmount() {
  curKey = null;
  curUids = new Set();
  printShell(null, { animate: false });
  setLogTarget(null);
}
export function resize(root) { fitGiants(root); syncClamps(root); }
