/* SEARCH overlay: instant results per keystroke (120ms debounce, AbortController, previous results kept while
   loading, skeleton only the first time), a ranking that finds the film you mean (yours first, then credible
   matches), people straight from your diary, a top-result card only when it's earned, two quiet rows of filters
   with removable stickers. Opens from anywhere: button, ⌘K/Ctrl+K, "/", pull-down. */
import { $, $$, esc, IMG, ICON, starsSVG, fmtDay, fmtRuntime, animOK, SPRING, settleImages, announce, toast } from './core.js';
import { T, SNAP, searchMulti, searchTyped, searchPeople, personCredits, discover, trending, localSearch, GENRE_CHIPS, matchesGenre, apiDown } from './tmdb.js';
import { entries, entriesFor, recent, watchlist, onWatch, toggleWatch } from './data.js';
import { posterCard, flip, filmHref, marksSVG, openMenu } from './ui.js';

const ov = $('#search');
const panel = $('#sx-panel');
const app = $('#app');
let api = { close() {} };
let opener = null;
let built = false;
let input, body, grid, topEl, diaryEl, personEl, zeroEl, resEl, status, loadBar, countEl, stkEl;
const S = { q: '', type: 'all', diary: false, decade: null, genre: null, person: null, keys: null, first: true };
let timer = 0, ctl = null, lastTop = null;
const desk = () => innerWidth >= 1000 && matchMedia('(hover: hover) and (pointer: fine)').matches;

const MOODS = [
  { word: 'cry.', g: 18, art: 'movie:666277', m: 'cry' },
  { word: 'laugh.', g: 35, art: 'movie:545611', m: 'laugh' },
  { word: 'brain|melt.', g: 878, art: 'movie:603', m: 'melt' },
  { word: 'scream.', g: 27, art: null, m: 'scream' },
  { word: 'cartoons.', g: 16, art: 'movie:129', m: 'cartoons' },
  { word: 'crime.', g: 80, art: 'movie:238', m: 'heist' },
];
const DECADES = [1950, 1960, 1970, 1980, 1990, 2000, 2010, 2020];

export function init(a) { api = a; }
export const isOpen = () => !ov.hidden && ov.classList.contains('open');
export function focus() { if (input) { input.focus(); input.select(); } }

function shell() {
  panel.innerHTML = `
    <div class="sx-head light">
      <div class="sx-bar">
        <label class="field sx-field">
          <span class="sr-only">Search films, shows and people</span>
          ${ICON.search}
          <input id="sx-q" type="search" placeholder="search anything…" autocomplete="off" spellcheck="false" enterkeyhint="search" aria-controls="sx-res" aria-describedby="sx-status">
          <button class="clear" type="button" aria-label="Clear search" hidden>${ICON.x}</button>
        </label>
        <button class="ibtn sx-close" type="button" data-close-search aria-label="Close search (esc)">${ICON.x}</button>
      </div>
      <div class="sx-rows">
        <div class="chips sx-chips sx-row" role="toolbar" aria-label="Show">
          <button class="chip" type="button" data-f="type" data-v="all" aria-pressed="true">all</button>
          <button class="chip" type="button" data-f="type" data-v="movie" aria-pressed="false">films</button>
          <button class="chip" type="button" data-f="type" data-v="tv" aria-pressed="false">shows</button>
          <button class="chip" type="button" data-f="diary" aria-pressed="false" aria-label="On my diary">mine</button>
        </div>
        <div class="chips sx-chips sx-row" role="toolbar" aria-label="Narrow it down">
          <button class="chip" type="button" data-menu-f="decade" aria-haspopup="menu" aria-pressed="false">decade <span aria-hidden="true">▾</span></button>
          <button class="chip" type="button" data-menu-f="genre" aria-haspopup="menu" aria-pressed="false">genre <span aria-hidden="true">▾</span></button>
        </div>
      </div>
      <div class="sx-load" aria-hidden="true"><i></i></div>
    </div>
    <div class="sx-body" id="sx-res">
      <div class="sx-zero" id="sx-zero"></div>
      <div class="sx-results" id="sx-results" hidden>
        <div class="sx-diary" id="sx-diary"></div>
        <div class="sx-person-w" id="sx-person"></div>
        <div id="sx-top"></div>
        <div class="sx-countrow"><span class="sx-stks" id="sx-stks"></span><p class="meta sx-count" id="sx-count"></p></div>
        <div class="pgrid sx-grid" id="sx-grid" role="list"></div>
      </div>
    </div>
    <p class="sr-only" id="sx-status" aria-live="polite"></p>`;
  input = $('#sx-q', panel);
  body = $('#sx-res', panel);
  grid = $('#sx-grid', panel);
  topEl = $('#sx-top', panel);
  diaryEl = $('#sx-diary', panel);
  personEl = $('#sx-person', panel);
  zeroEl = $('#sx-zero', panel);
  resEl = $('#sx-results', panel);
  status = $('#sx-status', panel);
  loadBar = $('.sx-load', panel);
  countEl = $('#sx-count', panel);
  stkEl = $('#sx-stks', panel);
  wire();
  built = true;
}

/* ---------------- zero state ---------------- */
async function renderZero() {
  const rec = recent.get();
  const mine = entries().slice(0, 4);
  zeroEl.innerHTML = `
    ${rec.length ? `<section class="sx-sec"><h3 class="kick">recent</h3><div class="chips sx-recent">${rec.map((q) => `<span class="chip rchip"><button type="button" class="rq" data-q="${esc(q)}">${esc(q)}</button><button type="button" class="rx" data-rm="${esc(q)}" aria-label="Forget ${esc(q)}"><span aria-hidden="true">×</span></button></span>`).join('')}</div></section>` : ''}
    <section class="sx-sec"><h3 class="disp h3">in the mood to…</h3>
      <div class="moods">${MOODS.map((m, i) => {
        const k = m.art || (SNAP.moods[m.m] || [])[0];
        const r = T[k] || {};
        return `<button type="button" class="mood tile ${i % 2 ? 'light' : 'deepbg'}" data-mood="${m.g}" style="--i:${i}">
          <span class="mood-art shape ${['circ', 'arch', 'circ', 'arch', 'circ', 'arch'][i]}"><img class="duo fade" src="${IMG('w780', r.b || r.p)}" alt="" loading="lazy" crossorigin="anonymous"></span>
          <span class="mood-w disp knock">${m.word.replace('|', '<br>')}</span></button>`;
      }).join('')}</div></section>
    <section class="sx-sec"><h3 class="disp h3">trending this week.</h3><div class="car"><div class="car-track" id="sx-trend" role="list" aria-label="Trending">${SNAP.trending.slice(0, 14).map((k) => `<div role="listitem">${posterCard(k, { sub: T[k].y })}</div>`).join('')}</div></div></section>
    <section class="sx-sec"><h3 class="disp h3">from your diary.</h3><div class="sx-dlist">${mine.map(diaryRow).join('')}</div></section>`;
  settleImages(zeroEl);
  const ks = await trending();
  const tr = $('#sx-trend', zeroEl);
  if (tr && ks !== SNAP.trending) { tr.innerHTML = ks.slice(0, 14).map((k) => `<div role="listitem">${posterCard(k, { sub: T[k].y })}</div>`).join(''); settleImages(tr); }
}
function diaryRow(e) {
  const r = T[e.key] || {};
  return `<a class="drow" href="${filmHref(e.key)}" data-key="${e.key}"><span class="shape dthumb"><img class="duo fade" src="${IMG('w185', r.p)}" alt="" crossorigin="anonymous"></span><span class="dmain"><b class="disp h4">${esc(r.t)}</b><span class="meta">${fmtDay(e.date)} ${starsSVG(e.rating)} ${marksSVG(e.liked, e.rewatch)}</span></span><span class="arr" aria-hidden="true">→</span></a>`;
}

/* ---------------- ranking ---------------- */
const nrm = (x) => (x || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();
const mineSet = () => new Set([...entries().map((e) => e.key), ...watchlist().map((w) => w.key)]);
const credible = (r) => (r.vc ? r.vc >= 200 : (r.va > 0 && r.pop >= 20));
const matchOf = (r, n) => { const t = nrm(r.t); return t === n ? 60 : t.startsWith(n) ? 35 : 0; };
/* yours first; then exact/prefix title matches, discounted hard when nobody has seen them; then how widely seen */
function rerank(keys, q) {
  const n = nrm(q);
  if (n.length < 2) return keys;
  const mine = mineSet();
  const score = (k) => {
    const r = T[k] || {};
    const m = matchOf(r, n);
    return (mine.has(k) ? 1000 : 0) + m * (credible(r) ? 1 : 0.15) + 25 * Math.log10(1 + (r.vc || (r.pop || 0) * 10)) + 10 * Math.log10(1 + (r.pop || 0));
  };
  return keys.map((k, i) => [k, score(k), i]).sort((a, b) => b[1] - a[1] || a[2] - b[2]).map((x) => x[0]);
}

/* ---------------- people, offline-first: names from your own diary and watchlist ---------------- */
function peopleIndex() {
  const idx = new Map();
  const add = (name, k, role, pp) => {
    if (!name) return;
    const p = idx.get(name) || { name, dir: new Set(), cast: new Set(), pp: null };
    p[role].add(k);
    if (pp && !p.pp) p.pp = pp;
    idx.set(name, p);
  };
  for (const k of mineSet()) {
    const r = T[k];
    if (!r) continue;
    (r.dir || []).forEach((n) => add(n, k, 'dir'));
    (r.cast || []).forEach((c) => add(c.n, k, 'cast', c.p));
  }
  return idx;
}
const nameHit = (name, n) => { const x = nrm(name); return x.startsWith(n) || x.split(' ').some((t) => t.startsWith(n)); };
function localPerson(q) {
  const n = nrm(q);
  if (n.length < 3) return null;
  const hits = [...peopleIndex().values()].filter((p) => nameHit(p.name, n));
  hits.sort((a, b) => (b.dir.size * 2 + b.cast.size) - (a.dir.size * 2 + a.cast.size));
  return hits[0] || null;
}
const initials = (name) => name.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
function personRowHTML(p) {
  const diary = new Set(entries().map((e) => e.key));
  const dirN = [...(p.dir || [])].filter((k) => diary.has(k)).length;
  const castN = [...(p.cast || [])].filter((k) => diary.has(k)).length;
  const cap = dirN ? `directed ${dirN} in your diary →` : castN ? `in ${castN} of your diary →` : (p.dir && p.dir.size) || (p.cast && p.cast.size) ? 'on your watchlist →' : 'everything they made →';
  return `<button class="sx-person" type="button" data-person="${esc(p.name)}" data-pid="${p.id || ''}" aria-label="Show films with ${esc(p.name)}">
    <span class="sxp-face circ">${p.pp ? `<img class="duo fade" src="${IMG('w185', p.pp)}" alt="" crossorigin="anonymous">` : `<b aria-hidden="true">${esc(initials(p.name))}</b>`}</span>
    <span class="sxp-txt"><span class="disp sxp-name knock">${esc(p.name.toLowerCase())}.</span><span class="cap">${cap}</span></span>
  </button>`;
}
function showPerson(p) {
  if (!p || S.person) { personEl.innerHTML = ''; delete personEl.dataset.name; delete personEl.dataset.pp; return; }
  if (personEl.dataset.name === p.name && personEl.dataset.pp === String(p.pp || '')) return;
  personEl.dataset.name = p.name; personEl.dataset.pp = String(p.pp || '');
  personEl.innerHTML = personRowHTML(p);
  settleImages(personEl);
}
function hasPerson(k, name) { const r = T[k] || {}; return (r.dir || []).includes(name) || (r.cast || []).some((c) => c.n === name); }

/* ---------------- results ---------------- */
const filtersOn = () => S.type !== 'all' || S.diary || S.decade || S.genre || S.person;
const diaryKeys = () => [...new Set(entries().map((e) => e.key))];
function applyFilters(keys) {
  const mine = new Set(diaryKeys());
  return keys.filter((k) => {
    const r = T[k];
    if (!r) return false;
    if (S.type !== 'all' && r.type !== S.type) return false;
    if (S.diary && !mine.has(k)) return false;
    if (S.decade) { const y = +r.y; if (!y || y < S.decade || y > S.decade + 9) return false; }
    if (S.genre && !matchesGenre(k, S.genre)) return false;
    return true;
  });
}
function skeleton() {
  topEl.innerHTML = '<div class="sk sk-top"></div>';
  grid.innerHTML = Array.from({ length: 9 }, () => '<div class="sk sk-p" data-key="sk"></div>').join('');
}
function update() {
  const q = input.value.trim();
  S.q = q;
  $('.clear', panel).hidden = !input.value;
  // diary matches are local: they appear on the very first keystroke
  const n = nrm(q);
  const mine = q && !S.person ? entries().filter((e, i, all) => T[e.key] && nrm(T[e.key].t).includes(n) && all.findIndex((x) => x.key === e.key) === i).slice(0, 3) : [];
  diaryEl.innerHTML = mine.length ? `<h3 class="kick">from your diary</h3>${mine.map(diaryRow).join('')}` : '';
  settleImages(diaryEl);
  showPerson(q && !S.person ? localPerson(q) : null);
  syncStickers();
  clearTimeout(timer);
  if (!q && !filtersOn()) {
    if (ctl) ctl.abort();
    loading(false);
    resEl.hidden = true; zeroEl.hidden = false;
    status.textContent = '';
    return;
  }
  zeroEl.hidden = true; resEl.hidden = false;
  if (!S.keys) skeleton();        // only the very first time; afterwards old results stay put while we fetch
  loading(true);
  timer = setTimeout(run, 120);
}
function loading(on) { loadBar.classList.toggle('on', on); resEl.classList.toggle('stale', on && !!S.keys); }

async function personKeys(signal) {
  const p = S.person;
  const mine = [...mineSet()].filter((k) => hasPerson(k, p.name));
  let more = [];
  if (p.id) { const cr = await personCredits(p.id); if (signal.aborted) throw new Error('aborted'); if (cr) more = cr; }
  const snap = Object.keys(T).filter((k) => hasPerson(k, p.name));
  return [...new Set([...mine, ...more, ...snap])];
}
async function run() {
  if (ctl) ctl.abort();
  const c = new AbortController();
  ctl = c;
  const q = S.q;
  let keys, offline = false, people = [];
  try {
    const deep = S.decade || S.genre ? 2 : 1;
    if (S.person) keys = await personKeys(c.signal);
    else if (q && S.type !== 'all') keys = await searchTyped(q, S.type, c.signal, deep);
    else if (q && deep > 1) keys = [...new Set((await searchMulti(q, c.signal)).concat(await searchTyped(q, 'movie', c.signal, 2)))];
    else if (q) keys = await searchMulti(q, c.signal);
    else if (S.diary && !S.genre && !S.decade) keys = diaryKeys();
    else keys = await discover({ type: S.type === 'tv' ? 'tv' : 'movie', genre: S.genre, decade: S.decade }, c.signal);
    if (q && !S.person) {
      // the multi-search response is cached: people come along for free
      people = await searchPeople(q, c.signal).catch(() => []);
      if (S.diary) keys = [...new Set(localSearch(q).concat(keys))];
      keys = rerank(keys, q);
    }
  } catch (e) {
    if (c.signal.aborted) return;
    offline = true;
    if (S.person) keys = [...mineSet()].filter((k) => hasPerson(k, S.person.name)).concat(Object.keys(T).filter((k) => hasPerson(k, S.person.name)));
    else if (q) keys = rerank(localSearch(q), q);
    else if (S.genre) { const m = MOODS.find((x) => x.g === S.genre); keys = [...new Set(((m && SNAP.moods[m.m]) || []).concat(Object.keys(T)))]; }
    else keys = Object.keys(T).sort((a, b) => (T[b].pop || 0) - (T[a].pop || 0));
    keys = [...new Set(keys)];
  }
  if (ctl !== c) return;
  // online, a real person can enrich (or stand in for) the one from your diary
  if (q && !S.person && people.length) {
    const n = nrm(q);
    const on = people.find((p) => p.pop > 5 && nameHit(p.name, n));
    if (on) {
      const loc = localPerson(q);
      if (loc && loc.name === on.name) showPerson({ ...loc, id: on.id, pp: loc.pp || on.pp });
      else if (!loc) showPerson({ name: on.name, id: on.id, pp: on.pp });
    }
  }
  keys = applyFilters(keys).slice(0, 40);
  S.keys = keys;
  loading(false);
  renderResults(keys, offline, q);
}

function tvMeta(r) {
  const N = r.seasons ?? r.ns;
  const st = r.status ? (r.status === 'Ended' || r.status === 'Canceled' ? 'ended' : 'ongoing') : '';
  return [N ? `${N} season${N === 1 ? '' : 's'}` : '', st].filter(Boolean).join(' · ');
}
function topCard(k) {
  const r = T[k] || {};
  const mine = entriesFor(k);
  const meta = r.type === 'tv' ? [r.y, tvMeta(r)] : [r.y, fmtRuntime(r.rt), r.dir && r.dir[0]];
  return `<article class="tile light sx-topcard" data-key="${k}">
    <a class="stc-link" href="${filmHref(k)}" data-key="${k}" aria-label="Top result: ${esc(r.t)}${r.y ? `, ${r.y}` : ''}">
      <span class="stc-art shape"><img class="duo fade" src="${IMG('w780', r.b || r.p)}" alt="" crossorigin="anonymous"></span>
      <span class="stc-poster shape"><img class="duo fade" src="${IMG('w342', r.p)}" alt="" crossorigin="anonymous"></span>
      <span class="kick stc-k">top result${r.type === 'tv' ? ' · series' : ''}</span>
      <span class="disp stc-t">${esc(r.t)}</span>
      <span class="meta stc-m">${esc(meta.filter(Boolean).join(' · '))}${mine.length ? ` · on your diary ×${mine.length}` : ''}</span>
    </a>
    <div class="stc-act"><button class="btn popb sm" type="button" data-open-log="${k}">log it ${ICON.plus}</button>${mine.length ? `<span class="cap">${starsSVG(mine[0].rating)} ${fmtDay(mine[0].date)}</span>` : ''}</div>
  </article>`;
}
/* the big card is earned: it's yours, or it's a credible title that matches what you typed */
function earnsTop(k, q) {
  const r = T[k] || {};
  if (mineSet().has(k)) return true;
  if (!q || S.person) return false;
  return matchOf(r, nrm(q)) >= 35 && credible(r);
}
function renderResults(keys, offline, q) {
  if (!keys.length) {
    topEl.innerHTML = `<div class="sx-empty"><p class="disp h3">nothing.</p><p class="cap">not even a straight-to-dvd sequel. try another spelling${filtersOn() ? ', or loosen a filter' : ''}?</p></div>`;
    lastTop = null;
    flip(grid, [], () => '');
    countEl.textContent = '';
    status.textContent = `no results for ${q || 'these filters'}`;
    return;
  }
  const top = keys[0];
  const big = earnsTop(top, q);
  const rest = big ? keys.slice(1) : keys;
  // no earned top card: clear the old one, and the first-search skeleton (it used to sit there as an empty slab)
  if (!big) { if (lastTop !== null || topEl.childElementCount) { topEl.innerHTML = ''; lastTop = null; } }
  else if (top !== lastTop) {
    topEl.innerHTML = topCard(top);
    settleImages(topEl);
    if (animOK()) { const c = topEl.firstElementChild; c.animate([{ transform: 'translateY(18px) rotate(-1.5deg) scale(.97)', opacity: 0.3 }, { transform: 'none', opacity: 1 }], { duration: 520, easing: SPRING }); }
    lastTop = top;
  }
  $$('.sk', grid).forEach((x) => x.remove());
  flip(grid, rest, (k) => `<div role="listitem" data-key="${k}">${posterCard(k, { sub: T[k] && T[k].y, flag: T[k] && T[k].type === 'tv' ? 'series' : '' })}</div>`);
  settleImages(grid);
  countEl.textContent = `${keys.length} ${keys.length === 1 ? 'match' : 'matches'}${offline || apiDown() ? ' · offline shelf (the archive is napping)' : ''}${desk() ? ' · ↵ open · ⌘↵ log · W want' : ''}`;
  status.textContent = `${keys.length} results${q ? ` for ${q}` : ''}${S.person ? ` with ${S.person.name}` : ''}. top result ${T[top].t}.`;
}

/* active filters are pop stickers you can peel off */
function syncStickers() {
  const st = [];
  if (S.person) st.push(['person', `${S.person.name.split(' ').pop().toLowerCase()}`]);
  if (S.decade) st.push(['decade', `${String(S.decade).slice(2)}s`]);
  if (S.genre) { const g = GENRE_CHIPS.find((x) => x.id === S.genre); st.push(['genre', g ? g.label : 'genre']); }
  const html = st.map(([f, l]) => `<button class="sx-stk" type="button" data-unf="${f}" aria-label="Remove filter: ${esc(l)}">${esc(l)} <span aria-hidden="true">×</span></button>`).join('');
  if (stkEl.innerHTML !== html) stkEl.innerHTML = html;
}
function unfilter(f, btn) {
  const go = () => {
    if (f === 'person') { S.person = null; personEl.innerHTML = ''; delete personEl.dataset.name; }
    if (f === 'decade') S.decade = null;
    if (f === 'genre') S.genre = null;
    syncChips();
    update();
    input.focus({ preventScroll: true });
  };
  if (btn && animOK()) btn.animate([{ transform: 'rotate(-3deg) scale(1)' }, { transform: 'rotate(-3deg) scale(0)' }], { duration: 160, easing: 'ease-in', fill: 'forwards' }).finished.then(go, go);
  else go();
}
function rowCue(row) {
  const over = row.scrollWidth > row.clientWidth + 2;
  row.classList.toggle('over', over);
  row.classList.toggle('at-end', !over || row.scrollLeft + row.clientWidth >= row.scrollWidth - 4);
}

/* ---------------- wiring ---------------- */
function wire() {
  input.addEventListener('input', () => { if (S.person) { S.person = null; delete personEl.dataset.name; } update(); });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { const f = focusables()[0]; if (f) { e.preventDefault(); f.focus(); } }
    if (e.key === 'Enter') {
      e.preventDefault();
      const q = input.value.trim();
      if (q) recent.add(q);
      if (S.keys && S.keys[0]) location.hash = filmHref(S.keys[0]);
    }
  });
  $('.clear', panel).addEventListener('click', () => { input.value = ''; S.person = null; update(); input.focus(); });
  $$('.sx-row', panel).forEach((row) => { row.addEventListener('scroll', () => rowCue(row), { passive: true }); requestAnimationFrame(() => rowCue(row)); });
  addEventListener('resize', () => $$('.sx-row', panel).forEach(rowCue));
  panel.addEventListener('click', (e) => {
    const chip = e.target.closest('[data-f]');
    if (chip) {
      const f = chip.dataset.f, v = chip.dataset.v;
      if (f === 'type') S.type = v;
      else if (f === 'diary') S.diary = !S.diary;
      syncChips();
      update();
      return;
    }
    const mf = e.target.closest('[data-menu-f]');
    if (mf) {
      const f = mf.dataset.menuF;
      const items = f === 'decade'
        ? DECADES.map((d) => ({ label: `${String(d).slice(2)}s${S.decade === d ? ' ✓' : ''}`, run: () => { S.decade = S.decade === d ? null : d; syncChips(); update(); } }))
        : GENRE_CHIPS.map((g) => ({ label: `${g.label}${S.genre === g.id ? ' ✓' : ''}`, run: () => { S.genre = S.genre === g.id ? null : g.id; syncChips(); update(); } }));
      openMenu(items, { at: mf, title: f === 'decade' ? 'which decade?' : 'what kind?' });
      return;
    }
    const un = e.target.closest('[data-unf]');
    if (un) { unfilter(un.dataset.unf, un); return; }
    const pr = e.target.closest('[data-person]');
    if (pr) {
      S.person = { name: pr.dataset.person, id: +pr.dataset.pid || null };
      personEl.innerHTML = '';
      announce(`showing films with ${S.person.name}`);
      update();
      return;
    }
    const mood = e.target.closest('[data-mood]');
    if (mood) { S.genre = +mood.dataset.mood; syncChips(); update(); return; }
    const rq = e.target.closest('[data-q]');
    if (rq) { input.value = rq.dataset.q; update(); input.focus(); return; }
    const rm = e.target.closest('[data-rm]');
    if (rm) { recent.remove(rm.dataset.rm); const chipEl = rm.closest('.rchip'); if (chipEl) chipEl.remove(); return; }
    const a = e.target.closest('a[href^="#/film/"]');
    if (a && S.q) recent.add(S.q);
  });
  $('.sx-scrim', ov).addEventListener('click', () => api.close());
  // results: arrows walk the grid; ↵ opens, ⌘↵ logs, W puts it on (or takes it off) your watchlist
  body.addEventListener('keydown', (e) => {
    const list = focusables();
    const i = list.indexOf(document.activeElement);
    if (i < 0) return;
    const k = document.activeElement.dataset.key || (document.activeElement.closest('[data-key]') || {}).dataset?.key;
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && k) { e.preventDefault(); location.hash = `#/log/${k.replace(':', '/')}`; return; }
    if (e.code === 'KeyW' && !e.metaKey && !e.ctrlKey && !e.altKey && k) {
      e.preventDefault();
      const t = (T[k] || { t: 'that' }).t.toLowerCase();
      const added = toggleWatch(k);
      toast(`${added ? '+' : '-'} want: ${t}`, { undo: () => toggleWatch(k), speak: `${added ? 'added' : 'removed'} ${t} ${added ? 'to' : 'from'} your watchlist` });
      return;
    }
    if (!['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp'].includes(e.key)) return;
    const cols = getComputedStyle(grid).gridTemplateColumns.split(' ').length || 3;
    const hasTop = !!$('.stc-link', topEl);
    let j = i;
    if (e.key === 'ArrowRight') j = i + 1;
    if (e.key === 'ArrowLeft') j = i - 1;
    if (e.key === 'ArrowDown') j = hasTop && i === 0 ? 1 : i + cols;
    if (e.key === 'ArrowUp') j = hasTop ? (i <= cols ? (i === 0 ? -1 : 0) : i - cols) : i - cols;
    e.preventDefault();
    if (j < 0) { input.focus(); return; }
    if (list[Math.min(j, list.length - 1)]) list[Math.min(j, list.length - 1)].focus();
  });
}
const focusables = () => (resEl.hidden ? [] : [$('.stc-link', topEl), ...$$('.pc', grid)].filter(Boolean));
function syncChips() {
  $$('[data-f]', panel).forEach((c) => {
    const f = c.dataset.f, v = c.dataset.v;
    c.setAttribute('aria-pressed', String(f === 'type' ? S.type === v : S.diary));
  });
  $$('[data-menu-f]', panel).forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.menuF === 'decade' ? !!S.decade : !!S.genre)));
}

/* ---------------- open / close ---------------- */
let closeT = 0;
export function open() {
  if (!built) shell();
  clearTimeout(closeT);
  // already open (e.g. the router catching up after ⌘K opened it directly): never re-select what's being typed
  if (isOpen()) { if (document.activeElement !== input) focus(); return; }
  opener = document.activeElement;
  ov.hidden = false;
  app.inert = true;
  if (!zeroEl.childElementCount) renderZero();
  void ov.offsetWidth;
  ov.classList.add('open');
  requestAnimationFrame(() => $$('.sx-row', panel).forEach(rowCue));
  // focus now, so keys typed straight after ⌘K land in the field instead of being dropped
  input.focus({ preventScroll: true }); input.select();
  setTimeout(() => { if (isOpen() && !panel.contains(document.activeElement)) input.focus({ preventScroll: true }); }, animOK() ? 60 : 0);
  announce('search open. type anything. escape closes.');
}
export function close(silent) {
  if (ov.hidden) return;
  ov.classList.remove('open');
  app.inert = false;
  const done = () => { ov.hidden = true; };
  if (!animOK()) done(); else closeT = setTimeout(done, 380);
  if (!silent || (opener && document.contains(opener))) { if (opener && opener.focus && document.contains(opener)) opener.focus({ preventScroll: true }); }
}
