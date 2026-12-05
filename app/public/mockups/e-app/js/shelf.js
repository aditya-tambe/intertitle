/* SHELF: "watched." and "want." as in-place tabs. Watched is a poster grid (or spines on a plank) with one
   sort/filter sticker; want is your watchlist, longest-waiting first. Long-press (or right-click) a poster for moves. */
import { $, $$, esc, IMG, ICON, giant, wob, haptic, toast, plural, store, fitGiants, daysAgo, announce } from './core.js';
import { T, SNAP } from './tmdb.js';
import { shelf, entries, entriesFor, updateEntry, removeEntry, restoreEntry, watchlist, toggleWatch, onWatch } from './data.js';
import * as dataM from './data.js';
import { posterCard, marksSVG, flip, longPress, openMenu, filmHref } from './ui.js';
import { heroArt, giantWith, sectionMenu, boing, still, onScreen, IMPORT_HREF } from './lib.js';

export const title = () => 'shelf';
const S = Object.assign({ sort: 'recent', filter: 'all', mode: 'posters', wsort: 'longest', wtype: 'all', wdec: 0 }, store.get('shelf', {}));
const saveS = () => store.set('shelf', S);

const SORTS = [['recent', 'recent'], ['rating', 'rating'], ['title', 'a–z'], ['year', 'year']];
const FILTERS = [['all', 'all'], ['movie', 'films'], ['tv', 'shows'], ['liked', '♥ loved'], ['rewatched', '↺ rewatched'], ['top', '★★★★+']];
const WSORTS = [['longest', 'waiting longest'], ['newest', 'newest added'], ['shortest', 'shortest first'], ['az', 'a–z']];
const CHUNK = 60;
const SPRING_TAB = 'cubic-bezier(.3,1.4,.5,1)';
const lab = (arr, v) => (arr.find((x) => x[0] === v) || arr[0])[1];

/* ---------------- watched ---------------- */
function list() {
  const f = S.filter;
  const items = shelf().filter((s) => {
    const r = T[s.key] || {};
    if (f === 'movie' || f === 'tv') return r.type === f;
    if (f === 'liked') return s.liked;
    if (f === 'rewatched') return s.rewatched || s.count > 1;
    if (f === 'top') return s.last.rating >= 4;
    return true;
  });
  const by = {
    recent: (a, b) => (a.last.date < b.last.date ? 1 : -1),
    rating: (a, b) => b.last.rating - a.last.rating || (a.last.date < b.last.date ? 1 : -1),
    title: (a, b) => ((T[a.key] || {}).t || '').localeCompare((T[b.key] || {}).t || ''),
    year: (a, b) => (+(T[b.key] || {}).y || 0) - (+(T[a.key] || {}).y || 0),
  }[S.sort] || (() => 0);
  return items.sort(by);
}
const cardFor = (s) => `<div role="listitem" class="sh-it" data-key="${s.key}">${posterCard(s.key, { stars: s.last.rating, marks: marksSVG(s.liked, s.rewatched || s.count > 1) })}</div>`;
function chunks(items, make) {
  const out = [];
  for (let i = 0; i < items.length; i += CHUNK) out.push(`<div class="pg-chunk" role="none">${items.slice(i, i + CHUNK).map(make).join('')}</div>`);
  return out.join('');
}

/* spines: width from runtime, height from rating, colours cycle through the pair */
function spinesHTML(items, width) {
  const avail = Math.max(260, width);
  const rows = [];
  let row = [], w = 0;
  for (const s of items) {
    const r = T[s.key] || {};
    const sw = Math.round(Math.max(34, Math.min(60, (r.type === 'tv' ? 150 : r.rt || 110) / 3.1)));
    if (w + sw + 4 > avail - (rows.length ? 70 : 120) && row.length) { rows.push(row); row = []; w = 0; }
    row.push([s, sw]); w += sw + 4;
  }
  if (row.length) rows.push(row);
  const fills = ['ink', 'pop', 'deep', 'paper', 'ink', 'deep', 'pop'];
  return rows.map((rw, ri) => `<div class="plank" role="list">${rw.map(([s, sw], i) => {
    const r = T[s.key] || {};
    const h = Math.round(150 + (s.last.rating || 2.5) * 16);
    const fill = fills[((r.id || 0) + i) % fills.length];
    const lean = i === rw.length - 1 && ri === rows.length - 1 && rw.length > 3;
    return `<a role="listitem" class="spine sp-${fill}${lean ? ' lean' : ''}" href="${filmHref(s.key)}" data-key="${s.key}" style="--sw:${sw}px;--sh:${h}px;--k:${i}" aria-label="${esc(r.t)}${r.y ? `, ${r.y}` : ''}, rated ${s.last.rating}">
      <span class="sp-t">${esc(r.t)}</span><span class="sp-y">${esc(String(r.y || '').slice(2) ? `’${String(r.y).slice(2)}` : '')}</span>${s.liked ? '<span class="sp-dot" aria-hidden="true"></span>' : ''}
    </a>`;
  }).join('')}${ri === 0 ? '<span class="bookend" aria-hidden="true"></span>' : ''}</div>`).join('');
}
const sortLabel = () => `${lab(SORTS, S.sort)} · ${lab(FILTERS, S.filter)} ▾`;

function watchedBody(all, items) {
  if (!all.length) {
    return `<div class="sh-empty">
      ${giant('bare shelf.', { tag: 'p', fit: 0.9, max: 150 })}
      <p class="cap">nothing logged yet. your whole letterboxd can live here in about a minute.</p>
      <p class="sh-empty-act"><a class="btn popb" href="${IMPORT_HREF}">bring your letterboxd ↑</a><a class="btn ghost" href="#/log" data-open-log>log last night <span class="arr" aria-hidden="true">→</span></a></p>
    </div>`;
  }
  return `<div class="sh-tools">
      <div class="seg sh-seg" role="group" aria-label="View"><span class="seg-pill" aria-hidden="true"></span>
        <button type="button" data-mode="posters" aria-pressed="${S.mode === 'posters'}">posters</button>
        <button type="button" data-mode="spines" aria-pressed="${S.mode === 'spines'}">spines</button>
      </div>
      <button class="sticker stk sh-sort" type="button" data-sortmenu aria-haspopup="menu" aria-label="Sort and filter: ${esc(sortLabel().replace(' ▾', ''))}">${esc(sortLabel())}</button>
    </div>
    <p class="meta shelf-count" id="shelf-count" aria-live="polite">${plural(items.length, 'title')}</p>
    <div class="shelf-grid" id="shelf-grid" role="list" ${S.mode === 'spines' ? 'hidden' : ''}>${S.mode === 'posters' ? chunks(items, cardFor) : ''}</div>
    <div class="spines" id="spines" ${S.mode === 'spines' ? '' : 'hidden'}></div>
    <div class="sh-nomatch" id="sh-nomatch" ${items.length ? 'hidden' : ''}><p class="cap">nothing matches. your standards are admirable.</p><button class="btn ghost sm" type="button" data-clear>clear filters</button></div>`;
}

/* ---------------- want ---------------- */
function wantList() {
  const all = watchlist();
  let items = all.filter((w) => T[w.key]);
  if (all.length > 20) {
    if (S.wtype !== 'all') items = items.filter((w) => T[w.key].type === S.wtype);
    if (S.wdec) items = items.filter((w) => Math.floor(+T[w.key].y / 10) * 10 === S.wdec);
  }
  const by = {
    longest: (a, b) => (a.added < b.added ? -1 : a.added > b.added ? 1 : 0),
    newest: (a, b) => (a.added < b.added ? 1 : a.added > b.added ? -1 : 0),
    shortest: (a, b) => (T[a.key].rt || 999) - (T[b.key].rt || 999),
    az: (a, b) => (T[a.key].t || '').localeCompare(T[b.key].t || ''),
  }[S.wsort] || (() => 0);
  return { all, items: items.sort(by) };
}
const allHaveRt = (all) => all.every((w) => T[w.key] && T[w.key].rt);
function waitText(added) { const n = daysAgo(added); return n <= 0 ? 'added today' : `waiting ${plural(n, 'day')}`; }
const wantCard = (w) => `<div role="listitem" class="want-it" data-key="${w.key}">${posterCard(w.key)}<p class="kick wait">${waitText(w.added)}</p></div>`;
function wantBody() {
  const { all, items } = wantList();
  if (!all.length) {
    const seen = new Set(entries().map((e) => e.key));
    const picks = (SNAP.trending || []).filter((k) => T[k] && T[k].p && !seen.has(k)).slice(0, 3);
    return `<div class="sh-empty want-empty">
      ${giant('nothing queued.', { tag: 'p', fit: 0.92, max: 150 })}
      <p class="cap">here's what everyone else is watching. tap one to save it for later.</p>
      <div class="pgrid want-picks" role="list">${picks.map((k) => `<div role="listitem" class="want-it" data-key="${k}">${posterCard(k)}<button class="sticker stk want-add" type="button" data-want="${k}" aria-pressed="false">+ want</button></div>`).join('')}</div>
    </div>`;
  }
  const decades = [...new Set(all.map((w) => T[w.key] && Math.floor(+T[w.key].y / 10) * 10).filter(Boolean))].sort();
  return `<div class="sh-tools">
      <button class="sticker stk sh-sort" type="button" data-wantsort aria-haspopup="menu">${esc(lab(WSORTS, S.wsort))} ▾</button>
      ${all.length > 20 ? `<div class="chips sh-wchips" role="group" aria-label="Filter watchlist">
        <button class="chip" type="button" data-wtype="movie" aria-pressed="${S.wtype === 'movie'}">films</button>
        <button class="chip" type="button" data-wtype="tv" aria-pressed="${S.wtype === 'tv'}">shows</button>
        <button class="chip" type="button" data-wdec aria-pressed="${!!S.wdec}" data-decades="${decades.join(',')}">${S.wdec ? `${S.wdec}s` : 'decade'} ▾</button>
      </div>` : ''}
    </div>
    <p class="meta shelf-count" aria-live="polite">${plural(items.length, 'title')} waiting</p>
    <div class="shelf-grid want-grid" id="want-grid" role="list">${chunks(items, wantCard)}</div>
    ${items.length ? '' : '<div class="sh-nomatch"><p class="cap">nothing in that corner of the queue.</p><button class="btn ghost sm" type="button" data-wclear>clear filters</button></div>'}`;
}

/* ---------------- render ---------------- */
function tabFrom(p) {
  if (p && (p.tab === 'want' || 'want' in p)) return 'want';
  return /^#\/shelf\?(?:.*&)?(?:tab=)?want\b/.test(location.hash) ? 'want' : 'watched';
}
let tab = 'watched';
export function render(p = {}) {
  tab = tabFrom(p);
  const all = shelf();
  const items = list();
  const top3 = entries().filter((e) => e.rating && T[e.key] && T[e.key].p)
    .sort((a, b) => b.rating - a.rating || (a.date < b.date ? 1 : -1))
    .filter((e, i, a) => a.findIndex((x) => x.key === e.key) === i).slice(0, 3);
  const art = heroArt(top3.map((e) => IMG('w342', T[e.key].p)), { shape: 'fan', bleed: 'right', w: '52%', wD: '34%' });
  const tabBtn = (id, word) => `<button type="button" role="tab" id="tab-${id}" data-shtab="${id}" aria-selected="${tab === id}" aria-controls="panel-${id}" tabindex="${tab === id ? 0 : -1}">${word}</button>`;
  return `
  <section class="blk light shelf-head${art ? ' has-art' : ''}">
    <header class="topbar"><span class="wordmark">Intertitle</span><span class="tb-r">
      <button class="ibtn" type="button" data-open-search aria-label="Search">${ICON.search}</button>
      <a class="ibtn" href="#/settings" aria-label="Make it yours">${ICON.palette}</a></span></header>
    <a class="kick sh-year" href="#/stats">your year <span aria-hidden="true">→</span></a>
    ${giantWith(giant('shelf.', { fit: art ? 0.74 : 0.97, max: 300, cls: `over knock${art ? ' has-art' : ''}` }), art)}
    <div class="sh-tabs rise" style="--i:1" role="tablist" aria-label="Shelf"><span class="sh-pill" aria-hidden="true"></span>${tabBtn('watched', 'watched.')}${tabBtn('want', 'want.')}</div>
    <p class="cap rise sh-cap" style="--i:2">${plural(all.length, 'title')} watched, one copy each. ${plural(watchlist().length, 'title')} waiting.</p>
  </section>
  <section class="blk dark shelf-body" role="tabpanel" id="panel-watched" aria-labelledby="tab-watched" ${tab === 'watched' ? '' : 'hidden'}>${watchedBody(all, items)}</section>
  <section class="blk dark shelf-body want" role="tabpanel" id="panel-want" aria-labelledby="tab-want" ${tab === 'want' ? '' : 'hidden'}>${wantBody()}</section>`;
}

/* ---------------- sliding pills ---------------- */
function placePill(host, pill, btn, animate) {
  if (!host || !pill || !btn) return;
  const hb = host.getBoundingClientRect(), bb = btn.getBoundingClientRect();
  if (!bb.width) return;
  const x = bb.left - hb.left - host.clientLeft, w = bb.width, h = bb.height, y = bb.top - hb.top - host.clientTop;
  pill.getAnimations().forEach((a) => a.cancel());
  const from = pill.style.transform;
  const fromW = pill.style.width;
  pill.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
  pill.style.width = `${w.toFixed(1)}px`;
  pill.style.height = `${h.toFixed(1)}px`;
  host.classList.add('ready');
  if (animate && from && !still()) pill.animate([{ transform: from, width: fromW }, { transform: pill.style.transform, width: pill.style.width }], { duration: 360, easing: SPRING_TAB });
}
function syncPills(root, animate = false) {
  const t = $('.sh-tabs', root);
  if (t) placePill(t, $('.sh-pill', t), $('[aria-selected="true"]', t), animate);
  const s = $('.sh-seg', root);
  if (s) placePill(s, $('.seg-pill', s), $('[aria-pressed="true"]', s), animate);
}

/* ---------------- updates ---------------- */
let rootEl = null;
function setTab(to, { focus = false } = {}) {
  if (!rootEl || to === tab) return;
  const from = tab;
  tab = to;
  history.replaceState(history.state, '', to === 'want' ? '#/shelf?want' : '#/shelf');
  $$('[data-shtab]', rootEl).forEach((b) => { const on = b.dataset.shtab === to; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; });
  if (focus) $(`[data-shtab="${to}"]`, rootEl).focus();
  syncPills(rootEl, true);
  haptic(5);
  const out = $(`#panel-${from}`, rootEl), inn = $(`#panel-${to}`, rootEl);
  const dir = to === 'want' ? 1 : -1;
  const show = () => {
    out.hidden = true;
    inn.hidden = false;
    fitGiants(inn);
    syncPills(rootEl, false);
    if (to === 'watched' && S.mode === 'spines') { const sp = $('#spines', inn); if (sp) sp.innerHTML = spinesHTML(list(), sp.clientWidth || rootEl.clientWidth); }
    if (!still()) inn.animate([{ opacity: 0, transform: `translateX(${12 * dir}px)` }, { opacity: 1, transform: 'none' }], { duration: 220, easing: 'cubic-bezier(.2,.7,.2,1)' });
  };
  if (still()) { show(); return; }
  out.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: `translateX(${-12 * dir}px)` }], { duration: 160, easing: 'cubic-bezier(.4,0,1,1)', fill: 'forwards' });
  setTimeout(() => { out.getAnimations().forEach((a) => a.cancel()); show(); }, 160);
}

function refresh(animate = true) {
  const items = list();
  const grid = $('#shelf-grid', rootEl), sp = $('#spines', rootEl);
  if (!grid) return;
  $('#shelf-count', rootEl).textContent = plural(items.length, 'title');
  const nm = $('#sh-nomatch', rootEl);
  if (nm) nm.hidden = !!items.length;
  const sb = $('[data-sortmenu]', rootEl);
  if (sb) { sb.textContent = sortLabel(); sb.setAttribute('aria-label', `Sort and filter: ${sortLabel().replace(' ▾', '')}`); }
  if (S.mode === 'posters') {
    const ch = $$('.pg-chunk', grid);
    if (animate && !still() && items.length <= CHUNK && ch.length <= 1) {
      if (!ch.length) grid.innerHTML = '<div class="pg-chunk" role="none"></div>';
      flip($('.pg-chunk', grid), items.map((s) => s.key), (k) => cardFor(items.find((s) => s.key === k)));
    } else grid.innerHTML = chunks(items, cardFor);
  } else sp.innerHTML = spinesHTML(items, sp.clientWidth || rootEl.clientWidth);
}

/* posters ↔ spines: visible posters drop, spines rise; under 450ms all in */
function swapMode(to) {
  const grid = $('#shelf-grid', rootEl), sp = $('#spines', rootEl);
  const items = list();
  const fill = () => {
    if (to === 'spines') { grid.hidden = true; sp.hidden = false; sp.innerHTML = spinesHTML(items, sp.clientWidth || rootEl.clientWidth); }
    else { sp.hidden = true; grid.hidden = false; grid.innerHTML = chunks(items, cardFor); }
  };
  if (still()) { fill(); return; }
  const leaving = to === 'spines' ? $$('.sh-it', grid) : $$('.spine', sp);
  const vis = leaving.filter(onScreen);
  vis.forEach((el, i) => el.animate([{ transform: 'none', opacity: 1 }, { transform: `translateY(40px) rotate(${i % 2 ? 4 : -4}deg)`, opacity: 0 }], { duration: 200, delay: Math.min(i * 12, 120), easing: 'cubic-bezier(.4,0,1,1)', fill: 'forwards' }));
  setTimeout(() => {
    vis.forEach((el) => el.getAnimations().forEach((a) => a.cancel()));
    fill();
    const arriving = (to === 'spines' ? $$('.spine', sp) : $$('.sh-it', grid)).filter(onScreen);
    arriving.forEach((el, i) => el.animate([{ transform: 'translateY(40px) rotate(-6deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 220, delay: Math.min(i * 12, 50), easing: 'cubic-bezier(.2,1.3,.32,1)', fill: 'backwards' }));
  }, 180);
}

function quickWatched(key, at) {
  const r = T[key] || { t: '' };
  const es = entriesFor(key);
  const last = es[0];
  openMenu([
    { label: 'log again', icon: ICON.plus, run: () => { location.hash = `#/log/${key.replace(':', '/')}`; } },
    { label: last && last.liked ? 'unlove' : 'love it', icon: ICON.heart, run: () => { if (last) { updateEntry(last.uid, { liked: !last.liked }); haptic([8, 30, 8]); } } },
    { label: 'film page', icon: ICON.arrow, run: () => { location.hash = filmHref(key); } },
    { label: `take off shelf (${es.length})`, icon: ICON.trash, run: () => { es.forEach((e) => removeEntry(e.uid)); toast(`${r.t.toLowerCase()} is off the shelf.`, { undo: () => es.forEach((e) => restoreEntry(e.uid)) }); } },
  ], { at, title: r.t });
}
function setTonight(key) {
  if (typeof dataM.setTonight === 'function') dataM.setTonight(key);
  else store.set('tonight', { key, date: new Date().toISOString().slice(0, 10) });
  toast(`${((T[key] || {}).t || 'that').toLowerCase()} it is. popcorn's on you.`);
}
function dropWant(key) {
  const el = $(`#want-grid [data-key="${CSS.escape(key)}"]`, rootEl);
  const r = T[key] || { t: '' };
  const go = () => { if (onWatch(key)) toggleWatch(key); toast(`dropped ${r.t.toLowerCase()}. it'll get over it.`, { undo: () => { if (!onWatch(key)) toggleWatch(key); } }); };
  if (el && !still()) { el.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateY(40px) rotate(4deg)', opacity: 0 }], { duration: 200, easing: 'cubic-bezier(.4,0,1,1)', fill: 'forwards' }); setTimeout(go, 200); } else go();
}
function quickWant(key, at) {
  const r = T[key] || { t: '' };
  openMenu([
    { label: 'watching it tonight', icon: ICON.play, run: () => setTonight(key) },
    { label: 'log it', icon: ICON.plus, run: () => { location.hash = `#/log/${key.replace(':', '/')}`; } },
    { label: 'drop it', icon: ICON.trash, run: () => dropWant(key) },
  ], { at, title: r.t });
}
function quick(el, at) {
  const key = el.dataset.key || (el.closest('[data-key]') || {}).dataset?.key;
  if (!key) return;
  if (el.closest('#panel-want')) quickWant(key, at); else quickWatched(key, at);
}

/* in-place: route params (tab) and the empty-want "+ want" stickers */
export function patch(root, change) {
  if (!change || !rootEl) return false;
  if (change.type === 'route') { setTab(tabFrom(change.params || {})); return true; }
  if (change.type === 'watch' && $('.want-empty', rootEl) && tab === 'want') return true;
  return false;
}

export function mount(root, params = {}) {
  rootEl = root;
  root.dataset.ownMenu = '';
  if (S.mode === 'spines' && tab === 'watched') { const sp = $('#spines', root); if (sp) sp.innerHTML = spinesHTML(list(), sp.clientWidth || root.clientWidth); }
  syncPills(root);
  requestAnimationFrame(() => syncPills(root));
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (rootEl === root) syncPills(root); });

  root.addEventListener('click', (e) => {
    const t = e.target.closest('[data-shtab]');
    if (t) { setTab(t.dataset.shtab); return; }
    const m = e.target.closest('[data-mode]');
    if (m) {
      if (m.dataset.mode === S.mode) return;
      S.mode = m.dataset.mode; saveS();
      $$('[data-mode]', root).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === S.mode)));
      syncPills(root, true);
      haptic(5);
      swapMode(S.mode);
      return;
    }
    const sm = e.target.closest('[data-sortmenu]');
    if (sm) {
      const pick = (k, v) => () => { S[k] = v; saveS(); refresh(true); boing($('[data-sortmenu]', root)); announce(`${sortLabel().replace(' ▾', '')}`); };
      sectionMenu([
        { title: 'sort', items: SORTS.map(([v, l]) => ({ label: `${l}${S.sort === v ? ' ✓' : ''}`, run: pick('sort', v) })) },
        { title: 'show', items: FILTERS.map(([v, l]) => ({ label: `${l}${S.filter === v ? ' ✓' : ''}`, run: pick('filter', v) })) },
      ], { at: sm, title: '' });
      return;
    }
    if (e.target.closest('[data-clear]')) { S.filter = 'all'; saveS(); refresh(true); return; }
    const ws = e.target.closest('[data-wantsort]');
    if (ws) {
      const { all } = wantList();
      const opts = WSORTS.filter(([v]) => v !== 'shortest' || allHaveRt(all));
      openMenu(opts.map(([v, l]) => ({ label: `${l}${S.wsort === v ? ' ✓' : ''}`, run: () => { S.wsort = v; saveS(); redrawWant(); boing($('[data-wantsort]', root)); } })), { at: ws, title: 'sort' });
      return;
    }
    const wt = e.target.closest('[data-wtype]');
    if (wt) { S.wtype = S.wtype === wt.dataset.wtype ? 'all' : wt.dataset.wtype; saveS(); redrawWant(); return; }
    const wd = e.target.closest('[data-wdec]');
    if (wd) {
      const decs = (wd.dataset.decades || '').split(',').filter(Boolean).map(Number);
      openMenu([{ label: `any decade${S.wdec ? '' : ' ✓'}`, run: () => { S.wdec = 0; saveS(); redrawWant(); } }].concat(decs.map((d) => ({ label: `${d}s${S.wdec === d ? ' ✓' : ''}`, run: () => { S.wdec = d; saveS(); redrawWant(); } }))), { at: wd, title: 'decade' });
      return;
    }
    if (e.target.closest('[data-wclear]')) { S.wtype = 'all'; S.wdec = 0; saveS(); redrawWant(); return; }
    const wa = e.target.closest('[data-want]');
    if (wa) {
      const k = wa.dataset.want;
      const on = wa.getAttribute('aria-pressed') !== 'true';
      if (on !== onWatch(k)) toggleWatch(k);
      // the rebuild (if any) lands on the same tab; keep the sticker honest if we're still here
      const b = $(`[data-want="${CSS.escape(k)}"]`, rootEl) || wa;
      b.setAttribute('aria-pressed', String(on));
      b.textContent = on ? 'wanted ✓' : '+ want';
      boing(b);
      haptic(on ? [8, 30, 8] : 6);
    }
  });
  root.addEventListener('keydown', (e) => {
    const t = e.target.closest('[data-shtab]');
    if (t && (e.key === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === 'Home' || e.key === 'End')) {
      e.preventDefault();
      const ids = ['watched', 'want'];
      const i = ids.indexOf(t.dataset.shtab);
      const to = e.key === 'Home' ? ids[0] : e.key === 'End' ? ids[1] : ids[(i + (e.key === 'ArrowRight' ? 1 : -1) + ids.length) % ids.length];
      if (to !== tab) setTab(to, { focus: true }); else $(`[data-shtab="${to}"]`, root).focus();
      return;
    }
    const pc = e.target.closest('.shelf-grid .pc, .spine, .want-grid .pc');
    if (pc && (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10') || e.key === '.')) { e.preventDefault(); quick(pc, pc); }
  });
  longPress(root, '.shelf-grid .pc, .spine, .want-grid .pc', (el, pt) => quick(el, pt));
}
function redrawWant() {
  const p = $('#panel-want', rootEl);
  if (!p) return;
  p.innerHTML = wantBody();
  fitGiants(p);
  if (!still()) $$('.want-it', p).filter(onScreen).forEach((el, i) => el.animate([{ transform: 'translateY(16px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 220, delay: Math.min(i * 12, 50), easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'backwards' }));
}
export function resize(root) {
  fitGiants(root);
  syncPills(root);
  if (S.mode === 'spines' && rootEl && tab === 'watched') { const sp = $('#spines', rootEl); if (sp && !sp.hidden) sp.innerHTML = spinesHTML(list(), sp.clientWidth || rootEl.clientWidth); }
}
export function unmount() { rootEl = null; }
