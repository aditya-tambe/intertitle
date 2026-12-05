import { IMG, tmdb, norm, details, posterColor, hsl, DIARY_SEED, WATCH_SEED, MOODS } from './data.js';

/* ================= utilities ================= */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const icon = (id, cls = '') => `<svg class="ic ${cls}" aria-hidden="true"><use href="#i-${id}"/></svg>`;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const isDesk = () => matchMedia('(min-width: 1024px)').matches;
const isMac = /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent);
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const pad = (n) => String(n).padStart(2, '0');
const dObj = (iso) => new Date(`${iso}T12:00:00`);
const todayISO = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const daysAgo = (iso) => Math.round((dObj(todayISO()) - dObj(iso)) / 864e5);
const fmtDay = (iso) => `${dObj(iso).getDate()} ${MON[dObj(iso).getMonth()]}`;
const stars = (r) => (r ? '★'.repeat(Math.floor(r)) + (r % 1 ? '½' : '') : '');
const rt = (m) => (m ? (m >= 60 ? `${Math.floor(m / 60)}h ${pad(m % 60)}m` : `${m}m`) : '');
const fold = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const typeLabel = (t) => (t === 'tv' ? 'Series' : t === 'person' ? 'Person' : 'Film');
const filmHref = (it) => `#/film/${it.type}/${it.id}`;
const vibrate = (ms = 8) => { try { navigator.vibrate?.(ms); } catch { /* unsupported */ } };
const isTyping = (t) => t && (t.closest?.('input, textarea, [contenteditable="true"]'));
function isoWeek(d) { const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); const day = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - day); const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1)); return Math.ceil(((t - y0) / 864e5 + 1) / 7); }

/* ================= store ================= */
const KEY = 'it-c:store:v1';
const S = (() => {
  try { const v = JSON.parse(localStorage.getItem(KEY)); if (v && Array.isArray(v.diary)) return v; } catch { /* fresh */ }
  return { diary: DIARY_SEED.map((e, i) => ({ ...e, uid: `seed${i}` })), watch: WATCH_SEED.slice(), recents: ['kurosawa', 'wong kar-wai', 'severance'] };
})();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* quota */ } };
const diarySorted = () => S.diary.slice().sort((a, b) => b.date.localeCompare(a.date) || String(b.uid).localeCompare(String(a.uid)));
const entriesFor = (type, id) => diarySorted().filter((e) => e.type === type && e.id === Number(id));
const inDiary = (type, id) => S.diary.some((e) => e.type === type && e.id === Number(id));
const inWatch = (type, id) => S.watch.some((w) => w.type === type && w.id === Number(id));

const INFO = new Map(); // key -> normalised details
const HINT = new Map(); // key -> light list item, for instant film page paint
async function load(type, id) {
  const k = `${type}:${id}`;
  if (INFO.has(k)) return INFO.get(k);
  const d = await details(type, id);
  INFO.set(k, d);
  return d;
}
let ready = null;
function ensureAll() {
  const all = [...S.diary, ...S.watch].map((e) => load(e.type, e.id).catch(() => null));
  return Promise.all(all);
}
function hintFor(type, id) { const k = `${type}:${id}`; return INFO.get(k) || HINT.get(k) || null; }

const GENRES = new Map();
const TV_GENRE_ALIAS = { 878: [10765], 14: [10765], 28: [10759], 12: [10759], 10752: [10768] };
let movieGenres = [];
async function loadGenres() {
  try {
    const [m, t] = await Promise.all([tmdb('genre/movie/list'), tmdb('genre/tv/list')]);
    movieGenres = m.genres;
    [...m.genres, ...t.genres].forEach((g) => GENRES.set(g.id, g.name));
  } catch { /* chips degrade to mood list */ }
}

/* ================= ambient glow ================= */
function setGlow(c) {
  if (!c) return;
  const r = document.documentElement.style;
  r.setProperty('--glow', hsl(c.h, c.s, c.l));
  r.setProperty('--glow2', hsl((c.h + 35) % 360, c.s * 0.7, c.l * 0.55));
}
function glowFrom(path, tok) { return posterColor(path).then((c) => { if (tok === undefined || tok === routeToken) setGlow(c); return c; }); }
function tintEl(node, path, prop = '--c') { posterColor(path).then((c) => { if (c) node.style.setProperty(prop, hsl(c.h, c.s, c.l)); }); }

/* ================= toast ================= */
let toastT;
function toast(html, action) {
  const t = $('#toast');
  t.innerHTML = `<span>${html}</span>${action ? `<button type="button">${esc(action.label)}</button>` : ''}`;
  if (action) t.querySelector('button').onclick = () => { action.fn(); hideToast(); };
  t.classList.add('show');
  clearTimeout(toastT);
  toastT = setTimeout(hideToast, 4200);
}
function hideToast() { $('#toast').classList.remove('show'); }

/* ================= data actions ================= */
let refresh = () => {}; // set by the active screen
function changed() { save(); renderRail(); try { refresh(); } catch (e) { console.warn(e); } palette?.softRefresh(); }

function toggleWatch(it) {
  const i = S.watch.findIndex((w) => w.type === it.type && w.id === Number(it.id));
  if (i >= 0) {
    const [old] = S.watch.splice(i, 1);
    toast(`Removed <b>${esc(it.title)}</b> from watchlist`, { label: 'Undo', fn: () => { S.watch.splice(i, 0, old); changed(); } });
  } else {
    S.watch.unshift({ type: it.type, id: Number(it.id), added: todayISO() });
    load(it.type, it.id).catch(() => {});
    toast(`<b>${esc(it.title)}</b> is on your watchlist`);
  }
  vibrate(6);
  changed();
}

async function addEntry(it, { rating = 0, liked = false, rewatch = false, review = '', date = todayISO() } = {}) {
  const e = { uid: `u${Date.now().toString(36)}`, type: it.type, id: Number(it.id), date, rating, liked, rewatch, review };
  try { await load(it.type, it.id); } catch { /* still log with hint */ }
  S.diary.push(e);
  const wi = S.watch.findIndex((w) => w.type === e.type && w.id === e.id);
  const wOld = wi >= 0 ? S.watch.splice(wi, 1)[0] : null;
  changed();
  toast(`Logged <b>${esc(it.title)}</b> ${rating ? `<span class="stars">${stars(rating)}</span>` : ''}`, {
    label: 'Undo', fn: () => { S.diary = S.diary.filter((x) => x.uid !== e.uid); if (wOld) S.watch.splice(wi, 0, wOld); changed(); },
  });
  vibrate([6, 30, 10]);
}

/* ================= router ================= */
let routeToken = 0;
let current = null;
let firstPaint = true;
const scrollMem = new Map();

function parse() {
  const raw = location.hash.replace(/^#/, '') || '/today';
  const [path, qs] = raw.split('?');
  const parts = path.split('/').filter(Boolean);
  const q = new URLSearchParams(qs || '');
  const p = { name: parts[0] || 'today', q, raw };
  if (p.name === 'movie' || p.name === 'tv') { p.type = p.name; p.id = parts[1]; p.name = 'film'; }
  else if (p.name === 'film') {
    if (parts[1] === 'movie' || parts[1] === 'tv') { p.type = parts[1]; p.id = parts[2]; }
    else { p.type = q.get('type') === 'tv' ? 'tv' : 'movie'; p.id = parts[1] || q.get('id'); }
  }
  if (!['today', 'search', 'diary', 'watchlist', 'film'].includes(p.name)) p.name = 'today';
  return p;
}

function go(hash, { replace = false, src = null, before = null, kind = null } = {}) {
  hash = hash.replace(/^#/, '');
  if (`#${hash}` === location.hash) { before?.(); if (!replace) return; }
  scrollMem.set(current?.raw, scrollY);
  const d = (history.state?.d || 0) + (replace ? 0 : 1);
  history[replace ? 'replaceState' : 'pushState']({ d }, '', `#${hash}`);
  route({ src, before, kind });
}

function route({ src = null, before = null, kind = null, pop = false } = {}) {
  const p = parse();
  if (current && p.raw === current.raw) { before?.(); return; }
  const prev = current;
  current = p;
  routeToken++;
  const vt = kind || (p.name === 'film' && prev?.name === 'film' ? 'frame' : src && p.name === 'film' ? 'morph' : 'fade');
  const update = () => {
    before?.();
    render(p);
    window.scrollTo(0, pop && scrollMem.has(p.raw) ? scrollMem.get(p.raw) : 0);
  };
  transition(vt, update, src);
}

function transition(kind, update, src) {
  if (firstPaint || reduced.matches) { firstPaint = false; update(); return; }
  if (document.startViewTransition && !document.hidden) {
    const root = document.documentElement;
    root.dataset.vt = kind;
    if (src && kind === 'morph') src.style.viewTransitionName = 'poster-hero';
    let ran = false;
    const run = () => { if (ran) return; ran = true; if (src) src.style.viewTransitionName = ''; update(); };
    const t = document.startViewTransition(run);
    const done = () => { if (root.dataset.vt === kind) delete root.dataset.vt; };
    t.finished.then(done, done);
    t.ready.catch(() => {});
    t.updateCallbackDone.catch((e) => console.warn(e));
    // Watchdog: if the page isn't producing frames (background/occluded), never leave navigation hanging.
    setTimeout(() => { if (!ran) { try { t.skipTransition(); } catch { /* already done */ } setTimeout(run, 30); } }, 450);
    return;
  }
  update();
  const frames = kind === 'frame'
    ? [{ transform: 'translateY(48px)', opacity: 0, filter: 'brightness(1.8)' }, { transform: 'none', opacity: 1, filter: 'none' }]
    : [{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }];
  $('#view').animate(frames, { duration: 420, easing: 'cubic-bezier(.16,1,.3,1)' });
}

function render(p) {
  const v = $('#view');
  hidePreview();
  refresh = () => {};
  v.replaceChildren();
  document.body.dataset.screen = p.name;
  $('.topbar').classList.toggle('hide', p.name === 'search' || p.name === 'film');
  $$('[data-tab]').forEach((a) => (a.dataset.tab === p.name ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  ({ today: renderToday, search: renderSearchPage, diary: renderDiary, watchlist: renderWatch, film: renderFilm })[p.name](v, p);
  if (p.name !== 'film') document.title = `${p.name[0].toUpperCase()}${p.name.slice(1)} · Intertitle`;
}

/* ================= shared bits ================= */
function posterImg(path, title, size = 'w342', extra = '') {
  return path
    ? `<img src="${IMG(size, path)}" alt="${esc(title)} poster" loading="lazy" decoding="async" ${extra}>`
    : `<span class="sr">${esc(title)}</span>`;
}

function skeletonRows(n = 6) {
  return Array.from({ length: n }, () => `<li class="row" aria-hidden="true"><div class="sk" style="height:30px;width:30px;border-radius:6px"></div><div class="sk" style="height:42px;width:30px;border-radius:3px"></div><div><div class="sk" style="height:12px;width:55%"></div><div class="sk" style="height:10px;width:32%;margin-top:7px"></div></div><div class="sk" style="height:10px;width:44px"></div></li>`).join('');
}

function diaryRow(e, i, { compact = false } = {}) {
  const it = INFO.get(`${e.type}:${e.id}`) || { title: '…', type: e.type, id: e.id };
  const d = dObj(e.date);
  const sub = e.review ? `<q>${esc(e.review)}</q>` : esc([typeLabel(e.type), it.director].filter(Boolean).join(' · '));
  return `<li><a class="row rise" style="--i:${Math.min(i, 14)}" href="${filmHref(it)}" data-key="${e.type}:${e.id}" data-uid="${e.uid}" data-preview>
    <div class="row-day"><b>${d.getDate()}</b>${compact ? MON[d.getMonth()] : DOW[d.getDay()]}</div>
    <div class="row-poster" data-morph>${posterImg(it.poster, it.title, 'w92')}</div>
    <div class="row-main"><div class="row-title">${esc(it.title)}<span class="yr">${it.year || ''}</span></div><div class="row-sub">${sub}</div></div>
    <div class="row-end"><span class="stars" aria-label="${e.rating} stars">${stars(e.rating)}</span>${e.liked ? `<span class="liked" title="Liked">${icon('heart', 'fill')}</span>` : ''}${e.rewatch ? `<span title="Rewatch">${icon('rewatch')}</span>` : ''}</div>
  </a></li>`;
}

function countUp(node, to, dec = 0) {
  if (reduced.matches) { node.textContent = to.toFixed(dec); return; }
  const t0 = performance.now(); const dur = 1200;
  const step = (t) => {
    const k = Math.min(1, (t - t0) / dur); const e = 1 - Math.pow(2, -10 * k);
    node.textContent = (to * e).toFixed(dec);
    if (k < 1) requestAnimationFrame(step); else node.textContent = to.toFixed(dec);
  };
  requestAnimationFrame(step);
}

/* drag-to-scroll with momentum for mouse users */
function dragScroll(strip) {
  let s = null; let raf = 0;
  strip.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    cancelAnimationFrame(raf);
    s = { x: e.clientX, sl: strip.scrollLeft, moved: false, lx: e.clientX, lt: performance.now(), v: 0, id: e.pointerId };
  });
  strip.addEventListener('pointermove', (e) => {
    if (!s) return;
    const dx = e.clientX - s.x;
    if (!s.moved && Math.abs(dx) > 5) { s.moved = true; strip.classList.add('dragging'); strip.setPointerCapture(s.id); }
    if (!s.moved) return;
    strip.scrollLeft = s.sl - dx;
    const now = performance.now();
    s.v = 0.8 * ((e.clientX - s.lx) / Math.max(1, now - s.lt)) + 0.2 * s.v;
    s.lx = e.clientX; s.lt = now;
  });
  const end = () => {
    if (!s) return;
    const st = s; s = null;
    if (!st.moved) return;
    strip.addEventListener('click', (ev) => { ev.preventDefault(); ev.stopPropagation(); }, { capture: true, once: true });
    let v = st.v * 16;
    const tick = () => {
      strip.scrollLeft -= v; v *= 0.94;
      if (Math.abs(v) > 0.3 && !reduced.matches) raf = requestAnimationFrame(tick);
      else strip.classList.remove('dragging');
    };
    raf = requestAnimationFrame(tick);
  };
  strip.addEventListener('pointerup', end);
  strip.addEventListener('pointercancel', end);
}

/* ================= TODAY ================= */
let tonightOffset = 0;
function renderToday(v) {
  const tok = routeToken;
  const now = new Date();
  const wrap = el(`<div class="today-grid">
    <div class="today-main">
      <div class="dateline rise"><span class="eyebrow">${DOW[now.getDay()]} · ${now.getDate()} ${MON[now.getMonth()]}</span><span class="eyebrow">Reel ${isoWeek(now)} · ${now.getFullYear()}</span></div>
      <section class="tonight" aria-label="Tonight's pick" aria-busy="true"><div class="sk" style="position:absolute;inset:0;border-radius:0"></div></section>
      <section class="sec" aria-labelledby="wk"><div class="sec-head"><h2 class="sec-title" id="wk">This week <i>on the reel</i></h2><a class="sec-link" href="#/diary">Diary →</a></div></section>
      <div class="strip-wrap"><div class="strip" role="list" aria-label="Recent watches"></div></div>
    </div>
    <aside class="today-side">
      <section class="sec stats-sec"><div class="sec-head"><h2 class="sec-title stats-title">This month</h2></div><div class="stats"></div></section>
      <section class="sec"><div class="sec-head"><h2 class="sec-title">Up <i>next</i></h2><a class="sec-link" href="#/watchlist">Watchlist →</a></div><ul class="rows upnext" data-nav>${skeletonRows(3)}</ul></section>
    </aside>
  </div>`);
  v.append(wrap);
  const strip = $('.strip', wrap);
  strip.innerHTML = Array.from({ length: 6 }, () => '<div class="frame"><div class="frame-img sk"></div><div class="sk" style="height:9px;width:60%"></div></div>').join('');
  dragScroll(strip);

  const fillStrip = () => {
    const list = diarySorted().slice(0, 12);
    strip.innerHTML = list.map((e, i) => {
      const it = INFO.get(`${e.type}:${e.id}`) || { title: '…', poster: null, type: e.type, id: e.id };
      const label = daysAgo(e.date) < 7 ? DOW[dObj(e.date).getDay()] : fmtDay(e.date);
      return `<a class="frame rise" role="listitem" style="--i:${i}" href="${filmHref(it)}" data-key="${e.type}:${e.id}" aria-label="${esc(it.title)}, ${label}, ${e.rating} stars">
        <div class="frame-img" data-morph><span class="frame-no">${pad(i + 1)}A</span>${posterImg(it.poster, it.title, 'w342', 'draggable="false"')}</div>
        <div class="frame-cap"><span>${label}</span><span class="stars">${stars(e.rating)}</span></div></a>`;
    }).join('') || '<p class="empty">Nothing logged yet. Your week will show up here.</p>';
    $$('.frame', strip).forEach((f) => { const it = INFO.get(f.dataset.key); if (it) tintEl(f, it.poster); });
  };

  const fillStats = () => {
    const sorted = diarySorted();
    if (!sorted.length) { $('.stats', wrap).innerHTML = '<p class="empty" style="grid-column:1/-1">Log a film to start your stats.</p>'; return; }
    const ref = sorted[0].date.slice(0, 7);
    const m = sorted.filter((e) => e.date.startsWith(ref));
    $('.stats-title', wrap).innerHTML = `${MONTH[Number(ref.slice(5)) - 1]} <i>so far</i>`;
    const mins = m.reduce((a, e) => a + (INFO.get(`${e.type}:${e.id}`)?.runtime || 0), 0);
    const rated = m.filter((e) => e.rating);
    const avg = rated.length ? rated.reduce((a, e) => a + e.rating, 0) / rated.length : 0;
    const weeks = Array.from({ length: 10 }, (_, w) => sorted.filter((e) => { const d = daysAgo(e.date); return d >= (9 - w) * 7 && d < (10 - w) * 7; }).length);
    const maxW = Math.max(1, ...weeks);
    $('.stats', wrap).innerHTML = `
      <div class="stat"><span class="eyebrow">Logged</span><span class="stat-num" data-to="${m.length}">0</span></div>
      <div class="stat"><span class="eyebrow">Hours</span><span class="stat-num"><span data-to="${(mins / 60).toFixed(1)}" data-dec="1">0</span></span></div>
      <div class="stat"><span class="eyebrow">Avg rating</span><span class="stat-num"><span data-to="${avg.toFixed(1)}" data-dec="1">0</span><small>/5</small></span></div>
      <div class="stat"><span class="eyebrow">10-week pulse</span><div class="spark" aria-label="Watches per week, last 10 weeks: ${weeks.join(', ')}">${weeks.map((n, i) => `<i class="${i === 9 ? 'hi' : ''}" style="--i:${i};height:${Math.max(8, (n / maxW) * 100)}%"></i>`).join('')}</div></div>`;
    const io = new IntersectionObserver((ents) => ents.forEach((en) => {
      if (!en.isIntersecting) return; io.unobserve(en.target);
      countUp(en.target, Number(en.target.dataset.to), Number(en.target.dataset.dec || 0));
    }));
    $$('[data-to]', wrap).forEach((n) => io.observe(n));
  };

  const fillUpNext = () => {
    const pick = tonightPick();
    const list = S.watch.filter((w) => !pick || w.id !== pick.id).slice(0, 4);
    $('.upnext', wrap).innerHTML = list.length ? list.map((w, i) => watchRow(w, i)).join('') : '<li class="empty">Your watchlist is empty. Search and tap the bookmark to add.</li>';
  };

  ready.then(() => {
    if (tok !== routeToken) return;
    renderTonight($('.tonight', wrap), tok);
    fillStrip(); fillStats(); fillUpNext();
  });
  refresh = () => { fillStrip(); fillStats(); fillUpNext(); };
}

function tonightPick() {
  if (!S.watch.length) return null;
  const now = new Date();
  const doy = Math.floor((now - new Date(now.getFullYear(), 0, 0)) / 864e5);
  return S.watch[(doy + tonightOffset) % S.watch.length];
}

async function renderTonight(box, tok) {
  let pick = tonightPick();
  let fromWatch = true;
  try {
    if (!pick) {
      const tr = await tmdb('trending/movie/week');
      const t = tr.results[0]; pick = { type: 'movie', id: t.id }; fromWatch = false;
    }
    const it = await details(pick.type, pick.id, { full: true });
    if (tok !== routeToken) return;
    HINT.set(it.key, it);
    const vids = it.raw.videos?.results || [];
    const tr = vids.find((x) => x.site === 'YouTube' && x.type === 'Trailer' && x.official) || vids.find((x) => x.site === 'YouTube' && x.type === 'Trailer') || vids.find((x) => x.site === 'YouTube');
    const now = new Date(); const start = new Date(now);
    if (now.getHours() < 21) start.setHours(21, 0, 0, 0); else start.setMinutes(now.getMinutes() < 30 ? 30 : 60, 0, 0);
    const end = new Date(start.getTime() + (it.runtime || 110) * 60000);
    const clock = (d) => d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    const why = it.type === 'tv'
      ? `<b>${fromWatch ? 'From your watchlist.' : 'Trending this week.'}</b> ${it.seasons || 1} season${it.seasons > 1 ? 's' : ''} · episode one is ${it.runtime || 50} minutes. Start at ${clock(start)}.`
      : `<b>${fromWatch ? `On your watchlist since ${fmtDay(pick.added)}.` : 'Trending this week.'}</b> Start at ${clock(start)}, credits by ${clock(end)}.`;
    const backdrop = it.backdrop || it.poster;
    box.removeAttribute('aria-busy');
    box.innerHTML = `
      ${backdrop ? `<img class="tonight-img" src="${IMG(isDesk() ? 'w1280' : 'w780', backdrop)}" alt="" decoding="async">` : ''}
      <div class="beam"></div><div class="shade"></div><div class="flick"></div>
      <div class="tonight-body">
        <span class="eyebrow tonight-tag">Tonight</span>
        <a href="${filmHref(it)}"><h1 class="tonight-title">${esc(it.title)}</h1></a>
        <div class="tonight-meta mono">${[it.year, rt(it.runtime), it.director].filter(Boolean).map(esc).join('  ·  ')}</div>
        <p class="tonight-why">${why}</p>
        <div class="tonight-actions">
          <button class="btn btn-lamp" type="button" data-act="log">${icon('plus')}Log it</button>
          ${tr ? `<a class="btn btn-ghost" href="https://www.youtube.com/watch?v=${esc(tr.key)}" target="_blank" rel="noopener">${icon('play', 'fill')}Trailer</a>` : ''}
          <button class="icon-btn btn-ghost" type="button" data-act="shuffle" aria-label="Advance to another pick" title="Next frame">${icon('shuffle')}</button>
        </div>
      </div>`;
    glowFrom(it.poster, tok);
    $('[data-act="log"]', box).onclick = () => openLog(it);
    $('[data-act="shuffle"]', box).onclick = () => {
      vibrate(6);
      if (reduced.matches) { tonightOffset++; renderTonight(box, tok); return; }
      box.classList.add('advance');
      setTimeout(() => { tonightOffset++; box.classList.remove('advance', 'lit'); renderTonight(box, tok); }, 280);
    };
    const img = $('.tonight-img', box);
    const lit = () => { if (tok === routeToken) setTimeout(() => box.classList.add('lit'), 16); };
    if (img) { img.decode().then(lit, lit); setTimeout(lit, 1600); } else lit();
  } catch (err) {
    if (tok !== routeToken) return;
    box.innerHTML = `<div class="err" style="margin:0;position:absolute;inset:0;display:grid;place-content:center;border:0"><h3>The projector jammed.</h3><p>Couldn’t load tonight’s pick.</p><button class="btn btn-ghost" type="button">Try again</button></div>`;
    $('button', box).onclick = () => renderTonight(box, tok);
  }
}

/* ================= DIARY / WATCHLIST ================= */
function seg(name) {
  return `<nav class="seg" aria-label="Library"><a href="#/diary" ${name === 'diary' ? 'aria-current="page"' : ''}>Diary</a><a href="#/watchlist" ${name === 'watchlist' ? 'aria-current="page"' : ''}>Watchlist</a></nav>`;
}
function listHead(name, count) {
  return `<header class="page-head rise">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:12px">${seg(name)}<div class="kbd-hint"><span><kbd class="kbd sm">J</kbd> <kbd class="kbd sm">K</kbd> move</span><span><kbd class="kbd sm">↵</kbd> open</span><span><kbd class="kbd sm">L</kbd> log</span></div></div>
    <h1 class="page-title">${name === 'diary' ? 'Diary' : 'Watchlist'} <i class="count">${count}</i></h1></header>`;
}

function renderDiary(v) {
  const tok = routeToken;
  v.append(el(`<div class="diary-wrap">${listHead('diary', '')}<div class="diary-body"><ul class="rows" data-nav>${skeletonRows(8)}</ul></div></div>`));
  const fill = () => {
    const list = diarySorted();
    $('.count', v).textContent = list.length;
    const body = $('.diary-body', v);
    if (!list.length) { body.innerHTML = `<div class="empty"><h4>An empty reel.</h4><p>Everything you log lands here, newest first.</p><button class="btn btn-lamp" type="button" data-open-cmd>${icon('search')}Find something to log</button></div>`; return; }
    const groups = new Map();
    list.forEach((e) => { const k = e.date.slice(0, 7); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(e); });
    let i = 0;
    body.innerHTML = `<div data-nav>${[...groups].map(([k, es]) => {
      const rated = es.filter((e) => e.rating); const avg = rated.length ? rated.reduce((a, e) => a + e.rating, 0) / rated.length : 0;
      return `<section><div class="month-head"><h3>${MONTH[Number(k.slice(5)) - 1]} <i style="color:var(--text-3)">${k.slice(0, 4)}</i></h3><span class="eyebrow">${es.length} logged · avg ${avg.toFixed(1)}</span></div><ul class="rows rows-dense">${es.map((e) => diaryRow(e, i++)).join('')}</ul></section>`;
    }).join('')}</div>`;
  };
  ready.then(() => { if (tok === routeToken) fill(); });
  refresh = fill;
}

function watchRow(w, i) {
  const it = INFO.get(`${w.type}:${w.id}`) || { title: '…', type: w.type, id: w.id };
  return `<li class="row rise" style="--i:${Math.min(i, 14)};grid-template-columns:30px minmax(0,1fr) auto" data-key="${w.type}:${w.id}" data-href="${filmHref(it)}" data-preview>
    <div class="row-poster" data-morph>${posterImg(it.poster, it.title, 'w92')}</div>
    <a class="row-main" href="${filmHref(it)}"><div class="row-title">${esc(it.title)}<span class="yr">${it.year || ''}</span></div><div class="row-sub">${esc([it.director, rt(it.runtime), `added ${fmtDay(w.added)}`].filter(Boolean).join(' · '))}</div></a>
    <div class="ract"><button type="button" data-act="log" aria-label="Log ${esc(it.title)}" title="Log">${icon('plus')}</button><button type="button" data-act="watch" aria-label="Remove ${esc(it.title)} from watchlist" title="Remove">${icon('check')}</button></div>
  </li>`;
}

function renderWatch(v) {
  const tok = routeToken;
  v.append(el(`<div class="diary-wrap">${listHead('watchlist', '')}<div class="watch-body"><ul class="rows" data-nav>${skeletonRows(6)}</ul></div></div>`));
  const fill = () => {
    $('.count', v).textContent = S.watch.length;
    const body = $('.watch-body', v);
    body.innerHTML = S.watch.length
      ? `<ul class="rows rows-dense" data-nav>${S.watch.map((w, i) => watchRow(w, i)).join('')}</ul>`
      : `<div class="empty"><h4>Nothing queued.</h4><p>Search for a film and tap the bookmark to save it for later.</p><button class="btn btn-lamp" type="button" data-open-cmd>${icon('search')}Search</button></div>`;
  };
  ready.then(() => { if (tok === routeToken) fill(); });
  refresh = fill;
}

// row-level action buttons (watchlist + search rows share data-act)
document.addEventListener('click', (e) => {
  const b = e.target.closest('.ract button[data-act]');
  if (!b || b.closest('.cmd-panel, .search-page')) return; // search handles its own
  e.preventDefault(); e.stopPropagation();
  const row = b.closest('[data-key]'); const [type, id] = row.dataset.key.split(':');
  const it = hintFor(type, id) || { type, id: Number(id), title: 'this title' };
  if (b.dataset.act === 'log') openLog(it); else toggleWatch(it);
});

/* ================= SEARCH ================= */
const SLASH = [
  { cmd: '/log', fill: '/log ', desc: 'Log a film or show to your diary' },
  { cmd: '/rate', fill: '/rate 4 ', desc: 'Rate and log in one go — /rate 4.5 ugetsu' },
  { cmd: '/watch', fill: '/watch ', desc: 'Add to your watchlist' },
  { cmd: '/diary', fill: '/diary ', desc: 'Search only what you have logged' },
  { cmd: '/films', fill: '/films ', desc: 'Only films' },
  { cmd: '/shows', fill: '/shows ', desc: 'Only series' },
  { cmd: '/people', fill: '/people ', desc: 'Only people' },
  { cmd: '/today', go: '/today', desc: 'Jump to Today' },
  { cmd: '/watchlist', go: '/watchlist', desc: 'Jump to your watchlist' },
];
const clampR = (n) => Math.max(0.5, Math.min(5, Math.round(n * 2) / 2));
function parseCmd(raw) {
  let s = raw.replace(/^\s+/, '');
  const out = { verb: null, rating: null, scope: null, query: s.trim(), slashOnly: false, partial: '' };
  if (/^\/[a-z]*$/i.test(s)) { out.slashOnly = true; out.partial = s.slice(1).toLowerCase(); out.query = ''; return out; }
  const m = s.match(/^(\/)?(log|watch|rate|diary|films|shows|people)\s+(.*)$/i);
  if (m && (m[1] || /^(log|watch|rate)$/i.test(m[2]))) {
    const v = m[2].toLowerCase(); s = m[3];
    if (['diary', 'films', 'shows', 'people'].includes(v)) out.scope = v; else out.verb = v;
    if (v === 'rate') { const r = s.match(/^(\d(?:\.5)?)\b\s*(.*)$/); if (r) { out.rating = clampR(+r[1]); s = r[2]; } }
  }
  const t = s.match(/^(.*?)\s+(?:rate\s*|★\s*)(\d(?:\.5)?)\s*$/i);
  if (t && t[1]) { out.verb = out.verb && out.verb !== 'rate' ? out.verb : 'rate'; out.rating = clampR(+t[2]); s = t[1]; }
  out.query = s.trim();
  return out;
}
const DECADES = [[2020, '2020s'], [2010, '2010s'], [2000, '2000s'], [1990, '1990s'], [1980, '1980s'], [1970, '1970s'], [1960, '1960s'], [1950, '1950s'], [0, 'Before 1950']];

let searchSeq = 0;
class Search {
  constructor(host, mode) {
    this.host = host; this.mode = mode; this.uid = `s${++searchSeq}`;
    this.f = { type: 'all', decade: null, genre: null, mine: false };
    this.q = ''; this.P = parseCmd(''); this.seq = 0; this.shown = 0; this.inflight = []; this.timer = 0;
    this.state = 'zero'; this.nav = []; this.active = -1; this.items = new Map(); this.slashActive = 0;
    const palette = mode === 'palette';
    host.innerHTML = `
      <div class="cmd-top">
        <div class="sfield">
          ${icon('search')}
          <span class="verb" hidden></span>
          <input type="search" enterkeyhint="search" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false"
            placeholder="${palette ? 'Search or type / for commands' : 'Films, shows, people, your diary'}" aria-label="Search films, shows, people and your diary"
            role="combobox" aria-expanded="true" aria-controls="${this.uid}-res" aria-autocomplete="list">
          <button class="icon-btn clear" type="button" aria-label="Clear search" hidden>${icon('close')}</button>
          <span class="busy" aria-hidden="true"></span>
        </div>
        ${palette ? '<button class="btn cmd-close" type="button" data-close-cmd>Cancel</button>' : ''}
      </div>
      <div class="chips" role="toolbar" aria-label="Filters">
        <button class="chip" type="button" data-f="movie" aria-pressed="false">${icon('film')}Films</button>
        <button class="chip" type="button" data-f="tv" aria-pressed="false">${icon('tv')}Shows</button>
        <button class="chip" type="button" data-f="person" aria-pressed="false">${icon('person')}People</button>
        <button class="chip" type="button" data-f="decade" aria-haspopup="menu"><span>Decade</span>${icon('down')}</button>
        <button class="chip" type="button" data-f="genre" aria-haspopup="menu"><span>Genre</span>${icon('down')}</button>
        <button class="chip" type="button" data-f="mine" aria-pressed="false">${icon('diary')}On my diary</button>
        <button class="chip" type="button" data-f="reset" hidden>${icon('close')}Clear</button>
      </div>
      <div class="${palette ? 'cmd-body' : 'sbody-wrap'}"><div class="sbody" id="${this.uid}-res" role="listbox" aria-label="Results"></div></div>
      ${palette ? `<div class="cmd-foot mono"><span><kbd class="kbd sm">↑</kbd><kbd class="kbd sm">↓</kbd> move</span><span><kbd class="kbd sm">↵</kbd> open</span><span><kbd class="kbd sm">${isMac ? '⌘' : 'Ctrl'}↵</kbd> log</span><span><kbd class="kbd sm">${isMac ? '⌥' : 'Alt'}↵</kbd> watchlist</span><span><kbd class="kbd sm">/</kbd> commands</span><span style="margin-left:auto"><kbd class="kbd sm">esc</kbd> close</span></div>` : ''}`;
    this.field = $('.sfield', host); this.input = $('input', host); this.body = $('.sbody', host);
    this.verbEl = $('.verb', host); this.clearBtn = $('.clear', host);
    this.input.addEventListener('input', () => this.onInput());
    this.input.addEventListener('keydown', (e) => this.onKey(e));
    this.clearBtn.onclick = () => { this.set(''); this.input.focus(); };
    $('.chips', host).addEventListener('click', (e) => this.onChip(e));
    this.body.addEventListener('click', (e) => this.onClick(e));
    this.body.addEventListener('mousemove', (e) => {
      const n = e.target.closest('[data-nav-i]'); if (n && Number(n.dataset.navI) !== this.active) this.setActive(Number(n.dataset.navI), false);
    });
  }

  focus() { this.input.focus({ preventScroll: true }); }
  set(q) { this.input.value = q; this.onInput(true); }
  reset() {
    this.f = { type: 'all', decade: null, genre: null, mine: false };
    this.input.value = ''; this.q = ''; this.P = parseCmd(''); this.syncChips(); this.verb(); this.clearBtn.hidden = true;
    this.abort(); this.renderZero();
  }
  softRefresh() { if (this.state === 'results') this.run(); else if (this.state === 'zero' && this.host.isConnected) this.renderZero(); }
  abort() {
    clearTimeout(this.timer);
    (this.inflight || []).forEach((f) => f.ctrl.abort());
    this.inflight = []; this.shown = ++this.seq;
    this.field.classList.remove('loading');
  }

  eff() {
    const F = { ...this.f };
    if (this.P.scope === 'diary') F.mine = true;
    if (this.P.scope === 'films') F.type = 'movie';
    if (this.P.scope === 'shows') F.type = 'tv';
    if (this.P.scope === 'people') F.type = 'person';
    return F;
  }
  syncChips() {
    const F = this.eff(); const c = (k) => $(`[data-f="${k}"]`, this.host);
    ['movie', 'tv', 'person'].forEach((t) => c(t).setAttribute('aria-pressed', String(F.type === t)));
    c('mine').setAttribute('aria-pressed', String(!!F.mine));
    const dec = DECADES.find(([d]) => d === F.decade);
    $('span', c('decade')).textContent = F.decade != null && dec ? dec[1] : 'Decade';
    c('decade').classList.toggle('set', F.decade != null);
    $('span', c('genre')).textContent = F.genre ? GENRES.get(F.genre) || 'Genre' : 'Genre';
    c('genre').classList.toggle('set', !!F.genre);
    c('reset').hidden = !(this.f.type !== 'all' || this.f.decade != null || this.f.genre || this.f.mine);
  }
  verb() {
    const P = this.P; const v = this.verbEl;
    const label = P.verb === 'log' ? (P.rating ? `Log · ${stars(P.rating)}` : 'Log') : P.verb === 'watch' ? 'Watchlist' : P.verb === 'rate' ? (P.rating ? `Rate ${stars(P.rating)}` : 'Rate') : P.scope ? `in ${P.scope}` : '';
    if (label !== v.textContent) { v.textContent = label; v.hidden = !label; if (label) { v.style.animation = 'none'; void v.offsetWidth; v.style.animation = ''; } }
  }

  onInput(immediate = false) {
    this.q = this.input.value;
    this.P = parseCmd(this.q);
    this.clearBtn.hidden = !this.q;
    this.verb(); this.syncChips();
    if (this.mode === 'page') {
      history.replaceState(history.state, '', `#/search${this.q ? `?q=${encodeURIComponent(this.q)}` : ''}`);
      if (current) current.raw = location.hash.replace(/^#/, '');
    }
    if (this.P.slashOnly) { this.abort(); this.renderSlash(); return; }
    clearTimeout(this.timer);
    if (immediate) this.run(); else this.timer = setTimeout(() => this.run(), 120);
  }

  onKey(e) {
    const mod = e.metaKey || e.ctrlKey;
    if (e.key === 'ArrowDown' || (e.ctrlKey && e.key === 'j') || (e.ctrlKey && e.key === 'n')) { e.preventDefault(); this.move(1); return; }
    if (e.key === 'ArrowUp' || (e.ctrlKey && e.key === 'k') || (e.ctrlKey && e.key === 'p')) { e.preventDefault(); this.move(-1); return; }
    if (e.key === 'Escape') {
      if (this.input.value) { e.preventDefault(); e.stopPropagation(); this.set(''); }
      return; // bubble to close overlay
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      if (this.state === 'slash') { const s = this.slashList()[this.active]; if (s) this.pickSlash(s); return; }
      const it = this.nav[this.active]?.item;
      if (!it) { this.run(); return; }
      this.remember();
      if (e.altKey) return this.act(it, 'watch', this.nav[this.active].node);
      if (mod) return this.act(it, this.P.rating ? 'rate' : 'log', this.nav[this.active].node);
      return this.act(it, this.P.verb || 'open', this.nav[this.active].node);
    }
  }

  remember() {
    const q = this.P.query; if (q.length < 2) return;
    S.recents = [q, ...S.recents.filter((r) => fold(r) !== fold(q))].slice(0, 8); save();
  }

  act(it, verb, node) {
    if (it.type === 'person') {
      const kf = it.knownFor?.find((k) => k.type !== 'person');
      if (kf) this.open(kf, node); else this.set(it.title);
      return;
    }
    if (verb === 'watch') { toggleWatch(it); this.refreshMarks(); return; }
    if ((verb === 'rate' || verb === 'log') && this.P.rating) { addEntry(it, { rating: this.P.rating }); this.refreshMarks(); return; }
    if (verb === 'rate' || verb === 'log') { openLog(it); return; }
    this.open(it, node);
  }
  open(it, node) {
    HINT.set(`${it.type}:${it.id}`, it);
    this.remember();
    const src = node?.querySelector?.('[data-morph]') || null;
    if (this.mode === 'palette') go(filmHref(it).slice(1), { replace: true, src, before: () => closeCmd({ silent: true, instant: true }) });
    else go(filmHref(it).slice(1), { src });
  }

  onClick(e) {
    const actBtn = e.target.closest('[data-act]');
    const item = e.target.closest('[data-nav-i]');
    if (actBtn && item) {
      e.preventDefault(); e.stopPropagation();
      const it = this.nav[Number(item.dataset.navI)]?.item; if (!it) return;
      return this.act(it, actBtn.dataset.act, item);
    }
    const slash = e.target.closest('[data-slash]');
    if (slash) { return this.pickSlash(SLASH[Number(slash.dataset.slash)]); }
    const rec = e.target.closest('[data-recent]');
    if (rec) { this.set(rec.dataset.recent); this.focus(); return; }
    if (e.target.closest('[data-clear-recents]')) { S.recents = []; save(); this.renderZero(); return; }
    const mood = e.target.closest('[data-mood]');
    if (mood) { this.f.genre = Number(mood.dataset.mood); if (this.f.type === 'person') this.f.type = 'all'; this.syncChips(); this.run(); vibrate(5); return; }
    if (e.target.closest('[data-reset]')) { this.f = { type: 'all', decade: null, genre: null, mine: false }; this.syncChips(); this.run(); return; }
    if (e.target.closest('[data-retry]')) { this.run(); return; }
    if (item && !e.target.closest('a')) {
      e.preventDefault();
      const it = this.nav[Number(item.dataset.navI)]?.item; if (it) this.act(it, 'open', item);
      return;
    }
    const a = e.target.closest('a[href^="#/film"]');
    if (a && item) {
      e.preventDefault(); e.stopPropagation();
      const it = this.nav[Number(item.dataset.navI)]?.item; if (it) this.act(it, 'open', item);
      return;
    }
    if (a && this.mode === 'palette') {
      // trending / diary links inside the palette: replace the overlay history entry
      e.preventDefault(); e.stopPropagation();
      const src = a.querySelector('[data-morph]') || a.closest('li')?.querySelector('[data-morph]');
      go(a.getAttribute('href').slice(1), { replace: true, src, before: () => closeCmd({ silent: true, instant: true }) });
    }
  }

  onChip(e) {
    const c = e.target.closest('.chip'); if (!c) return;
    const k = c.dataset.f; vibrate(4);
    if (k === 'movie' || k === 'tv' || k === 'person') { this.f.type = this.f.type === k ? 'all' : k; }
    else if (k === 'mine') { this.f.mine = !this.f.mine; }
    else if (k === 'reset') { this.f = { type: 'all', decade: null, genre: null, mine: false }; }
    else if (k === 'decade') {
      openMenu(c, [...DECADES.map(([d, l]) => ({ v: d, l })), { v: null, l: 'Any decade' }], this.f.decade, (v) => { this.f.decade = v; this.syncChips(); this.run(); });
      return;
    } else if (k === 'genre') {
      const gs = movieGenres.length ? movieGenres : MOODS.map((m) => ({ id: m.genre, name: m.sub }));
      openMenu(c, [...gs.map((g) => ({ v: g.id, l: g.name })), { v: null, l: 'Any genre' }], this.f.genre, (v) => { this.f.genre = v; this.syncChips(); this.run(); });
      return;
    }
    this.syncChips(); this.run();
  }

  /* ---------- fetching ---------- */
  async run() {
    const P = this.P; const q = P.query; const F = this.eff();
    const hasF = F.type !== 'all' || F.decade != null || F.genre || F.mine;
    if (P.slashOnly) return this.renderSlash();
    if (!q && !hasF) { this.abort(); this.renderZero(); return; }
    clearTimeout(this.timer);
    // Latest wins. Up to 4 requests stay in flight so results keep streaming in while
    // typing on a slow link; anything older, or older than what is on screen, is aborted.
    const seq = ++this.seq;
    this.inflight = (this.inflight || []).filter((f) => { if (f.seq < seq - 3) { f.ctrl.abort(); return false; } return true; });
    const ctrl = new AbortController(); const rec = { seq, ctrl }; this.inflight.push(rec);
    if (this.state !== 'results') this.renderSkeleton();
    this.field.classList.add('loading');
    const settle = () => {
      this.inflight = this.inflight.filter((f) => f !== rec);
      if (!this.inflight.some((f) => f.seq > this.shown)) this.field.classList.remove('loading');
    };
    try {
      let list = [];
      if (F.mine) list = [];
      else if (q) {
        const r = await tmdb('search/multi', { query: q, include_adult: 'false' }, { signal: ctrl.signal });
        list = r.results.map((x) => norm(x));
      } else {
        const t = F.type === 'tv' ? 'tv' : 'movie';
        if (F.type === 'person') { const r = await tmdb('person/popular', {}, { signal: ctrl.signal }); list = r.results.map((x) => norm(x, 'person')); }
        else {
          const prm = { sort_by: 'popularity.desc', 'vote_count.gte': t === 'tv' ? '80' : '150', include_adult: 'false' };
          if (F.genre) prm.with_genres = t === 'tv' ? (TV_GENRE_ALIAS[F.genre] || [F.genre]).join('|') : F.genre;
          if (F.decade != null) {
            const [a, b] = F.decade === 0 ? ['1870-01-01', '1949-12-31'] : [`${F.decade}-01-01`, `${F.decade + 9}-12-31`];
            prm[t === 'tv' ? 'first_air_date.gte' : 'primary_release_date.gte'] = a;
            prm[t === 'tv' ? 'first_air_date.lte' : 'primary_release_date.lte'] = b;
          }
          const r = await tmdb(`discover/${t}`, prm, { signal: ctrl.signal });
          list = r.results.map((x) => norm(x, t));
        }
      }
      if (seq <= this.shown) return; // something newer is already on screen
      this.shown = seq;
      this.inflight.forEach((f) => { if (f.seq < seq) f.ctrl.abort(); });
      this.inflight = this.inflight.filter((f) => f.seq >= seq);
      const qf = fold(q);
      list = list.filter((x) => x.poster || x.popularity > 2)
        .filter((x) => this.pass(x, F));
      if (qf) {
        // popularity (people inherit from what they're known for) + a nudge for title matches and your diary
        const score = (x) => {
          const t = fold(x.title);
          const votes = x.type === 'person' ? (x.knownFor || []).reduce((s, k) => s + (k.votes || 0), 0) * (/Directing|Acting|Writing/.test(x.dept || '') ? 1 : 0.25) : x.votes || 0;
          return Math.log10(1 + x.popularity) + 0.5 * Math.log10(1 + votes) + (t === qf ? 0.3 : t.startsWith(qf) ? 0.15 : 0) + (x.type !== 'person' && inDiary(x.type, x.id) ? 0.3 : 0);
        };
        list = list.map((x) => ({ x, s: score(x) })).sort((a, b) => b.s - a.s).map((o) => o.x);
      }
      const mine = this.diaryMatches(qf, F);
      this.renderResults(list, mine, q, F);
    } catch (err) {
      if (err.name === 'AbortError' || seq <= this.shown) return;
      this.renderError(err);
    } finally {
      settle();
    }
  }
  pass(x, F) {
    if (F.type !== 'all' && x.type !== F.type) return false;
    if (x.type === 'person') return F.decade == null && !F.genre && !F.mine;
    if (F.decade != null) { if (!x.year) return false; if (F.decade === 0 ? x.year >= 1950 : x.year < F.decade || x.year > F.decade + 9) return false; }
    if (F.genre) { const ok = [F.genre, ...(TV_GENRE_ALIAS[F.genre] || [])]; if (!x.genreIds?.some((g) => ok.includes(g))) return false; }
    if (F.mine && !inDiary(x.type, x.id)) return false;
    return true;
  }
  diaryMatches(qf, F) {
    const seen = new Map();
    diarySorted().forEach((e) => {
      const it = INFO.get(`${e.type}:${e.id}`); if (!it) return;
      const hay = fold(`${it.title} ${it.director || ''} ${e.review || ''} ${it.year || ''}`);
      const words = hay.split(/[^a-z0-9]+/);
      if (qf && !qf.split(/\s+/).every((w) => words.some((x) => x.startsWith(w)))) return;
      if (!qf && !F.mine) return;
      const x = { ...it, key: it.key, genreIds: it.genreIds };
      if (!this.pass({ ...x, type: it.type }, { ...F, mine: false })) return;
      if (!seen.has(it.key)) seen.set(it.key, { item: x, entries: [] });
      seen.get(it.key).entries.push(e);
    });
    return [...seen.values()];
  }

  /* ---------- rendering ---------- */
  renderSkeleton() {
    this.state = 'loading';
    this.body.innerHTML = `<div class="sres-grid" style="margin-top:18px"><div><div class="sk" style="height:${isDesk() && this.mode === 'page' ? 380 : 170}px;border-radius:18px"></div></div><ul class="rows">${skeletonRows(6)}</ul></div>`;
  }
  renderError(err) {
    if (this.state === 'results') { toast('Search is offline for a moment. Showing your last results.'); return; }
    this.state = 'error';
    this.body.innerHTML = `<div class="empty"><h4>The projector jammed.</h4><p>${esc(err.status ? `TMDB answered ${err.status}.` : 'Check your connection.')}</p><button class="btn btn-ghost" type="button" data-retry>Try again</button></div>`;
  }

  rowFor(it, i, extra = '') {
    HINT.set(it.key, it);
    const mineE = it.type !== 'person' ? entriesFor(it.type, it.id) : [];
    const sub = it.type === 'person'
      ? [it.dept, it.knownFor?.slice(0, 2).map((k) => k.title).join(', ')].filter(Boolean).join(' · ')
      : [typeLabel(it.type), (it.genreIds || []).slice(0, 2).map((g) => GENRES.get(g)).filter(Boolean).join(', ')].filter(Boolean).join(' · ');
    const href = it.type === 'person' ? '#/search' : filmHref(it);
    return `<li class="row" role="option" id="${this.uid}-o${i}" data-key="${it.key}" data-nav-i="${i}" ${it.type !== 'person' ? `data-href="${href}" data-preview` : ''}>
      <div class="row-poster ${it.type === 'person' ? 'round' : ''}" data-morph>${posterImg(it.poster, it.title, 'w92')}</div>
      <a class="row-main" href="${href}" tabindex="-1"><div class="row-title">${esc(it.title)}${it.year ? `<span class="yr">${it.year}</span>` : ''}${mineE.length ? `<span class="ondiary">${mineE[0].rating ? stars(mineE[0].rating) : 'logged'}</span>` : ''}</div><div class="row-sub">${esc(sub)}${extra}</div></a>
      ${it.type !== 'person' ? `<div class="ract"><button type="button" data-act="log" aria-label="Log ${esc(it.title)}" title="Log">${icon('plus')}</button><button type="button" data-act="watch" aria-label="${inWatch(it.type, it.id) ? 'Remove from' : 'Add to'} watchlist" title="Watchlist" class="${inWatch(it.type, it.id) ? 'on' : ''}" style="${inWatch(it.type, it.id) ? 'color:var(--lamp)' : ''}">${icon(inWatch(it.type, it.id) ? 'check' : 'watch')}</button></div>` : ''}
    </li>`;
  }

  topCardHTML(it) {
    const isP = it.type === 'person';
    const mineE = !isP ? entriesFor(it.type, it.id) : [];
    const w = !isP && inWatch(it.type, it.id);
    const P = this.P;
    const primary = P.verb === 'watch' ? (w ? 'On watchlist' : 'Add to watchlist')
      : P.rating ? `Log ${stars(P.rating)}` : P.verb ? 'Log it' : 'Open';
    const pAct = P.verb === 'watch' ? 'watch' : P.verb || P.rating ? 'log' : 'open';
    const kbdHint = this.mode === 'palette' && isDesk() ? ' <kbd class="kbd sm" style="color:inherit;border-color:currentColor;opacity:.6">↵</kbd>' : '';
    return `<article class="top-card" data-nav-i="0" id="${this.uid}-o0" role="option" data-key="${it.key}">
      <div class="poster ${isP ? 'round' : ''}" data-morph>${posterImg(it.poster, it.title, 'w342')}</div>
      <div>
        <span class="tag lamp">${icon(isP ? 'person' : it.type === 'tv' ? 'tv' : 'film')}${typeLabel(it.type)}${it.year ? ` · ${it.year}` : ''}</span>
        <h3>${esc(it.title)}</h3>
        ${mineE.length ? `<span class="tag">On your diary · ${mineE.length}× · <span class="stars">${stars(mineE[0].rating)}</span></span>` : isP ? `<span class="tag">${esc(it.dept || '')}</span>` : ''}
        <p>${esc(isP ? `Known for ${it.knownFor?.map((k) => k.title).join(', ') || '—'}` : it.overview)}</p>
        ${isP ? '' : `<div class="acts">
          <button class="btn ${pAct === 'open' ? 'btn-ghost' : 'btn-lamp'}" type="button" data-act="${pAct}">${pAct === 'open' ? 'Open' : pAct === 'watch' ? icon(w ? 'check' : 'watch') : icon('plus')}${pAct === 'open' ? '' : esc(primary)}${kbdHint}</button>
          ${pAct !== 'log' ? `<button class="btn btn-lamp" type="button" data-act="log">${icon('plus')}Log</button>` : ''}
          ${pAct !== 'watch' ? `<button class="btn btn-ghost ${w ? 'on' : ''}" type="button" data-act="watch" aria-pressed="${w}">${icon(w ? 'check' : 'watch')}${w ? 'Saved' : 'Watchlist'}</button>` : ''}
        </div>`}
      </div>
    </article>`;
  }

  renderResults(list, mine, q, F) {
    const top = list[0] || mine[0]?.item;
    if (!top) {
      this.state = 'empty'; this.nav = []; this.active = -1;
      const filtered = F.type !== 'all' || F.decade != null || F.genre || F.mine;
      this.body.innerHTML = `<div class="empty rise"><h4>Nothing on the reel${q ? ` for “${esc(q)}”` : ''}.</h4><p>${filtered ? 'Your filters might be too tight.' : 'Try a different spelling, a director, or an actor.'}</p>${filtered ? '<button class="btn btn-ghost" type="button" data-reset>Clear filters</button>' : ''}</div>`;
      return;
    }
    const firstRender = this.state !== 'results';
    this.state = 'results';
    if (firstRender) {
      this.body.innerHTML = `<div class="sres-grid"><div class="res-top"><div class="res-group" style="margin-top:18px"><div class="eyebrow"><span>Top result</span></div><div class="top-slot"></div></div></div>
        <div class="res-rest"><div class="res-group g-mine" style="margin-top:18px"><div class="eyebrow"><span>On your diary</span><span class="n-mine"></span></div><ul class="rows res-list" data-nav></ul></div>
        <div class="res-group g-rest" style="margin-top:18px"><div class="eyebrow"><span class="t-rest">Films, shows & people</span><span class="n-rest"></span></div><ul class="rows res-list" data-nav></ul></div></div></div>`;
    }
    const slot = $('.top-slot', this.body);
    const prevKey = slot.firstElementChild?.dataset.key;
    const card = el(this.topCardHTML(top));
    slot.replaceChildren(card);
    tintEl(card, top.poster);
    if (prevKey !== top.key && !reduced.matches) card.animate([{ opacity: 0, transform: 'translateY(8px) scale(.985)' }, { opacity: 1, transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.16,1,.3,1)' });

    const nav = [{ item: top, node: card }];
    let i = 1;
    const mineItems = mine.filter((m) => m.item.key !== top.key);
    const gm = $('.g-mine', this.body); gm.hidden = !mineItems.length;
    $('.n-mine', this.body).textContent = mineItems.length || '';
    const mineRows = mineItems.map((m) => {
      const e = m.entries[0];
      const extra = ` · ${fmtDay(e.date)}${e.rating ? ` · ${stars(e.rating)}` : ''}`;
      return { key: `mine:${m.item.key}`, html: this.rowFor(m.item, 0, extra).replace(`data-key="${m.item.key}"`, `data-key="mine:${m.item.key}"`), item: m.item };
    });
    const rest = list.filter((x) => x.key !== top.key).slice(0, 18);
    const gr = $('.g-rest', this.body); gr.hidden = !rest.length;
    $('.n-rest', this.body).textContent = rest.length || '';
    $('.t-rest', this.body).textContent = F.type === 'movie' ? 'Films' : F.type === 'tv' ? 'Shows' : F.type === 'person' ? 'People' : q ? 'Films, shows & people' : 'Popular picks';
    const restRows = rest.map((x) => ({ key: x.key, html: this.rowFor(x, 0), item: x }));
    [[$('ul', gm), mineRows], [$('ul', gr), restRows]].forEach(([ul, rows]) => {
      this.reconcile(ul, rows);
      [...ul.children].forEach((li, k) => { const r = rows[k]; li.dataset.navI = i; li.id = `${this.uid}-o${i}`; nav.push({ item: r.item, node: li }); i++; });
    });
    this.nav = nav;
    this.setActive(0, false);
  }

  reconcile(ul, rows) {
    const old = new Map([...ul.children].map((li) => [li.dataset.key, li]));
    const first = new Map();
    if (!reduced.matches) old.forEach((li, k) => first.set(k, li.getBoundingClientRect().top));
    const next = rows.map((r) => {
      const ex = old.get(r.key);
      if (ex) { old.delete(r.key); const fresh = el(r.html); ex.replaceChildren(...fresh.childNodes); return ex; }
      return el(r.html);
    });
    old.forEach((li) => li.remove());
    ul.replaceChildren(...next);
    if (reduced.matches) return;
    let n = 0;
    next.forEach((li) => {
      const k = li.dataset.key;
      if (first.has(k)) {
        const dy = first.get(k) - li.getBoundingClientRect().top;
        if (Math.abs(dy) > 1) li.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.2,1,.3,1)' });
      } else {
        li.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 440, delay: Math.min(n++, 10) * 26, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'backwards' });
      }
    });
  }

  refreshMarks() { setTimeout(() => this.run(), 50); }

  move(d) {
    if (this.state === 'slash') { const n = this.slashList().length; if (!n) return; this.active = (this.active + d + n) % n; this.paintSlash(); return; }
    if (!this.nav.length) return;
    this.setActive((this.active + d + this.nav.length) % this.nav.length, true);
  }
  setActive(i, scroll) {
    this.nav.forEach((n, k) => n.node.classList.toggle('active', k === i));
    this.active = i;
    const n = this.nav[i];
    if (n) {
      this.input.setAttribute('aria-activedescendant', n.node.id);
      if (scroll) n.node.scrollIntoView({ block: 'nearest', behavior: reduced.matches ? 'auto' : 'smooth' });
      if (scroll && this.mode === 'palette' && n.item.poster) posterColor(n.item.poster).then(setGlow);
    } else this.input.removeAttribute('aria-activedescendant');
  }

  slashList() { const p = this.P.partial; return SLASH.filter((s) => s.cmd.slice(1).startsWith(p)); }
  renderSlash() {
    this.state = 'slash'; this.active = 0; this.nav = [];
    this.paintSlash();
  }
  paintSlash() {
    const l = this.slashList();
    this.body.innerHTML = `<div class="res-group" style="margin-top:16px"><div class="eyebrow"><span>Commands</span></div><div class="slash">${l.map((s) => `<button type="button" data-slash="${SLASH.indexOf(s)}" class="${l.indexOf(s) === this.active ? 'active' : ''}"><code>${s.cmd}</code><span>${esc(s.desc)}</span>${s.go ? icon('chev') : '<kbd class="kbd sm">tab</kbd>'}</button>`).join('') || '<p class="empty">No command by that name.</p>'}</div></div>`;
  }
  pickSlash(s) {
    if (s.go) { if (this.mode === 'palette') { closeCmd({ silent: true, instant: true }); go(s.go, { replace: true }); } else go(s.go); return; }
    this.set(s.fill); this.focus();
  }

  renderZero() {
    this.state = 'zero'; this.nav = []; this.active = -1;
    const palette = this.mode === 'palette';
    const recents = S.recents.slice(0, 6);
    const recentDiary = diarySorted().slice(0, palette ? 3 : 5);
    this.body.innerHTML = `<div class="zero"><div class="zero-grid">
      <div class="zero-main">
        ${recents.length ? `<section class="rise" style="--i:0"><div class="sec-head" style="margin-bottom:8px"><span class="eyebrow">Recent searches</span><button class="sec-link" type="button" data-clear-recents style="min-height:32px">Clear</button></div><div class="recent">${recents.map((r) => `<button type="button" data-recent="${esc(r)}">${icon('clock')}${esc(r)}</button>`).join('')}</div></section>` : ''}
        ${palette ? `<section class="rise" style="--i:1"><div class="eyebrow" style="margin-bottom:6px">Try a command</div><div class="slash">${SLASH.slice(0, 3).map((s) => `<button type="button" data-slash="${SLASH.indexOf(s)}"><code>${s.cmd}</code><span>${esc(s.desc)}</span></button>`).join('')}</div></section>` : ''}
        <section class="rise" style="--i:2"><div class="eyebrow" style="margin-bottom:10px">Trending this week</div><div class="poster-row trending">${Array.from({ length: 6 }, () => '<div class="pcard"><div class="pimg sk"></div></div>').join('')}</div></section>
        <section class="rise" style="--i:3"><div class="eyebrow" style="margin-bottom:10px">Moods</div><div class="moods">${MOODS.slice(0, palette && isDesk() ? 6 : 8).map((m) => `<button class="mood" type="button" data-mood="${m.genre}" aria-label="${esc(m.name)}: ${esc(m.sub)}"><div><b>${esc(m.name)}</b><span>${esc(m.sub)}</span></div></button>`).join('')}</div></section>
      </div>
      <div class="zero-side">
        <section class="rise" style="--i:4"><div class="sec-head" style="margin-bottom:4px"><span class="eyebrow">From your diary</span><a class="sec-link" href="#/diary" style="min-height:32px">All →</a></div><ul class="rows">${INFO.size ? recentDiary.map((e, i) => diaryRow(e, i, { compact: true })).join('') : skeletonRows(3)}</ul></section>
      </div></div></div>`;
    const tr = $('.trending', this.body);
    dragScroll(tr);
    tmdb('trending/movie/week').then((r) => {
      if (!tr.isConnected) return;
      tr.innerHTML = r.results.slice(0, 12).map((x, i) => {
        const it = norm(x, 'movie'); HINT.set(it.key, it);
        return `<a class="pcard" href="${filmHref(it)}"><div class="pimg" data-morph>${posterImg(it.poster, it.title, 'w342', 'draggable="false"')}<span class="rank" aria-hidden="true">${i + 1}</span></div><div class="pt">${esc(it.title)}</div><div class="ps">${it.year || ''}</div></a>`;
      }).join('');
    }).catch(() => { if (tr.isConnected) tr.innerHTML = '<p class="empty" style="padding:12px 0">Trending is unavailable right now.</p>'; });
    $$('.mood', this.body).forEach((b) => {
      tmdb('discover/movie', { with_genres: b.dataset.mood, sort_by: 'popularity.desc', 'vote_count.gte': '2000' }).then((r) => {
        const pick = r.results.find((x) => x.backdrop_path); if (!pick || !b.isConnected) return;
        const img = el(`<img src="${IMG('w780', pick.backdrop_path)}" alt="" loading="lazy" decoding="async">`);
        img.style.opacity = '0'; img.onload = () => img.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500, fill: 'forwards' });
        b.prepend(img); tintEl(b, pick.poster_path);
      }).catch(() => {});
    });
    if (!INFO.size) ready.then(() => { if (this.state === 'zero' && this.body.isConnected) this.renderZero(); });
  }
}

/* dropdown menu for chips */
let menuEl = null;
function closeMenu() { if (menuEl) { menuEl.remove(); menuEl = null; } }
function openMenu(anchor, options, value, onPick) {
  closeMenu();
  const r = anchor.getBoundingClientRect();
  menuEl = el(`<div class="menu" role="menu">${options.map((o, i) => `<button type="button" role="menuitemradio" aria-checked="${o.v === value}" data-i="${i}">${esc(o.l)}${o.v === value ? icon('check') : ''}</button>`).join('')}</div>`);
  document.body.append(menuEl);
  const mw = menuEl.offsetWidth;
  menuEl.style.left = `${Math.min(r.left, innerWidth - mw - 12)}px`;
  menuEl.style.top = `${r.bottom + 6}px`;
  menuEl.style.maxHeight = `${Math.min(320, innerHeight - r.bottom - 20)}px`;
  const btns = $$('button', menuEl);
  (btns.find((b) => b.getAttribute('aria-checked') === 'true') || btns[0]).focus();
  menuEl.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; const o = options[Number(b.dataset.i)]; closeMenu(); anchor.focus(); onPick(o.v); });
  menuEl.addEventListener('keydown', (e) => {
    const i = btns.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); btns[(i + 1) % btns.length].focus(); }
    if (e.key === 'ArrowUp') { e.preventDefault(); btns[(i - 1 + btns.length) % btns.length].focus(); }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeMenu(); anchor.focus(); }
  });
  setTimeout(() => document.addEventListener('pointerdown', function off(ev) { if (menuEl && !menuEl.contains(ev.target)) { closeMenu(); } document.removeEventListener('pointerdown', off, true); }, true), 0);
}

let pageSearch = null;
function renderSearchPage(v, p) {
  v.append(el(`<div class="search-page"><header class="page-head rise"><span class="eyebrow">Films · shows · people · your diary</span><h1 class="page-title">Search</h1></header><div class="sec sp" style="margin-top:18px"></div></div>`));
  pageSearch = new Search($('.sp', v), 'page');
  const q = p.q.get('q') || '';
  if (q) { pageSearch.input.value = q; pageSearch.onInput(true); } else pageSearch.renderZero();
  if (isDesk()) setTimeout(() => pageSearch.focus(), 30);
  refresh = () => pageSearch.softRefresh();
}

/* ================= COMMAND OVERLAY ================= */
let palette = null;
let cmdOpen = false;
let cmdReturn = null;
function openCmd(initial = '') {
  if (sheetOpen) return;
  if (cmdOpen) { palette.focus(); return; }
  cmdOpen = true; cmdReturn = document.activeElement;
  const c = $('#cmd'); c.hidden = false;
  $('.shell').inert = true;
  document.documentElement.style.overflow = 'hidden';
  history.pushState({ ...(history.state || {}), cmd: true }, '', location.href);
  palette.reset();
  if (initial) palette.set(initial);
  palette.focus();
  void c.offsetWidth; c.classList.add('open'); // forced reflow so the slide-in transition runs without waiting on rAF
}
function closeCmd({ silent = false, instant = false } = {}) {
  if (!cmdOpen) return;
  cmdOpen = false;
  const c = $('#cmd'); c.classList.remove('open');
  $('.shell').inert = false;
  document.documentElement.style.overflow = '';
  palette.abort(); closeMenu();
  if (instant) c.hidden = true; else setTimeout(() => { if (!cmdOpen) c.hidden = true; }, 420);
  if (!silent && history.state?.cmd) history.back();
  if (!instant) cmdReturn?.focus?.({ preventScroll: true });
}

/* ================= LOG SHEET + LIGHT METER ================= */
let sheetOpen = false;
let sheetReturn = null;
const WORDS = ['', 'Walked out', 'Rough cut', 'Missed the mark', 'Has its moments', 'Fine, really', 'A good night in', 'Really good', 'Stays with you', 'Close to perfect', 'Projector-worthy'];

function openLog(it, { rating = 0 } = {}) {
  if (sheetOpen) return;
  const fromCmd = cmdOpen; // the palette's history entry becomes the sheet's entry
  if (cmdOpen) closeCmd({ silent: true, instant: true });
  sheetOpen = true; sheetReturn = document.activeElement;
  const prev = it.type !== 'person' ? entriesFor(it.type, it.id) : [];
  const st = { rating, liked: false, rewatch: prev.length > 0, review: '', date: todayISO() };
  const panel = $('#sheetPanel');
  const info = INFO.get(`${it.type}:${it.id}`) || it;
  panel.innerHTML = `
    <div class="grab" aria-hidden="true"></div>
    <div class="log-head">
      <div class="pimg">${posterImg(info.poster, info.title, 'w185')}</div>
      <div><span class="eyebrow">${prev.length ? `Log again · seen ${prev.length}×` : `Log · ${typeLabel(it.type)}`}</span><h2 id="sheetTitle">${esc(info.title)}</h2><div class="mono" style="color:var(--text-3);font-size:12px;margin-top:6px">${[info.year, info.director].filter(Boolean).map(esc).join(' · ')}</div></div>
      <button class="icon-btn" type="button" data-close-sheet aria-label="Close">${icon('close')}</button>
    </div>
    <div class="meter-wrap">
      <div class="meter-read"><div class="meter-val" aria-hidden="true"><span class="mv">—</span><small>/ 5</small></div><div class="meter-word"><span class="eyebrow">Light meter</span><b class="mw"></b></div></div>
      <div class="meter" role="slider" tabindex="0" aria-label="Rating" aria-valuemin="0" aria-valuemax="5" aria-valuenow="0" aria-valuetext="Not rated">
        ${Array.from({ length: 10 }, (_, i) => `<div class="cell" style="--k:${i}" ${i % 2 ? `data-f="★${(i + 1) / 2}"` : ''}></div>`).join('')}
        <div class="meter-needle" style="opacity:0"></div>
      </div>
      <div class="meter-scale mono eyebrow" style="margin-top:28px"><span>Drag, tap or use ← →</span><span>0 clears</span></div>
    </div>
    <div class="toggles">
      <button class="toggle like" type="button" aria-pressed="false" data-t="liked">${icon('heart')}Like</button>
      <button class="toggle" type="button" aria-pressed="${st.rewatch}" data-t="rewatch">${icon('rewatch')}Rewatch</button>
    </div>
    <label class="field"><span class="eyebrow">Watched on</span><input type="date" value="${st.date}" max="${todayISO()}"></label>
    <label class="field"><span class="eyebrow">A line for future you</span><textarea rows="3" placeholder="What stayed with you?"></textarea></label>
    <div class="sheet-foot"><button class="btn btn-ghost btn-big" type="button" data-close-sheet>Cancel</button><button class="btn btn-lamp btn-big" type="button" data-save>Save to diary</button></div>`;
  glowFrom(info.poster);

  const meter = $('.meter', panel); const cells = $$('.cell', meter); const needle = $('.meter-needle', meter);
  const paint = () => {
    const n = st.rating * 2;
    cells.forEach((c, i) => { c.classList.toggle('on', i < n); c.classList.toggle('tip', i === n - 1); });
    $('.mv', panel).textContent = st.rating ? st.rating.toFixed(1) : '—';
    $('.mw', panel).textContent = WORDS[n] || '';
    const lux = st.rating / 5;
    panel.style.setProperty('--lux', lux);
    $('.meter-val', panel).style.cssText = `color:${st.rating ? `hsl(38 100% ${68 + lux * 18}%)` : 'var(--text-3)'};text-shadow:0 0 ${lux * 34}px rgba(255,190,90,${lux * 0.75})`;
    meter.setAttribute('aria-valuenow', st.rating);
    meter.setAttribute('aria-valuetext', st.rating ? `${st.rating} stars, ${WORDS[n]}` : 'Not rated');
    if (n) { const c = cells[n - 1]; needle.style.opacity = '1'; needle.style.transform = `translateX(${c.offsetLeft + c.offsetWidth - 1}px)`; }
    else { needle.style.opacity = '0'; needle.style.transform = 'translateX(0)'; }
  };
  const setR = (r) => { r = Math.max(0, Math.min(5, r)); if (r !== st.rating) { st.rating = r; vibrate(5); paint(); } };
  const fromX = (x) => {
    const idx = cells.findIndex((c) => { const b = c.getBoundingClientRect(); return x < b.right + 2; });
    return ((idx < 0 ? 9 : idx) + 1) / 2;
  };
  let drag = null;
  meter.addEventListener('pointerdown', (e) => { meter.setPointerCapture(e.pointerId); drag = { start: st.rating, moved: false, x: e.clientX }; setR(fromX(e.clientX)); });
  meter.addEventListener('pointermove', (e) => { if (!drag) return; if (Math.abs(e.clientX - drag.x) > 4) drag.moved = true; setR(fromX(e.clientX)); });
  meter.addEventListener('pointerup', (e) => { if (drag && !drag.moved && drag.start === fromX(e.clientX)) setR(0); drag = null; });
  meter.addEventListener('pointercancel', () => { drag = null; });
  meter.addEventListener('keydown', (e) => {
    const k = e.key;
    if (k === 'ArrowRight' || k === 'ArrowUp') { e.preventDefault(); setR(st.rating + 0.5); }
    else if (k === 'ArrowLeft' || k === 'ArrowDown') { e.preventDefault(); setR(st.rating - 0.5); }
    else if (k === 'Home') { e.preventDefault(); setR(0.5); }
    else if (k === 'End') { e.preventDefault(); setR(5); }
    else if (k === '0' || k === 'Backspace' || k === 'Delete') { e.preventDefault(); setR(0); }
    else if (/^[1-5]$/.test(k)) { e.preventDefault(); setR(Number(k)); }
  });
  $$('.toggle', panel).forEach((b) => b.addEventListener('click', () => {
    const k = b.dataset.t; st[k] = !st[k]; b.setAttribute('aria-pressed', String(st[k])); vibrate(5);
    if (k === 'liked' && st.liked && !reduced.matches) {
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; const d = el(`<i class="burst" style="--x:${Math.cos(a) * 22}px;--y:${Math.sin(a) * 22}px"></i>`); b.append(d); setTimeout(() => d.remove(), 650); }
    }
  }));
  $('input[type=date]', panel).addEventListener('change', (e) => { st.date = e.target.value || todayISO(); });
  $('textarea', panel).addEventListener('input', (e) => { st.review = e.target.value; });
  $('[data-save]', panel).onclick = () => {
    closeSheet();
    addEntry({ ...info, type: it.type, id: it.id }, { rating: st.rating, liked: st.liked, rewatch: st.rewatch, review: st.review.trim(), date: st.date });
  };

  const sh = $('#sheet'); sh.hidden = false;
  $('.shell').inert = true;
  document.documentElement.style.overflow = 'hidden';
  if (fromCmd && history.state?.cmd) history.replaceState({ d: history.state.d || 0, sheet: true }, '', location.href);
  else history.pushState({ ...(history.state || {}), sheet: true }, '', location.href);
  void sh.offsetWidth; sh.classList.add('open'); paint(); meter.focus({ preventScroll: true });
}
function closeSheet({ silent = false } = {}) {
  if (!sheetOpen) return;
  sheetOpen = false;
  const sh = $('#sheet'); sh.classList.remove('open');
  $('.shell').inert = false;
  document.documentElement.style.overflow = '';
  setTimeout(() => { if (!sheetOpen) sh.hidden = true; }, 450);
  if (!silent && history.state?.sheet) history.back();
  sheetReturn?.focus?.({ preventScroll: true });
  if (current?.name === 'film') { const it = hintFor(current.type, current.id); if (it) glowFrom(it.poster); }
}

/* ================= FILM PAGE ================= */
function renderFilm(v, p) {
  const tok = routeToken;
  const type = p.type === 'tv' ? 'tv' : 'movie';
  const id = Number(p.id);
  if (!id) { v.innerHTML = `<div class="err"><h3>No reel at this address.</h3><p>That link doesn’t point to a film or show.</p><a class="btn btn-ghost" href="#/today">Back to Today</a></div>`; return; }
  const h = hintFor(type, id) || {};
  const html = `<article class="film">
    <button class="icon-btn film-back" type="button" aria-label="Back">${icon('back')}</button><button class="icon-btn film-back film-find" type="button" data-open-cmd aria-label="Search">${icon('search')}</button>
    <div class="film-hero">${h.backdrop ? `<img src="${IMG(isDesk() ? 'w1280' : 'w780', h.backdrop)}" alt="" decoding="async">` : ''}<div class="flick"></div></div>
    <div class="film-head">
      <div class="film-poster" ${h.poster ? `style="background:url(${IMG('w92', h.poster)}) center/cover"` : ''}>${h.poster ? posterImg(h.poster, h.title, 'w342') : '<div class="sk" style="height:100%"></div>'}</div>
      <div><span class="eyebrow film-kind">${typeLabel(type)}${h.year ? ` · ${h.year}` : ''}</span><h1 class="film-title">${h.title ? esc(h.title) : '<span class="sk" style="display:block;height:48px;width:70%"></span>'}</h1><div class="film-meta mono"><span class="sk" style="display:inline-block;height:11px;width:160px"></span></div></div>
    </div>
    <div class="film-layout">
      <div class="film-mainc">
        <p class="film-tagline" hidden></p>
        <div class="film-actions">
          <button class="btn btn-lamp btn-big" type="button" data-act="log">${icon('plus')}Log it</button>
          <button class="btn btn-ghost btn-big f-watch" type="button" data-act="watch" aria-pressed="false">${icon('watch')}<span>Watchlist</span></button>
          <a class="btn btn-ghost btn-big f-trailer" hidden target="_blank" rel="noopener">${icon('play', 'fill')}<span>Trailer</span></a>
        </div>
        <p class="film-over"><span class="sk" style="display:block;height:12px;margin:6px 0"></span><span class="sk" style="display:block;height:12px;width:80%"></span></p>
        <section class="sec"><div class="sec-head"><h2 class="sec-title">Your <i>reel</i></h2><span class="eyebrow f-hcount"></span></div><div class="history"></div></section>
        <section class="sec f-cast-sec"><div class="sec-head"><h2 class="sec-title">Cast</h2></div><div class="cast">${Array.from({ length: 6 }, () => '<a><div class="face sk"></div></a>').join('')}</div></section>
        <section class="sec f-more-sec"><div class="sec-head"><h2 class="sec-title">More <i>like this</i></h2><span class="eyebrow">Frame advance ↓</span></div><div class="poster-row f-more">${Array.from({ length: 6 }, () => '<div class="pcard"><div class="pimg sk"></div></div>').join('')}</div></section>
      </div>
      <aside class="film-side">
        <section class="sec"><div class="sec-head"><h2 class="sec-title">Where <i>to watch</i></h2><span class="eyebrow f-region"></span></div><div class="providers"><div class="sk" style="height:44px;width:100%"></div></div></section>
        <section class="sec"><div class="sec-head"><h2 class="sec-title">Details</h2></div><dl class="facts"></dl></section>
        <section class="sec f-reel" hidden><div class="sec-head"><h2 class="sec-title">On <i>your reel</i></h2><span class="eyebrow"><kbd class="kbd sm">[</kbd> <kbd class="kbd sm">]</kbd></span></div><div class="f-reelnav" style="display:grid;gap:8px"></div></section>
      </aside>
    </div>
  </article>`;
  v.innerHTML = html;
  if (h.poster) glowFrom(h.poster, tok);
  $('.film-back', v).onclick = () => { if ((history.state?.d || 0) > 0) history.back(); else go('/today'); };
  dragScroll($('.f-more', v));

  const paintHistory = () => {
    const es = entriesFor(type, id);
    $('.f-hcount', v).textContent = es.length ? `${es.length} ${es.length > 1 ? 'viewings' : 'viewing'}` : '';
    const box = $('.history', v);
    box.innerHTML = es.length
      ? `<ul class="rows">${es.map((e) => { const d = dObj(e.date); return `<li class="row"><div class="row-day"><b>${d.getDate()}</b>${MON[d.getMonth()]} ’${String(d.getFullYear()).slice(2)}</div><div class="row-main"><div class="row-title"><span class="stars" style="font-size:14px">${stars(e.rating) || 'No rating'}</span></div><div class="row-sub">${e.review ? `<q>${esc(e.review)}</q>` : e.rewatch ? 'Rewatch' : 'Logged'}</div></div><div class="row-end">${e.liked ? `<span class="liked" title="Liked">${icon('heart', 'fill')}</span>` : ''}${e.rewatch ? `<span title="Rewatch">${icon('rewatch')}</span>` : ''}</div></li>`; }).join('')}</ul>`
      : `<div class="history-empty"><span>Not on your reel yet.</span><button class="btn btn-ghost" type="button" data-act="log">${icon('plus')}Log it</button></div>`;
    const w = inWatch(type, id); const wb = $('.f-watch', v);
    wb.setAttribute('aria-pressed', String(w)); wb.classList.toggle('on', w);
    wb.innerHTML = `${icon(w ? 'check' : 'watch')}<span>${w ? 'On watchlist' : 'Watchlist'}</span>`;
    wb.setAttribute('aria-label', w ? 'Remove from watchlist' : 'Add to watchlist');
    // reel navigation (prev / next in diary)
    const d = diarySorted(); const keys = [...new Set(d.map((e) => `${e.type}:${e.id}`))];
    const k = keys.indexOf(`${type}:${id}`);
    const sec = $('.f-reel', v);
    if (k < 0) { sec.hidden = true; return; }
    sec.hidden = false;
    const link = (kk, dir) => { const it = INFO.get(kk); if (!it) return ''; return `<a class="row" href="${filmHref(it)}" data-reel="${dir}" style="grid-template-columns:30px minmax(0,1fr) auto;border-radius:10px;border:1px solid var(--line)"><div class="row-poster">${posterImg(it.poster, it.title, 'w92')}</div><div class="row-main"><div class="eyebrow">${dir === 'prev' ? 'Newer' : 'Older'}</div><div class="row-title">${esc(it.title)}</div></div>${icon(dir === 'prev' ? 'back' : 'chev')}</a>`; };
    $('.f-reelnav', v).innerHTML = (k > 0 ? link(keys[k - 1], 'prev') : '') + (k < keys.length - 1 ? link(keys[k + 1], 'next') : '');
  };
  paintHistory();
  refresh = paintHistory;

  v.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]'); if (!b || !v.contains(b) || b.closest('.ract')) return;
    const it = hintFor(type, id) || { type, id, title: h.title || 'this title' };
    if (b.dataset.act === 'log') openLog(it);
    if (b.dataset.act === 'watch') toggleWatch(it);
  });

  // horizontal swipe on hero = frame advance through your reel
  let sw = null;
  const hero = $('.film-hero', v);
  hero.addEventListener('touchstart', (e) => { sw = { x: e.touches[0].clientX, y: e.touches[0].clientY }; }, { passive: true });
  hero.addEventListener('touchend', (e) => {
    if (!sw) return; const dx = e.changedTouches[0].clientX - sw.x; const dy = e.changedTouches[0].clientY - sw.y; sw = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) $(`[data-reel="${dx < 0 ? 'next' : 'prev'}"]`, v)?.click();
  }, { passive: true });

  details(type, id, { full: true }).then((it) => {
    if (tok !== routeToken) return;
    INFO.set(it.key, INFO.get(it.key) || it); HINT.set(it.key, it);
    const d = it.raw;
    document.title = `${it.title} (${it.year || '—'}) · Intertitle`;
    if (!h.backdrop && (it.backdrop || it.poster)) { $('.film-hero', v).prepend(el(`<img src="${IMG(isDesk() ? 'w1280' : 'w780', it.backdrop || it.poster)}" alt="" decoding="async">`)); }
    if (!h.poster && it.poster) { $('.film-poster', v).innerHTML = posterImg(it.poster, it.title, 'w342'); }
    if (!h.title) $('.film-title', v).textContent = it.title;
    $('.film-kind', v).textContent = `${typeLabel(type)}${it.year ? ` · ${it.year}` : ''}`;
    glowFrom(it.poster, tok);
    const meta = type === 'tv'
      ? [it.year && `${it.year}${d.status === 'Ended' && d.last_air_date ? `–${d.last_air_date.slice(0, 4)}` : ''}`, it.seasons && `${it.seasons} season${it.seasons > 1 ? 's' : ''}`, it.runtime && `${it.runtime}m eps`, it.director && `by ${it.director}`]
      : [it.year, rt(it.runtime), it.director && `dir. ${it.director}`];
    $('.film-meta', v).innerHTML = meta.filter(Boolean).map((m) => `<span>${esc(m)}</span>`).join('');
    const tg = $('.film-tagline', v); if (it.tagline) { tg.textContent = it.tagline; tg.hidden = false; }
    $('.film-over', v).textContent = it.overview || 'No synopsis on file.';
    const vids = d.videos?.results || [];
    const tr = vids.find((x) => x.site === 'YouTube' && x.type === 'Trailer' && x.official) || vids.find((x) => x.site === 'YouTube' && x.type === 'Trailer') || vids.find((x) => x.site === 'YouTube' && x.type === 'Teaser');
    const ta = $('.f-trailer', v);
    if (tr) { ta.href = `https://www.youtube.com/watch?v=${tr.key}`; ta.hidden = false; ta.setAttribute('aria-label', `Watch trailer on YouTube`); }

    const cast = (d.credits?.cast || []).slice(0, 14);
    $('.cast', v).innerHTML = cast.length ? cast.map((c) => `<a href="#/search?q=${encodeURIComponent(c.name)}"><div class="face">${c.profile_path ? `<img src="${IMG('w185', c.profile_path)}" alt="${esc(c.name)}" loading="lazy" decoding="async">` : ''}</div><b>${esc(c.name)}</b><span>${esc(c.character || '')}</span></a>`).join('') : '<p class="empty" style="padding:8px 0">No cast listed.</p>';

    const recs = (d.recommendations?.results?.length ? d.recommendations.results : d.similar?.results || []).slice(0, 14).map((x) => norm(x, type));
    $('.f-more', v).innerHTML = recs.length ? recs.map((x) => { HINT.set(x.key, x); return `<a class="pcard" href="${filmHref(x)}"><div class="pimg">${posterImg(x.poster, x.title, 'w342', 'draggable="false"')}</div><div class="pt">${esc(x.title)}</div><div class="ps">${x.year || ''}</div></a>`; }).join('') : '<p class="empty" style="padding:8px 0">Nothing similar on file.</p>';

    const prov = d['watch/providers']?.results || {};
    const region = prov.IN ? 'IN' : prov.US ? 'US' : null;
    const pv = region ? prov[region] : null;
    $('.f-region', v).textContent = region ? (region === 'IN' ? 'India' : 'United States') : '';
    const seen = new Set(); const out = [];
    [['flatrate', 'Stream'], ['free', 'Free'], ['ads', 'With ads'], ['rent', 'Rent'], ['buy', 'Buy']].forEach(([k, l]) => (pv?.[k] || []).forEach((x) => { if (!seen.has(x.provider_id) && out.length < 6) { seen.add(x.provider_id); out.push({ ...x, l }); } }));
    $('.providers', v).innerHTML = out.length
      ? out.map((x) => `<a class="prov" href="${esc(pv.link)}" target="_blank" rel="noopener"><img src="${IMG('w92', x.logo_path)}" alt="" loading="lazy"><div><b>${esc(x.provider_name)}</b><span>${x.l}</span></div></a>`).join('')
      : '<p style="margin:0;color:var(--text-3)">Not streaming in India or the US right now.</p>';

    const facts = [
      ['Released', (d.release_date || d.first_air_date) ? fmtDay(d.release_date || d.first_air_date) + ` ${String(it.year)}` : '—'],
      [type === 'tv' ? 'Episodes' : 'Runtime', type === 'tv' ? `${it.episodes || '—'}` : rt(it.runtime) || '—'],
      ['Language', (d.spoken_languages?.[0]?.english_name) || (d.original_language || '').toUpperCase() || '—'],
      ['Country', (d.origin_country || d.production_countries?.map((c) => c.iso_3166_1) || []).slice(0, 2).join(', ') || '—'],
      ['Genres', it.genres.slice(0, 3).join(', ') || '—'],
      ['TMDB', d.vote_average ? `${d.vote_average.toFixed(1)} / 10` : '—'],
    ];
    $('.facts', v).innerHTML = facts.map(([k, val]) => `<div><dt class="eyebrow">${k}</dt><dd>${esc(val)}</dd></div>`).join('');
    paintHistory();
  }).catch((err) => {
    if (tok !== routeToken) return;
    const nf = err.status === 404;
    document.title = `${nf ? 'Not found' : 'Unavailable'} · Intertitle`;
    $('.film-layout', v).innerHTML = `<div class="err" style="grid-column:1/-1"><h3>${nf ? 'This reel is missing.' : 'The projector jammed.'}</h3><p>${nf ? 'TMDB has no title with that id.' : 'We couldn’t reach the film archive.'}</p><div style="display:flex;gap:8px;justify-content:center;margin-top:12px">${nf ? '' : '<button class="btn btn-ghost" type="button" data-retry>Try again</button>'}<a class="btn btn-ghost" href="#/today">Back to Today</a></div></div>`;
    if (!h.title) $('.film-title', v).textContent = nf ? 'Not found' : 'Unavailable';
    $('.film-meta', v).innerHTML = '';
    $('[data-retry]', v)?.addEventListener('click', () => { current = null; route(); });
  });
}

/* ================= hover preview (desktop) ================= */
const hp = $('#hoverPreview');
let hpKey = null;
function showPreview(row) {
  if (!isDesk() || !row?.hasAttribute('data-preview')) return;
  const key = row.dataset.key.replace(/^mine:/, '');
  const [type, id] = key.split(':');
  const it = hintFor(type, id); if (!it?.poster) return;
  const r = row.getBoundingClientRect();
  if (hpKey !== key) {
    hpKey = key;
    const uid = row.dataset.uid; const e = uid ? S.diary.find((x) => x.uid === uid) : null;
    const line = e?.review || it.tagline || (it.director ? `${it.director}, ${it.year || ''}` : '') || '';
    hp.innerHTML = `<div class="hp-img"><img src="${IMG('w342', it.poster)}" alt=""></div>${line ? `<p>${esc(line)}</p>` : ''}`;
    tintEl(hp, it.poster);
  }
  const w = 220; let left = r.right + 24;
  if (left + w > innerWidth - 16) left = Math.max(16, r.right - w - 180);
  const top = Math.max(16, Math.min(innerHeight - 380, r.top + r.height / 2 - 170));
  hp.style.left = `${left}px`; hp.style.top = `${top}px`;
  hp.classList.add('show');
}
function hidePreview() { hp.classList.remove('show'); hpKey = null; }
document.addEventListener('mouseover', (e) => {
  const row = e.target.closest('#view .row[data-preview]');
  if (row) showPreview(row); else if (!e.target.closest('.hover-preview')) hp.classList.remove('show');
});
addEventListener('scroll', () => hp.classList.remove('show'), { passive: true });

/* ================= rail ================= */
function renderRail() {
  const box = $('#railRecent'); if (!box) return;
  box.innerHTML = diarySorted().slice(0, 6).map((e) => {
    const it = INFO.get(`${e.type}:${e.id}`); if (!it) return '';
    return `<a href="${filmHref(it)}"><img src="${IMG('w92', it.poster)}" alt="" loading="lazy"><span>${esc(it.title)}</span><span class="stars">${stars(e.rating)}</span></a>`;
  }).join('');
}

/* ================= global input ================= */
document.addEventListener('click', (e) => {
  if (e.defaultPrevented) return;
  if (e.target.closest('[data-open-cmd]')) { e.preventDefault(); openCmd(); return; }
  if (e.target.closest('[data-close-cmd]')) { e.preventDefault(); closeCmd(); return; }
  if (e.target.closest('[data-close-sheet]')) { e.preventDefault(); closeSheet(); return; }
  if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const a = e.target.closest('a[href^="#/"]');
  const rowEl = !a && !e.target.closest('button, input, textarea, .cmd') ? e.target.closest('[data-href]') : null;
  if (!a && !rowEl) return;
  if (a?.closest('.cmd') ) return; // palette handles itself
  e.preventDefault();
  const href = a ? a.getAttribute('href') : rowEl.dataset.href;
  const scope = (a || rowEl).closest('[data-key]') || a || rowEl;
  const src = scope.matches('[data-morph]') ? scope : scope.querySelector('[data-morph]');
  go(href, { src });
});

let gAt = 0;
document.addEventListener('keydown', (e) => {
  const k = e.key;
  if ((e.metaKey || e.ctrlKey) && k.toLowerCase() === 'k') { e.preventDefault(); if (cmdOpen) closeCmd(); else openCmd(); return; }
  if (k === 'Escape') {
    if (menuEl) { closeMenu(); return; }
    if (sheetOpen) { e.preventDefault(); closeSheet(); return; }
    if (cmdOpen) { e.preventDefault(); closeCmd(); return; }
    return;
  }
  if (cmdOpen || sheetOpen || isTyping(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
  if (k === '/') {
    e.preventDefault();
    if (current?.name === 'search' && pageSearch) pageSearch.focus(); else openCmd();
    return;
  }
  if (k === 'g') { gAt = Date.now(); return; }
  if (Date.now() - gAt < 900) {
    const map = { t: '/today', s: '/search', d: '/diary', w: '/watchlist' };
    if (map[k]) { e.preventDefault(); gAt = 0; go(map[k]); return; }
  }
  if (k === '?') { toast('<span class="mono" style="font-size:12px">⌘K search · / search · j k move · ↵ open · l log · [ ] reel · g t/s/d/w</span>'); return; }
  if (current?.name === 'film') {
    if (k === 'l') { const it = hintFor(current.type, current.id); if (it) openLog(it); return; }
    if (k === '[' || k === ']') { $(`[data-reel="${k === '[' ? 'prev' : 'next'}"]`)?.click(); return; }
    if (k === 'w') { const it = hintFor(current.type, current.id); if (it) toggleWatch(it); return; }
  }
  const rows = $$('#view [data-nav] .row[data-key]');
  if (!rows.length) return;
  let i = rows.findIndex((r) => r.classList.contains('active'));
  if (k === 'j' || k === 'k') {
    e.preventDefault();
    i = i < 0 ? 0 : Math.max(0, Math.min(rows.length - 1, i + (k === 'j' ? 1 : -1)));
    rows.forEach((r, n) => r.classList.toggle('active', n === i));
    rows[i].scrollIntoView({ block: 'nearest', behavior: reduced.matches ? 'auto' : 'smooth' });
    setTimeout(() => showPreview(rows[i]), reduced.matches ? 0 : 180);
    return;
  }
  if (i >= 0 && k === 'Enter') { e.preventDefault(); const r = rows[i]; go(r.getAttribute('href') || r.dataset.href, { src: r.querySelector('[data-morph]') }); return; }
  if (i >= 0 && k === 'l') { const [type, id] = rows[i].dataset.key.split(':'); const it = hintFor(type, id); if (it) openLog(it); }
});

addEventListener('popstate', () => {
  if (sheetOpen && !history.state?.sheet) closeSheet({ silent: true });
  if (cmdOpen && !history.state?.cmd) closeCmd({ silent: true });
  route({ pop: true });
});
addEventListener('hashchange', () => route());

/* pull-down on phone opens the command bar */
(() => {
  const pill = $('#pill');
  let pd = null;
  addEventListener('touchstart', (e) => {
    if (cmdOpen || sheetOpen || scrollY > 2 || e.touches.length > 1 || isDesk()) return;
    if (e.target.closest('.strip, .poster-row, .cast, .chips, .meter, input, textarea, .film-hero')) return;
    pd = { y: e.touches[0].clientY, x: e.touches[0].clientX, dy: 0 };
  }, { passive: true });
  addEventListener('touchmove', (e) => {
    if (!pd) return;
    const dy = e.touches[0].clientY - pd.y; const dx = e.touches[0].clientX - pd.x;
    if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 10) { pd = null; pill.style.transform = ''; return; }
    pd.dy = dy;
    if (dy > 0 && scrollY <= 0) {
      $('.topbar').classList.remove('hide');
      pill.style.transition = 'none';
      pill.style.transform = `translateY(${Math.min(dy * 0.45, 64)}px) scale(${1 + Math.min(dy, 160) / 1600})`;
      pill.classList.toggle('pulling', dy > 80);
    }
  }, { passive: true });
  addEventListener('touchend', () => {
    if (!pd) return;
    const open = pd.dy > 80; pd = null;
    pill.style.transition = ''; pill.style.transform = ''; pill.classList.remove('pulling');
    if (current && (current.name === 'film' || current.name === 'search')) $('.topbar').classList.add('hide');
    if (open) { vibrate(8); openCmd(); }
  }, { passive: true });
})();

/* ================= boot ================= */
(function boot() {
  const sp = new URLSearchParams(location.search);
  if (sp.get('id')) history.replaceState({ d: 0 }, '', `${location.pathname}#/film/${sp.get('type') === 'tv' ? 'tv' : 'movie'}/${sp.get('id')}`);
  else history.replaceState({ d: history.state?.d || 0 }, '', location.href); // drop stale overlay/sheet flags after reload
  $$('[data-mod]').forEach((k) => { k.textContent = isMac ? '⌘K' : 'Ctrl K'; });
  palette = new Search($('#cmdPanel'), 'palette');
  loadGenres();
  ready = ensureAll();
  ready.then(renderRail);
  route();
})();
