/* DIARY: a printed calendar. Giant month names, giant day numerals biting the poster, 5★ nights as full-bleed
   feature rows (max two a month), perforations between months. Swipe right to love, left to edit / bin (⋯ too). */
import { $, $$, esc, IMG, ICON, giant, badge, starsSVG, parseD, DAYS, MONTHS, plural, animOK, SPRING, haptic, toast, announce, fitGiants } from './core.js';
import { T } from './tmdb.js';
import { entries, updateEntry, removeEntry, restoreEntry, stats } from './data.js';
import { filmHref, marksSVG, openMenu } from './ui.js';
import { heroArt, giantWith, twoLines, collapseOut, insertIn, boing, still, lazyFit, fitBatch } from './lib.js';

/* big diaries: the first few months render with the page, the rest are printed in small batches right after */
const FIRST = 6, BATCH = 4;
let pending = [];
let pendingFeats = new Set();
let pumpT = 0;

export const title = () => 'diary';
const pad2 = (n) => String(n).padStart(2, '0');
const monthId = (d) => `${d.getFullYear()}-${d.getMonth()}`;

/* feature rows: the two earliest-watched 5★ entries of each month (needs some art to print) */
function featureSet(es) {
  const by = new Map();
  for (const e of es) {
    if (e.rating !== 5) continue;
    const r = T[e.key];
    if (!r || !(r.b || r.p)) continue;
    const id = monthId(parseD(e.date));
    if (!by.has(id)) by.set(id, []);
    by.get(id).push(e);
  }
  const out = new Set();
  by.forEach((list) => list.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.no - b.no)).slice(0, 2).forEach((e) => out.add(e.uid)));
  return out;
}
function under(e) {
  return `<div class="sr-under" aria-hidden="true">
      <span class="sr-like">${ICON.heart}<b>${e.liked ? 'unlove' : 'love'}</b></span>
      <span class="sr-acts"><button type="button" data-act="edit" tabindex="-1">${ICON.pencil}<b>edit</b></button><button type="button" data-act="del" tabindex="-1">${ICON.trash}<b>delete</b></button></span>
    </div>`;
}
const srWhen = (r, d) => `<span class="sr-only">, ${esc(r.y || '')}, logged ${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}</span>`;
const metaHTML = (e, r) => `<span class="dmeta"><span class="meta">${esc(r.y || '')}${r.type === 'tv' ? ' · series' : ''}</span>${starsSVG(e.rating)}${marksSVG(e.liked, e.rewatch)}</span>`;

function row(e) {
  const r = T[e.key] || { t: 'unknown' };
  const d = parseD(e.date);
  return `<li class="swipe-row drow-n${e.rewatch ? ' rw' : ''}" data-uid="${e.uid}" data-key="${e.key}">
    ${under(e)}
    <div class="sr-top">
      <span class="dday" aria-hidden="true"><span class="disp dnum knock">${pad2(d.getDate())}</span><span class="kick dwd">${DAYS[d.getDay()]}</span></span>
      <span class="dpw" aria-hidden="true"><span class="shape dposter">${r.p ? `<img class="duo fade" src="${IMG('w185', r.p)}" alt="" loading="lazy" decoding="async" crossorigin="anonymous">` : ''}</span>${e.rewatch ? '<span class="sticker stk stamp">again.</span>' : ''}</span>
      <div class="dmain">
        <a class="disp dtitle pc-link" href="${filmHref(e.key)}" data-key="${e.key}">${esc(r.t)}${srWhen(r, d)}</a>
        ${metaHTML(e, r)}
        ${e.review ? `<p class="drev">${esc(e.review)}</p>` : ''}
      </div>
      <button class="ibtn bare dmore" type="button" data-rowmenu aria-label="Actions for ${esc(r.t)}">${ICON.dots}</button>
    </div>
  </li>`;
}
function featRow(e) {
  const r = T[e.key] || { t: 'unknown' };
  const d = parseD(e.date);
  const art = r.b ? IMG('w780', r.b) : IMG('w780', r.p);
  return `<li class="swipe-row feat" data-uid="${e.uid}" data-key="${e.key}">
    ${under(e)}
    <div class="sr-top feat-top">
      <div class="feat-art">
        <span class="shape feat-img${r.b ? '' : ' is-poster'}" aria-hidden="true"><img class="duo fade" src="${art}" alt="" loading="lazy" decoding="async" crossorigin="anonymous"></span>
        <span class="disp dnum knock" aria-hidden="true">${pad2(d.getDate())}</span>
        ${badge('★★★★★ ✶ ★★★★★ ✶ ', { cls: 'alt feat-badge', len: 250 })}
        <a class="dtitle feat-t" href="${filmHref(e.key)}" data-key="${e.key}">${lazyFit(giant(twoLines(r.t), { tag: 'span', fit: 0.92, max: 34, maxD: 48, cls: 'over knock' }))}${srWhen(r, d)}<span class="sr-only">, five stars</span></a>
      </div>
      <div class="feat-foot">
        ${metaHTML(e, r)}
        ${e.review ? `<p class="feat-rev">“${esc(e.review)}”</p>` : ''}
      </div>
      <button class="ibtn bare dmore" type="button" data-rowmenu aria-label="Actions for ${esc(r.t)}">${ICON.dots}</button>
    </div>
  </li>`;
}
/* most-loved: highest rating, then liked, then most recent */
const mostLoved = (list) => list.slice().sort((a, b) => b.rating - a.rating || (b.liked - a.liked) || (a.date < b.date ? 1 : -1))[0];

function groupsOf(es) {
  const groups = [];
  for (const e of es) {
    const d = parseD(e.date);
    const id = monthId(d);
    let g = groups[groups.length - 1];
    if (!g || g.id !== id) { g = { id, y: d.getFullYear(), m: d.getMonth(), list: [] }; groups.push(g); }
    g.list.push(e);
  }
  return groups;
}
function quipFor(es) {
  const st = stats();
  return st.fives ? `${plural(es.length, 'entry', 'entries')}. ${plural(st.rewatches, 'rewatch', 'rewatches')}. ${st.fives} suspicious five-stars.` : `${plural(es.length, 'entry', 'entries')}. no five-stars yet. tough crowd.`;
}
const countHTML = (n) => `<b class="disp">${n}</b>`;

function monthHTML(g, i, feats) {
  const lov = mostLoved(g.list);
  const lr = lov && T[lov.key];
  const side = lr && lr.p ? heroArt([IMG('w342', lr.p)], { shape: 'rect', bleed: 'bottom', tilt: -3, w: '160px', wD: '160px' }).replace('<img ', '<img loading="lazy" ') : '';
  return `<section class="blk ${i % 2 ? 'light' : 'dark'} month dmonth" id="m-${g.id}" data-month="${g.id}" aria-labelledby="mh-${g.id}">
    ${i ? '<div class="perf" aria-hidden="true"></div>' : ''}
    <div class="m-side">
      <div class="m-head">
        ${lazyFit(giant(`${MONTHS[g.m]}.`, { tag: 'h2', fit: 0.99, max: 190, id: `mh-${g.id}` }))}
        <span class="sticker stk m-count" role="img" aria-label="${plural(g.list.length, 'log')}">${countHTML(g.list.length)}</span>
      </div>
      ${g.y !== new Date().getFullYear() ? `<p class="kick m-yr">${g.y}</p>` : ''}
      ${side ? `<div class="m-art">${side}</div>` : ''}
    </div>
    <ol class="drows" role="list">${g.list.map((e) => (feats.has(e.uid) ? featRow(e) : row(e))).join('')}</ol>
  </section>`;
}

export function render() {
  const es = entries();
  const feats = featureSet(es);
  const groups = groupsOf(es);
  clearTimeout(pumpT);
  pending = groups.slice(FIRST).map((g, j) => [g, FIRST + j]);
  pendingFeats = feats;
  const lead = es.find((e) => T[e.key] && T[e.key].b) || es.find((e) => T[e.key] && T[e.key].p);
  const lr = lead && T[lead.key];
  const art = lr ? heroArt([lr.b ? IMG('w780', lr.b) : IMG('w780', lr.p)], { shape: 'arch', bleed: 'right', tilt: -3, w: '58%', wD: '46%' }) : '';
  return `
  <section class="blk light diary-head${art ? ' has-art' : ''}">
    <header class="topbar"><span class="wordmark">Intertitle</span><span class="tb-r">
      <button class="ibtn" type="button" data-open-search aria-label="Search">${ICON.search}</button>
      <a class="ibtn" href="#/settings" aria-label="Make it yours">${ICON.palette}</a></span></header>
    ${giantWith(giant('diary.', { fit: 0.97, max: 300, cls: `over knock${art ? ' has-art' : ''}` }), art)}
    <p class="cap rise d-quip" style="--i:1">${esc(es.length ? quipFor(es) : 'nothing logged. the night is young.')}${es.length ? '<br>swipe a row right to love it, left to edit or bin it.' : ''}</p>
    ${groups.length ? `<nav class="chips rise" style="--i:2" aria-label="Jump to month">${groups.map((g) => `<a class="chip" href="#m-${g.id}" data-jump="m-${g.id}">${MONTHS[g.m].slice(0, 3)}${g.y !== new Date().getFullYear() ? ` ’${String(g.y).slice(2)}` : ''} <b>${g.list.length}</b></a>`).join('')}</nav>` : ''}
  </section>
  ${groups.slice(0, FIRST).map((g, i) => monthHTML(g, i, feats)).join('')}
  ${es.length ? '' : `<section class="blk dark d-empty"><p class="disp h3">empty.</p><p class="cap">your diary starts the first time you log something.</p><p class="d-empty-act"><a class="btn popb" href="#/log" data-open-log>log last night <span class="plus" aria-hidden="true">${ICON.plus}</span></a></p></section>`}`;
}

/* ---------------- swipe rows ---------------- */
let openRow = null;
let rootEl = null;
function closeOpen(except) {
  if (openRow && openRow !== except) { snap(openRow, 0); openRow.parentElement.classList.remove('open'); openRow = null; }
}
function snap(top, x) {
  const from = top.style.transform || 'translateX(0px)';
  top.style.transform = x ? `translateX(${x}px)` : '';
  if (animOK()) top.animate([{ transform: from }, { transform: `translateX(${x}px)` }], { duration: 520, easing: SPRING });
}
function like(li) {
  const e = entries().find((x) => x.uid === li.dataset.uid);
  if (!e) return;
  haptic([8, 30, 8]);
  const liked = !e.liked;
  updateEntry(e.uid, { liked });
  const t = ((T[e.key] || {}).t || '').toLowerCase();
  announce(liked ? `loved ${t}` : `unloved ${t}`);
}
function edit(li) { location.hash = `#/log/edit/${li.dataset.uid}`; }
function del(li) {
  const uid = li.dataset.uid;
  const e = entries().find((x) => x.uid === uid);
  if (!e) return;
  const r = T[e.key] || { t: 'entry' };
  const go = () => { removeEntry(uid); toast(`binned ${r.t.toLowerCase()}. it never happened.`, { undo: () => restoreEntry(uid) }); };
  if (animOK()) { $('.sr-top', li).animate([{ transform: getComputedStyle($('.sr-top', li)).transform }, { transform: 'translateX(-60%) rotate(-3deg)', opacity: 0 }], { duration: 260, easing: 'ease-in', fill: 'forwards' }); setTimeout(go, 240); } else go();
}

/* ---------------- deep link: #/diary?uid=… ---------------- */
function deepLink(root, uid) {
  if (!$(`.swipe-row[data-uid="${CSS.escape(uid)}"]`, root)) ensureAll(root);
  const li = $(`.swipe-row[data-uid="${CSS.escape(uid)}"]`, root);
  if (!li) return false;
  const main = $('#main');
  const target = () => main.scrollTop + li.getBoundingClientRect().top - innerHeight * 0.3;
  const smooth = !still();
  main.scrollTo({ top: target(), behavior: smooth ? 'smooth' : 'auto' });
  // months off-screen are estimated sizes until they render: settle once the scroll lands
  setTimeout(() => { const t = target(); if (Math.abs(t - main.scrollTop) > 40) main.scrollTo({ top: t, behavior: 'auto' }); }, smooth ? 650 : 30);
  const top = $('.sr-top', li);
  if (!still()) {
    const pop = getComputedStyle(li).getPropertyValue('--pop').trim() || '#F0642F';
    const bg = getComputedStyle(top).backgroundColor;
    top.animate([{ backgroundColor: pop }, { backgroundColor: bg }], { duration: 900, easing: 'ease-out', delay: smooth ? 350 : 0, fill: 'backwards' });
  }
  const a = $('a.dtitle', li);
  if (a) a.focus({ preventScroll: true });
  history.replaceState(history.state, '', '#/diary');
  return true;
}

/* ---------------- in-place patches ---------------- */
function refreshCounts(root) {
  const es = entries();
  const q = $('.d-quip', root);
  if (q && es.length) q.innerHTML = `${esc(quipFor(es))}<br>swipe a row right to love it, left to edit or bin it.`;
  $$('.dmonth', root).forEach((sec) => {
    const n = $$('.drows > .swipe-row:not(.leaving)', sec).length;
    const c = $('.m-count', sec);
    if (c) { c.innerHTML = countHTML(n); c.setAttribute('aria-label', plural(n, 'log')); }
    const chip = $(`[data-jump="m-${sec.dataset.month}"] b`, root);
    if (chip) chip.textContent = n;
  });
}
export function patch(root, change) {
  if (!change || !root) return false;
  if (change.type === 'route') {
    const uid = change.params && change.params.uid;
    if (uid) deepLink(root, uid);
    return true;
  }
  const uid = change.uid || (change.entry && change.entry.uid);
  if (!uid) return false;
  const es = entries();
  const e = es.find((x) => x.uid === uid);
  const li = $(`.swipe-row[data-uid="${CSS.escape(uid)}"]`, root);
  const feats = featureSet(es);
  const domFeats = new Set($$('.swipe-row.feat', root).map((x) => x.dataset.uid));

  if (change.type === 'remove') {
    if (!li) return true;
    domFeats.delete(uid);
    if (feats.size !== domFeats.size || [...feats].some((u) => !domFeats.has(u))) return false;
    const sec = li.closest('.dmonth');
    li.classList.add('leaving');
    refreshCounts(root);
    collapseOut(li).then(() => { if (sec && !$('.drows > .swipe-row', sec)) collapseOut(sec); });
    return true;
  }
  if (!e) return false;
  if (change.type === 'update' || change.type === 'like') {
    if (!li) return false;
    if (li.classList.contains('feat') !== feats.has(uid)) return false;
    if (li.closest('.dmonth').dataset.month !== monthId(parseD(e.date))) return false;
    const r = T[e.key] || { t: '' };
    const old = $('.dmeta', li);
    if (old) old.outerHTML = metaHTML(e, r);
    const lab = $('.sr-like b', li);
    if (lab) lab.textContent = e.liked ? 'unlove' : 'love';
    boing($('.dmeta .lk', li) || $('.dmeta', li));
    return true;
  }
  if (change.type === 'add' || change.type === 'restore') {
    if (li) return true;
    if (feats.has(uid)) domFeats.add(uid);
    if (feats.size !== domFeats.size || [...feats].some((u) => !domFeats.has(u))) return false;
    const mid = monthId(parseD(e.date));
    const sec = $(`.dmonth[data-month="${mid}"]`, root);
    if (!sec) return false;
    const tmp = document.createElement('ol');
    tmp.innerHTML = (feats.has(uid) ? featRow(e) : row(e)).trim();
    const el = tmp.firstElementChild;
    const order = es.filter((x) => monthId(parseD(x.date)) === mid).map((x) => x.uid);
    const after = order.slice(order.indexOf(uid) + 1).map((u) => $(`.swipe-row[data-uid="${CSS.escape(u)}"]`, sec)).find(Boolean);
    const list = $('.drows', sec);
    if (after) list.insertBefore(el, after); else list.append(el);
    fitBatch(el);
    insertIn(el);
    refreshCounts(root);
    return true;
  }
  return false;
}

export function mount(root, params = {}) {
  openRow = null;
  rootEl = root;
  fitBatch(root);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (rootEl === root) fitBatch(root); });
  pump(root);
  let drag = null;
  root.addEventListener('pointerdown', (e) => {
    const top = e.target.closest('.sr-top');
    if (!top || e.button !== 0 || e.target.closest('button')) return;
    drag = { top, li: top.parentElement, id: e.pointerId, sx: e.clientX, sy: e.clientY, base: top.parentElement.classList.contains('open') ? -150 : 0, lock: null, dx: 0 };
  });
  root.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
    if (!drag.lock) {
      if (Math.hypot(dx, dy) < 8) return;
      drag.lock = Math.abs(dx) > Math.abs(dy) * 1.2 ? 'x' : 'y';
      if (drag.lock === 'x') { closeOpen(drag.top); try { drag.top.setPointerCapture(e.pointerId); } catch (_) { /* */ } drag.li.classList.add('swiping'); }
    }
    if (drag.lock !== 'x') return;
    let x = drag.base + dx;
    if (x > 120) x = 120 + (x - 120) * 0.3;
    if (x < -190) x = -190 + (x + 190) * 0.3;
    drag.dx = x;
    drag.top.style.transform = `translateX(${x}px)`;
    drag.li.style.setProperty('--sw', x.toFixed(1));
    drag.li.classList.toggle('arm-like', x > 90);
    drag.li.classList.toggle('arm-acts', x < -60);
  });
  const end = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null;
    if (d.lock !== 'x') return;
    d.li.classList.remove('swiping', 'arm-like', 'arm-acts');
    root._suppress = true; setTimeout(() => { root._suppress = false; }, 0);
    if (d.dx > 90) { snap(d.top, 0); like(d.li); return; }
    if (d.dx < -60) { snap(d.top, -150); d.li.classList.add('open'); openRow = d.top; $$('.sr-acts button', d.li).forEach((b) => { b.tabIndex = 0; }); return; }
    snap(d.top, 0); d.li.classList.remove('open');
  };
  root.addEventListener('pointerup', end);
  root.addEventListener('pointercancel', end);
  root.addEventListener('click', (e) => {
    if (root._suppress) { e.preventDefault(); e.stopPropagation(); return; }
    const jump = e.target.closest('[data-jump]');
    if (jump) { e.preventDefault(); if (!document.getElementById(jump.dataset.jump)) ensureAll(root); const t = document.getElementById(jump.dataset.jump); if (t) t.scrollIntoView({ behavior: still() ? 'auto' : 'smooth', block: 'start' }); return; }
    const act = e.target.closest('[data-act]');
    if (act) { const li = act.closest('.swipe-row'); if (act.dataset.act === 'edit') edit(li); else del(li); return; }
    const m = e.target.closest('[data-rowmenu]');
    if (m) {
      const li = m.closest('.swipe-row');
      const en = entries().find((x) => x.uid === li.dataset.uid);
      if (!en) return;
      const r = T[en.key] || { t: '' };
      openMenu([
        { label: en.liked ? 'unlove' : 'love it', icon: ICON.heart, run: () => like(li) },
        { label: 'edit entry', icon: ICON.pencil, run: () => edit(li) },
        { label: 'film page', icon: ICON.arrow, run: () => { location.hash = filmHref(en.key); } },
        { label: 'delete', icon: ICON.trash, run: () => del(li) },
      ], { at: m, title: r.t });
      return;
    }
    if (openRow && !e.target.closest('.swipe-row.open')) closeOpen();
  }, true);
  const uid = params && params.uid;
  // a timeout, not rAF: runs after the router restores scroll and focus, and still runs when the tab gets no frames
  if (uid) setTimeout(() => { if (root.isConnected) deepLink(root, uid); }, 30);
}
/* print the months that didn't come with the page */
function printMore(root, n = BATCH) {
  if (!pending.length || !root || !root.isConnected) return false;
  const batch = pending.splice(0, n);
  const last = $$('.dmonth', root).pop();
  if (!last) return false;
  const tmp = document.createElement('div');
  tmp.innerHTML = batch.map(([g, i]) => monthHTML(g, i, pendingFeats)).join('');
  const els = [...tmp.children];
  last.after(...els);
  els.forEach((el) => { fitBatch(el); fitGiants(el); });
  return true;
}
function pump(root) {
  clearTimeout(pumpT);
  if (!pending.length) return;
  pumpT = setTimeout(() => { if (printMore(root)) pump(root); }, 24);
}
function ensureAll(root) { clearTimeout(pumpT); while (pending.length && printMore(root, 12)) { /* print the rest now */ } }
export function resize(root) { fitBatch(root); fitGiants(root); }
export function unmount() { rootEl = null; openRow = null; clearTimeout(pumpT); }
