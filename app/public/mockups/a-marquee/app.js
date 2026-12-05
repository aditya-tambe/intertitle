/* Intertitle · A · MARQUEE — vanilla, no build. */

// ───────────────────────── utils
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const RM = matchMedia('(prefers-reduced-motion: reduce)');
const DESK = matchMedia('(min-width: 1024px)');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const IMG = (p, s = 'w342') => (p ? `https://image.tmdb.org/t/p/${s}${p}` : '');
const BD = () => (innerWidth >= 1024 ? 'w1280' : 'w780');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const fold = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const SPRING = 'cubic-bezier(.34,1.56,.64,1)';
const OUT = 'cubic-bezier(.22,1,.36,1)';
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_L = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const fmtDay = (iso) => { const [, m, d] = iso.split('-'); return `${+d} ${MONTHS[+m - 1]}`; };
const stars = (r) => (r ? '★'.repeat(Math.floor(r)) + (r % 1 ? '½' : '') : '');
const runtime = (m) => (m ? `${Math.floor(m / 60) ? Math.floor(m / 60) + 'h ' : ''}${m % 60}m` : '');
const isoToday = (off = 0) => { const d = new Date(); d.setDate(d.getDate() - off); return d.toISOString().slice(0, 10); };
const vibe = (p) => { try { navigator.userActivation?.hasBeenActive && navigator.vibrate?.(p); } catch { /* noop */ } };
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } } };

// ───────────────────────── mock diary (real TMDB ids)
const DIARY = [
  { type: 'tv', id: 95396, date: '2026-11-29', rating: 4.5, liked: true, review: "Lumon's hallways are the scariest set on television." },
  { type: 'movie', id: 872585, date: '2026-11-27', rating: 4, rewatch: true },
  { type: 'movie', id: 843, date: '2026-11-24', rating: 5, liked: true, review: 'Every corridor a confession. Every cigarette a sentence.' },
  { type: 'movie', id: 14696, date: '2026-11-21', rating: 4.5, liked: true, review: 'The boat in the fog. I will dream about it.' },
  { type: 'movie', id: 3777, date: '2026-11-18', rating: 4.5, review: 'Mifune versus the arrows is still unmatched.' },
  { type: 'movie', id: 545611, date: '2026-11-15', rating: 4, rewatch: true, liked: true },
  { type: 'tv', id: 1396, date: '2026-11-11', rating: 5 },
  { type: 'movie', id: 496243, date: '2026-11-08', rating: 5, liked: true, review: 'The stairs. Always the stairs.' },
  { type: 'movie', id: 670, date: '2026-11-03', rating: 4 },
  { type: 'movie', id: 37165, date: '2026-10-30', rating: 4, rewatch: true },
  { type: 'movie', id: 129, date: '2026-10-26', rating: 5, liked: true, rewatch: true, review: 'No-Face on the train is the whole of childhood.' },
  { type: 'movie', id: 389, date: '2026-10-21', rating: 4.5 },
  { type: 'movie', id: 76, date: '2026-10-16', rating: 3.5, review: 'Talky in the best way. Vienna does the heavy lifting.' },
  { type: 'movie', id: 603, date: '2026-10-10', rating: 4, rewatch: true },
  { type: 'movie', id: 238, date: '2026-10-04', rating: 5, liked: true },
  { type: 'movie', id: 3777, date: '2025-06-14', rating: 4 },
  { type: 'movie', id: 129, date: '2025-03-02', rating: 4.5, liked: true },
];
const WATCHLIST = [
  { type: 'movie', id: 346, added: '2026-10-12' },
  { type: 'movie', id: 666277, added: '2026-11-02' },
  { type: 'movie', id: 1398, added: '2026-09-28' },
  { type: 'movie', id: 976893, added: '2026-11-19' },
  { type: 'movie', id: 11104, added: '2026-11-25' },
  { type: 'movie', id: 655, added: '2026-08-30' },
];
const CONTINUE = [
  { type: 'tv', id: 95396, s: 2, e: 8, p: 0.62, left: '21 min left' },
  { type: 'tv', id: 126308, s: 1, e: 4, p: 0.34, left: '39 min left' },
  { type: 'tv', id: 136315, s: 3, e: 2, p: 0.15, left: '26 min left' },
];
const BECAUSE = { type: 'movie', id: 496243 };
const keyOf = (o) => `${o.type}:${o.id}`;
const diaryFor = (key) => DIARY.filter((d) => keyOf(d) === key).sort((a, b) => b.date.localeCompare(a.date));
const onDiary = (key) => DIARY.some((d) => keyOf(d) === key);
const inWatchlist = (key) => WATCHLIST.some((w) => keyOf(w) === key);

const GENRES = [[18, 'Drama'], [35, 'Comedy'], [53, 'Thriller'], [878, 'Sci-fi'], [27, 'Horror'], [10749, 'Romance'], [16, 'Animation'], [80, 'Crime'], [99, 'Documentary'], [14, 'Fantasy'], [28, 'Action'], [9648, 'Mystery'], [10752, 'War']];
const TVG = { 878: 10765, 14: 10765, 28: 10759, 12: 10759, 10752: 10768 };
const DECADES = [2020, 2010, 2000, 1990, 1980, 1970, 1960, 1950];
const MOODS = [
  { label: 'Slow burn', g: 18, sub: 'Drama' },
  { label: 'Mind-benders', g: 878, sub: 'Science fiction' },
  { label: 'Hand-drawn', g: 16, sub: 'Animation' },
  { label: 'Midnight dread', g: 27, sub: 'Horror' },
  { label: 'Belly laughs', g: 35, sub: 'Comedy' },
  { label: 'Heists & hustles', g: 80, sub: 'Crime' },
  { label: 'Swooning', g: 10749, sub: 'Romance' },
  { label: 'Far, far away', g: 14, sub: 'Fantasy' },
];

// ───────────────────────── TMDB (same-origin proxy)
const memo = new Map();
const done = new Map();
const tmdbURL = (path, params = {}) => { const qs = new URLSearchParams(params).toString(); return `/api/tmdb/${path}${qs ? '?' + qs : ''}`; };
function tmdb(path, params = {}, { signal } = {}) {
  const url = tmdbURL(path, params);
  if (done.has(url)) return Promise.resolve(done.get(url));
  if (!signal && memo.has(url)) return memo.get(url);
  const p = fetch(url, { signal })
    .then((r) => { if (!r.ok) { const e = new Error(`TMDB ${r.status}`); e.status = r.status; throw e; } return r.json(); })
    .then((j) => { done.set(url, j); return j; });
  if (!signal) { memo.set(url, p); p.catch(() => memo.delete(url)); }
  return p;
}
const FULL = { append_to_response: 'credits,videos,images,recommendations,watch/providers', include_image_language: 'en,null' };
const full = (type, id) => tmdb(`${type}/${id}`, FULL).then((d) => { norm(d, type); return d; });
const peekFull = (type, id) => done.get(tmdbURL(`${type}/${id}`, FULL));

// normalised items, keyed "movie:123"
const items = new Map();
function norm(r, type) {
  type = r.media_type && r.media_type !== 'person' ? r.media_type : type || (r.title !== undefined ? 'movie' : 'tv');
  const date = r.release_date || r.first_air_date || '';
  const it = {
    key: `${type}:${r.id}`, id: r.id, type, title: r.title || r.name || 'Untitled', year: date.slice(0, 4), date,
    poster: r.poster_path, backdrop: r.backdrop_path, genres: r.genre_ids || (r.genres || []).map((g) => g.id),
    overview: r.overview || '', pop: r.popularity || 0, votes: r.vote_count || 0,
  };
  const prev = items.get(it.key);
  items.set(it.key, prev ? { ...prev, ...Object.fromEntries(Object.entries(it).filter(([, v]) => v !== undefined && v !== null && v !== '')) } : it);
  return items.get(it.key);
}
// promise store with sync peek, so re-renders (back nav) are instant
const loads = new Map();
function want(name, fn) {
  let s = loads.get(name);
  if (!s) {
    s = { done: false };
    s.p = fn().then((v) => { s.v = v; s.done = true; return v; });
    s.p.catch(() => loads.delete(name));
    loads.set(name, s);
  }
  return s;
}
const settle = (ps) => Promise.allSettled(ps).then((rs) => rs.filter((r) => r.status === 'fulfilled').map((r) => r.value));
const loadDiary = () => settle([...new Set(DIARY.map(keyOf))].map((k) => { const [t, id] = k.split(':'); return full(t, +id); }));

// ───────────────────────── colour: pull it from the art
const colorCache = new Map(Object.entries(store.get('mq.colors', {})));
let saveColorsT = 0;
const rgb2hsl = (r, g, b) => {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  if (mx === mn) return [0, 0, l];
  const d = mx - mn, s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  const h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
};
const hsl2rgb = (h, s, l) => {
  const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return [f(0), f(8), f(4)].map((v) => Math.round(v * 255));
};
const lum = ([r, g, b]) => { const c = [r, g, b].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const css = (c) => `rgb(${c[0]} ${c[1]} ${c[2]})`;
const hex = (c) => '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');

function extract(path) {
  if (!path) return Promise.resolve([154, 138, 114]);
  if (colorCache.has(path)) return Promise.resolve(colorCache.get(path));
  return new Promise((res) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => {
      try {
        const W = 24, H = 36, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
        const cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(img, 0, 0, W, H);
        const px = cx.getImageData(0, 0, W, H).data;
        const bins = Array.from({ length: 24 }, () => ({ w: 0, r: 0, g: 0, b: 0 }));
        let ar = 0, ag = 0, ab = 0, n = 0;
        for (let i = 0; i < px.length; i += 4) {
          const r = px[i], g = px[i + 1], b = px[i + 2];
          ar += r; ag += g; ab += b; n++;
          const [h, s, l] = rgb2hsl(r, g, b);
          if (l < 0.1 || l > 0.93 || s < 0.2) continue;
          const w = s * s * (1 - Math.abs(l - 0.52) * 1.3);
          const bin = bins[Math.floor(h / 15) % 24];
          bin.w += w; bin.r += r * w; bin.g += g * w; bin.b += b * w;
        }
        let best = null, bs = 0;
        bins.forEach((b, i) => { const sc = b.w + 0.45 * (bins[(i + 23) % 24].w + bins[(i + 1) % 24].w); if (sc > bs) { bs = sc; best = b; } });
        const c = best && bs > n * 0.025 ? [best.r / best.w, best.g / best.w, best.b / best.w].map(Math.round) : [ar / n, ag / n, ab / n].map(Math.round);
        colorCache.set(path, c);
        clearTimeout(saveColorsT);
        saveColorsT = setTimeout(() => store.set('mq.colors', Object.fromEntries([...colorCache].slice(-300))), 800);
        res(c);
      } catch { res([154, 138, 114]); }
    };
    img.onerror = () => res([154, 138, 114]);
    img.src = IMG(path, 'w92');
  });
}
function palette(c) {
  const [h, s, l] = rgb2hsl(...c);
  const mono = s < 0.16;
  const tint = mono ? hsl2rgb(h, 0.14, 0.68) : hsl2rgb(h, clamp(s * 1.1, 0.42, 0.82), clamp(l, 0.48, 0.62));
  const deep = mono ? hsl2rgb(h, 0.08, 0.1) : hsl2rgb(h, clamp(s, 0.3, 0.6), 0.13);
  const accent = mono ? hsl2rgb(h, 0.2, 0.82) : hsl2rgb(h, clamp(s, 0.5, 0.9), Math.max(l, 0.74));
  const on = contrast(tint, [11, 10, 9]) >= contrast(tint, [255, 255, 255]) ? [11, 10, 9] : [255, 255, 255];
  return { tint, deep, accent, on };
}
const palStyle = (p) => (p ? `--c:${css(p.tint)};--c-on:${css(p.on)};--c-accent:${css(p.accent)}` : '');
async function palFor(it) { return palette(await extract(it?.poster)); }

const root = document.documentElement;
function applyPalette(p) {
  root.style.setProperty('--tint', css(p.tint));
  root.style.setProperty('--tint-deep', css(p.deep));
  root.style.setProperty('--accent', css(p.accent));
  root.style.setProperty('--on-tint', css(p.on));
  $('#tintHex').textContent = hex(p.tint);
  $('meta[name="theme-color"]').content = css(p.deep);
}
let sceneTok = 0, ambFlip = false, sceneKey = '';
async function setScene(it) {
  if (!it || it.key === sceneKey) return;
  sceneKey = it.key;
  const tok = ++sceneTok;
  const p = await palFor(it);
  if (tok !== sceneTok) return;
  applyPalette(p);
  const src = IMG(it.backdrop || it.poster, 'w300');
  if (!src) return;
  const im = new Image();
  im.onload = () => {
    if (tok !== sceneTok) return;
    ambFlip = !ambFlip;
    const on = $(ambFlip ? '#ambA' : '#ambB'), off = $(ambFlip ? '#ambB' : '#ambA');
    on.style.backgroundImage = `url("${src}")`;
    on.classList.add('on'); off.classList.remove('on');
  };
  im.src = src;
}

// ───────────────────────── shared templates
const vt = (kind, key) => `data-vt="${kind}:${key}"`;
function posterCard(it, { sub = '', vtOn = true, cls = '' } = {}) {
  return `<a class="pcard tap ${cls}" href="#/film/${it.type}/${it.id}" data-key="${it.key}">
    <div class="pimg">${it.poster ? `<img class="fade" ${vtOn ? vt('poster', it.key) : ''} src="${IMG(it.poster)}" alt="${esc(it.title)} poster" loading="lazy" decoding="async">` : ''}</div>
    <div class="ptitle">${esc(it.title)}</div>${sub ? `<div class="psub">${sub}</div>` : ''}</a>`;
}
const skRow = (n = 6, w = '') => Array.from({ length: n }, () => `<div class="pcard" ${w}><div class="pimg sk"></div><div class="sk sk-line" style="width:80%"></div></div>`).join('');
const errBox = (msg = "Couldn't reach the film archive.") => `<div class="err"><span>${msg}</span><button type="button" class="tap" data-retry>Retry</button></div>`;
function hydrate(scope = document) {
  $$('img.fade:not(.is-loaded)', scope).forEach((i) => { if (i.complete && i.naturalWidth) i.classList.add('is-loaded'); });
}
document.addEventListener('load', (e) => { if (e.target.tagName === 'IMG') e.target.classList.add('is-loaded'); }, true);
document.addEventListener('error', (e) => { if (e.target.tagName === 'IMG') e.target.style.visibility = 'hidden'; }, true);

const director = (d) => (d.credits?.crew || []).filter((c) => c.job === 'Director').map((c) => c.name).slice(0, 2).join(' & ') || (d.created_by || []).map((c) => c.name).slice(0, 2).join(' & ');
const pickLogo = (d) => { const L = d.images?.logos || []; return (L.find((l) => l.iso_639_1 === 'en') || L.find((l) => !l.iso_639_1))?.file_path; };
const metaLine = (d, it) => [it.year, d.runtime ? runtime(d.runtime) : d.number_of_seasons ? `${d.number_of_seasons} season${d.number_of_seasons > 1 ? 's' : ''}` : '', director(d)].filter(Boolean);

function rowNav(section) {
  const row = $('.row', section);
  $$('.shelf-nav button', section).forEach((b, i) => b.addEventListener('click', () => row.scrollBy({ left: (i ? 1 : -1) * row.clientWidth * 0.8, behavior: RM.matches ? 'auto' : 'smooth' })));
}
function shelf(id, title) {
  return `<section class="shelf" id="${id}"><div class="shelf-head"><h2>${title}</h2><div class="shelf-nav"><button type="button" class="tap" aria-label="Scroll back"><svg><use href="#i-chev"/></svg></button><button type="button" class="tap" aria-label="Scroll forward"><svg><use href="#i-chev"/></svg></button></div></div><div class="row">${skRow(7)}</div></section>`;
}
// fill a region from a `want` store: sync if cached, otherwise skeleton → pop in
function fill(el, s, paint, alive, onErr) {
  if (s.done) { paint(s.v, false); hydrate(el); return; }
  s.p.then((v) => { if (alive()) { paint(v, true); hydrate(el); } })
    .catch(() => { if (!alive()) return; onErr(); });
}

// ───────────────────────── router + view transitions
let route = null, cleanup = null, token = 0, navDepth = 0;
const scrollMem = new Map();
function parse() {
  const h = location.hash.slice(1) || '/today';
  const [path, qs] = h.split('?');
  const parts = path.split('/').filter(Boolean);
  return { hash: '#' + h, name: parts[0] || 'today', parts, q: new URLSearchParams(qs || '') };
}
function render({ restore = false } = {}) {
  if (route) scrollMem.set(route.hash, scrollY);
  cleanup?.(); cleanup = null;
  const r = parse(); route = r; const my = ++token; const alive = () => my === token;
  const view = $('#view');
  view.replaceChildren();
  view.classList.remove('enter-fallback');
  const tabs = { today: 0, search: 1, diary: 2 };
  $$('[data-tab]').forEach((a) => (a.dataset.tab === r.name ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  const tb = $('.tabs');
  if (r.name in tabs) { tb.style.setProperty('--i', tabs[r.name]); tb.removeAttribute('data-none'); } else tb.setAttribute('data-none', '');
  document.title = r.name === 'film' ? 'Intertitle' : `Intertitle · ${r.name[0].toUpperCase() + r.name.slice(1)}`;
  if (r.name === 'film' && r.parts[2]) cleanup = Film(view, r.parts[1] === 'tv' ? 'tv' : 'movie', +r.parts[2], alive);
  else if (r.name === 'search') cleanup = SearchPage(view, r, alive);
  else if (r.name === 'diary') cleanup = Diary(view, alive);
  else cleanup = Today(view, alive);
  hydrate(view);
  window.scrollTo(0, restore ? scrollMem.get(r.hash) ?? 0 : 0);
}

let named = [];
const clearNames = () => { named.forEach((el) => (el.style.viewTransitionName = '')); named = []; };
const visible = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth; };
function nameEl(el, name) { if (!el || named.some((n) => n.style.viewTransitionName === name)) return; el.style.viewTransitionName = name; named.push(el); }
function tagKeys(keys) {
  keys.forEach((k) => {
    const [kind] = k.split(':');
    const el = $$(`[data-vt="${k}"]`).find(visible);
    nameEl(el, `vt-${kind}`);
  });
}
function transition(update, srcEl) {
  if (!document.startViewTransition || RM.matches) {
    update();
    $('#view').classList.add('enter-fallback');
    return;
  }
  clearNames();
  let keys = [];
  if (srcEl?.dataset.vt) { keys = [srcEl.dataset.vt]; nameEl(srcEl, `vt-${srcEl.dataset.vt.split(':')[0]}`); }
  else if (route?.name === 'film') {
    $$('.film [data-vt]').forEach((el) => { keys.push(el.dataset.vt); nameEl(el, `vt-${el.dataset.vt.split(':')[0]}`); });
  }
  let ran = false;
  const once = () => { if (ran) return; ran = true; clearNames(); update(); tagKeys(keys); };
  const t = document.startViewTransition(once);
  // never let a stalled capture (background tab, busy GPU) block navigation
  setTimeout(() => { if (ran) return; try { t.skipTransition(); } catch { /* already done */ } setTimeout(once, 200); }, 450);
  t.ready.catch(() => {});
  t.updateCallbackDone.catch((e) => console.warn('[vt]', e));
  t.finished.catch(() => {}).then(clearNames);
}
let pendingHash = null, pendingAt = 0;
function go(hash, srcEl, { replace = false } = {}) {
  if (hash === pendingHash && performance.now() - pendingAt < 1200) return;
  if (hash === location.hash && !replace) { window.scrollTo({ top: 0, behavior: RM.matches ? 'auto' : 'smooth' }); return; }
  navDepth++; pendingHash = hash; pendingAt = performance.now();
  transition(() => {
    pendingHash = null;
    if (replace) history.replaceState(null, '', hash); else history.pushState(null, '', hash);
    if (overlay.open) closeOverlay({ instant: true, keepHistory: true });
    render();
  }, srcEl);
}
function goBack() { if (navDepth > 0) history.back(); else go('#/today'); }
addEventListener('popstate', () => {
  if (overlay.open) { closeOverlay({ viaPop: true }); return; }
  if (parse().hash === route?.hash) return;
  navDepth = Math.max(0, navDepth - 1);
  transition(() => render({ restore: true }));
});
let scrollHook = null, scrollRaf = 0;
addEventListener('scroll', () => { if (scrollHook && !scrollRaf) scrollRaf = requestAnimationFrame(() => { scrollRaf = 0; scrollHook?.(); }); }, { passive: true });

// ───────────────────────── TODAY
function Today(view, alive) {
  const now = new Date();
  const dateStr = now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  const word = now.getHours() >= 16 || now.getHours() < 4 ? 'Tonight' : 'Today';
  view.innerHTML = `<div class="today">
    <header class="topbar"><div><p class="date">${dateStr}</p><h1 class="display">${word}</h1></div>
      <button class="icon-btn tap" type="button" data-open-search aria-label="Search"><svg><use href="#i-search"/></svg></button></header>
    <div class="marquee-wrap">
      <div class="marquee" id="marquee" tabindex="0" role="region" aria-roledescription="carousel" aria-label="Now showing: picks from your watchlist">
        <div class="slide sk" aria-hidden="true"></div><div class="slide sk" aria-hidden="true"></div>
      </div>
      <div class="ticks" id="ticks" aria-label="Choose slide"></div>
    </div>
    <a class="stubline tap" id="stubline" href="#/diary" aria-label="Your November in film, open diary"><span class="big">—</span><p>Loading your month…</p><span class="perf">Diary →</span></a>
    ${shelf('sh-continue', 'Continue <em>watching</em>')}
    ${shelf('sh-recent', 'Recently <em>logged</em>')}
    ${shelf('sh-trend', 'Trending <em>this week</em>')}
    ${shelf('sh-because', 'Because you loved <em>Parasite</em>')}
  </div>`;
  $$('.shelf', view).forEach(rowNav);
  $('#sh-continue .row', view).innerHTML = Array.from({ length: 3 }, () => '<div class="ccard"><div class="cimg sk"></div><div class="sk sk-line" style="width:60%"></div></div>').join('');

  // hero carousel
  const wl = want('watchlist', () => settle(WATCHLIST.map((w) => full(w.type, w.id).then(async (d) => { const it = items.get(keyOf(w)); return { w, d, it, pal: await palFor(it) }; }))));
  let unbind = null;
  fill($('#marquee', view), wl, (list, anim) => {
    const m = $('#marquee', view);
    m.innerHTML = list.map((x, i) => slideHTML(x, i, list.length)).join('');
    $('#ticks', view).innerHTML = list.map((x, i) => `<button type="button" aria-label="Show ${esc(x.it.title)}" data-i="${i}"></button>`).join('');
    if (anim && !RM.matches) $$('.slide', m).forEach((s, i) => s.animate([{ opacity: 0, transform: 'translateX(40px) scale(.97)' }, { opacity: 1, transform: 'none' }], { duration: 700, delay: i * 70, easing: OUT, fill: 'backwards' }));
    unbind = bindMarquee(m, $('#ticks', view), list);
  }, alive, () => { $('#marquee', view).innerHTML = errBox(); });

  // stats stub
  const dl = want('diary', loadDiary);
  fill($('#stubline', view), dl, () => {
    const nov = DIARY.filter((d) => d.date.startsWith('2026-11'));
    let mins = 0;
    nov.forEach((d) => { const f = peekFull(d.type, d.id); mins += f?.runtime || (f?.episode_run_time?.[0] || 0); });
    const avg = nov.reduce((a, d) => a + d.rating, 0) / (nov.length || 1);
    $('#stubline', view).innerHTML = `<span class="big">${nov.length}</span><p><b>logged in November</b><br>${Math.floor(mins / 60)}h ${mins % 60}m watched · avg ${avg.toFixed(1)}★</p><span class="perf">Diary →</span>`;
  }, alive, () => {});

  // continue watching
  const cw = want('continue', () => settle(CONTINUE.map((c) => full(c.type, c.id).then(async (d) => ({ c, d, it: items.get(keyOf(c)), pal: await palFor(items.get(keyOf(c))) })))));
  fill($('#sh-continue', view), cw, (list, anim) => {
    $('#sh-continue .row', view).innerHTML = list.map(({ c, it, pal }, i) => `<a class="ccard tap ${anim ? 'pop-in' : ''}" style="--d:${i};${palStyle(pal)}" href="#/film/${it.type}/${it.id}">
      <div class="cimg"><img class="fade" ${vt('backdrop', it.key)} src="${IMG(it.backdrop, BD())}" alt="${esc(it.title)} still" loading="lazy">
      <span class="cplay" aria-hidden="true"><svg><use href="#i-play"/></svg></span><span class="cep">S${c.s} · E${c.e}</span><div class="cprog" aria-hidden="true"><i style="--p:${c.p}"></i></div></div>
      <div class="ptitle">${esc(it.title)}</div><div class="psub">${c.left}</div></a>`).join('');
  }, alive, () => { $('#sh-continue .row', view).innerHTML = errBox(); });

  // recently logged
  fill($('#sh-recent', view), dl, (_, anim) => {
    const seen = new Set();
    const recent = [...DIARY].sort((a, b) => b.date.localeCompare(a.date)).filter((d) => { const k = keyOf(d); if (seen.has(k)) return false; seen.add(k); return items.has(k); }).slice(0, 12);
    $('#sh-recent .row', view).innerHTML = recent.map((d, i) => posterCard(items.get(keyOf(d)), { cls: anim ? 'pop-in' : '', sub: `<span class="stars">${stars(d.rating)}</span>${d.liked ? '<svg aria-label="Liked"><use href="#i-heart"/></svg>' : ''}<span>${fmtDay(d.date)}</span>` }).replace('class="pcard', `style="--d:${i}" class="pcard`)).join('');
  }, alive, () => { $('#sh-recent .row', view).innerHTML = errBox(); });

  // trending
  const tr = want('trending', () => tmdb('trending/movie/week').then((j) => j.results.map((r) => norm(r, 'movie'))));
  fill($('#sh-trend', view), tr, (list, anim) => {
    $('#sh-trend .row', view).innerHTML = list.slice(0, 10).map((it, i) => `<div class="rank ${anim ? 'pop-in' : ''}" style="--d:${i}"><span class="num" aria-hidden="true">${i + 1}</span>${posterCard(it, { sub: it.year })}</div>`).join('');
  }, alive, () => { $('#sh-trend .row', view).innerHTML = errBox(); });

  // because you liked
  const bc = want('because', () => full(BECAUSE.type, BECAUSE.id).then((d) => (d.recommendations?.results || []).filter((r) => r.poster_path).map((r) => norm(r, 'movie'))));
  fill($('#sh-because', view), bc, (list, anim) => {
    $('#sh-because .row', view).innerHTML = list.slice(0, 14).map((it, i) => posterCard(it, { sub: it.year, cls: anim ? 'pop-in' : '' }).replace('class="pcard', `style="--d:${i}" class="pcard`)).join('');
  }, alive, () => { $('#sh-because .row', view).innerHTML = errBox(); });

  view.addEventListener('click', (e) => { if (e.target.closest('[data-retry]')) { loads.clear(); render(); } });
  return () => { unbind?.(); setFab(null); };
}

function slideHTML({ w, d, it, pal }, i, n) {
  const logo = pickLogo(d);
  const meta = metaLine(d, it).join(' · ');
  const href = `#/film/${it.type}/${it.id}`;
  return `<article class="slide" data-vt-scope style="${palStyle(pal)}" data-i="${i}" aria-roledescription="slide" aria-label="${i + 1} of ${n}: ${esc(it.title)}">
    <a class="slide-art" href="${href}" tabindex="-1" aria-hidden="true"><img ${vt('backdrop', it.key)} src="${IMG(it.backdrop, BD())}" alt="" ${i > 1 ? 'loading="lazy"' : ''}></a>
    <div class="slide-body">
      <p class="slide-kicker"><span class="dot"></span>On your watchlist · since ${fmtDay(w.added)}</p>
      <h2 style="margin:0">${logo ? `<img class="slide-logo" src="${IMG(logo, 'w500')}" alt="${esc(it.title)}">` : `<span class="display slide-title">${esc(it.title)}</span>`}</h2>
      ${d.tagline ? `<p class="slide-tag">${esc(d.tagline)}</p>` : ''}
      <p class="slide-meta">${esc(meta)}</p>
      <div class="slide-actions"><button type="button" class="btn btn-tint tap" data-log="${it.key}"><svg><use href="#i-plus"/></svg>Log it</button><a class="btn btn-glass tap" href="${href}">Details</a></div>
    </div></article>`;
}

let marqueeAt = 0;
function bindMarquee(m, ticks, list) {
  const slides = $$('.slide', m);
  if (!slides.length) return null;
  const base = slides[0].offsetLeft;
  let active = -1, raf = 0;
  const step = () => (slides[1] ? slides[1].offsetLeft - slides[0].offsetLeft : slides[0].offsetWidth);
  const update = () => {
    raf = 0;
    const sl = m.scrollLeft, w = step();
    if (!RM.matches) slides.forEach((s) => {
      const p = clamp((s.offsetLeft - base - sl) / w, -1.5, 1.5);
      const img = s.querySelector('.slide-art img'); if (img) img.style.transform = `translate3d(${(-clamp(p, -1, 1) * 11).toFixed(2)}%,0,0)`;
      const body = s.querySelector('.slide-body'); if (body) { body.style.transform = `translate3d(${(p * 60).toFixed(1)}px,0,0)`; body.style.opacity = (1 - Math.min(1, Math.abs(p)) * 0.85).toFixed(3); }
    });
    const idx = clamp(Math.round(sl / w), 0, slides.length - 1);
    if (idx !== active) {
      active = idx;
      $$('button', ticks).forEach((b, i) => b.setAttribute('aria-current', String(i === idx)));
      setScene(list[idx].it); setFab(list[idx].it);
    }
  };
  const onScroll = () => { marqueeAt = m.scrollLeft / step(); if (!raf) raf = requestAnimationFrame(update); };
  if (marqueeAt) m.scrollLeft = Math.round(marqueeAt) * step();
  m.addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll);
  const toIdx = (i) => m.scrollTo({ left: clamp(i, 0, slides.length - 1) * step(), behavior: RM.matches ? 'auto' : 'smooth' });
  ticks.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) toIdx(+b.dataset.i); });
  m.addEventListener('keydown', (e) => { if (e.target !== m) return; if (e.key === 'ArrowRight') { e.preventDefault(); toIdx(active + 1); } if (e.key === 'ArrowLeft') { e.preventDefault(); toIdx(active - 1); } });
  update();
  return () => removeEventListener('resize', onScroll);
}

// ───────────────────────── FILM
function Film(view, type, id, alive) {
  const key = `${type}:${id}`;
  let it = items.get(key);
  view.innerHTML = `<article class="film" aria-busy="true">
    <div class="film-hero"><div class="film-bd" id="fbd">${it?.backdrop ? `<img ${vt('backdrop', key)} src="${IMG(it.backdrop, BD())}" alt="">` : '<div class="sk" style="position:absolute;inset:0;border-radius:0"></div>'}</div></div>
    <div class="film-top"><button type="button" class="icon-btn tap" data-back aria-label="Back"><svg><use href="#i-back"/></svg></button><button type="button" class="icon-btn tap" data-open-search aria-label="Search"><svg><use href="#i-search"/></svg></button></div>
    <div class="film-body">
      <div class="film-head">
        <div class="film-poster pimg">${it?.poster ? `<img ${vt('poster', key)} src="${IMG(it.poster)}" alt="${esc(it.title)} poster">` : ''}</div>
        <div class="film-titles" id="ftitles">${it ? `<h1 class="display film-title">${esc(it.title)}</h1><p class="film-meta">${esc(it.year)}</p>` : '<div class="sk" style="height:80px;width:70%"></div><div class="sk sk-line" style="width:40%;margin-top:12px"></div>'}</div>
      </div>
      <div class="film-actions">
        <button type="button" class="btn btn-log tap" data-log="${key}"><svg><use href="#i-plus"/></svg>Log it</button>
        <a class="btn btn-glass tap" id="ftrailer" aria-disabled="true" tabindex="-1" style="opacity:.4"><svg><use href="#i-play"/></svg>Trailer</a>
        <button type="button" class="btn btn-glass tap" id="fwl" aria-pressed="${inWatchlist(key)}" aria-label="Watchlist"><svg><use href="#i-clock"/></svg><span>${inWatchlist(key) ? 'Saved' : 'Later'}</span></button>
      </div>
      <div class="film-lower">
        <div class="film-main" id="fmain"><div class="sk sk-line" style="width:90%;margin-top:24px"></div><div class="sk sk-line" style="width:84%;margin-top:10px"></div><div class="sk sk-line" style="width:60%;margin-top:10px"></div></div>
        <div class="film-side" id="fside"></div>
      </div>
      <section class="f-section" id="fmore"><h2>More <em>like this</em></h2><div class="row">${skRow(6)}</div></section>
    </div></article>`;
  paintHistory(view, key);
  if (it) { setScene(it); setFab(it); }

  const bd = $('#fbd', view);
  scrollHook = () => { if (RM.matches) return; const y = scrollY; if (y < innerHeight) bd.style.transform = `translate3d(0,${(y * 0.42).toFixed(1)}px,0) scale(${(1 + y * 0.0004).toFixed(4)})`; };

  const paint = (d) => {
    it = items.get(key);
    document.title = `${it.title} · Intertitle`;
    $('.film', view).removeAttribute('aria-busy');
    if (!$('#fbd img', view) && it.backdrop) { bd.innerHTML = `<img class="fade" ${vt('backdrop', key)} src="${IMG(it.backdrop, BD())}" alt="">`; }
    const pw = $('.film-poster', view);
    if (!$('img', pw) && it.poster) pw.innerHTML = `<img class="fade" ${vt('poster', key)} src="${IMG(it.poster)}" alt="${esc(it.title)} poster">`;
    // sharpen poster after the morph
    const pimg = $('img', pw);
    if (pimg && it.poster && DESK.matches) { const hi = new Image(); hi.onload = () => { if (alive()) pimg.src = hi.src; }; setTimeout(() => (hi.src = IMG(it.poster, 'w500')), 700); }
    const logo = pickLogo(d);
    const meta = metaLine(d, it);
    $('#ftitles', view).innerHTML = `<h1 class="display film-title" ${logo ? 'style="margin:0"' : ''}>${logo ? `<img class="film-logo" src="${IMG(logo, 'w500')}" alt="${esc(it.title)}">` : esc(it.title)}</h1>
      <p class="film-meta">${meta.map((m, i) => (i === meta.length - 1 && director(d) ? `<b>${esc(m)}</b>` : esc(m))).join('<span class="sep">·</span>')}</p>`;
    const vids = (d.videos?.results || []).filter((v) => v.site === 'YouTube');
    const tr = vids.find((v) => v.type === 'Trailer' && v.official) || vids.find((v) => v.type === 'Trailer') || vids.find((v) => v.type === 'Teaser');
    const ta = $('#ftrailer', view);
    if (tr) { ta.href = `https://www.youtube.com/watch?v=${tr.key}`; ta.target = '_blank'; ta.rel = 'noopener'; ta.removeAttribute('aria-disabled'); ta.removeAttribute('tabindex'); ta.style.opacity = ''; ta.setAttribute('aria-label', `Watch trailer on YouTube (opens new tab)`); }
    else { ta.querySelector('svg').remove(); ta.lastChild.textContent = 'No trailer'; }

    const cast = (d.credits?.cast || []).slice(0, 16);
    $('#fmain', view).innerHTML = `
      ${d.tagline ? `<p class="film-tagline rise">${esc(d.tagline)}</p>` : ''}
      <p class="film-ov rise" style="--d:1">${esc(d.overview || 'No synopsis yet.')}</p>
      <div class="chiprow rise" style="--d:2">${(d.genres || []).map((g) => `<span class="gchip">${esc(g.name)}</span>`).join('')}</div>
      ${cast.length ? `<section class="f-section rise" style="--d:3"><h2>The <em>cast</em></h2><div class="row">${cast.map((c) => `<div class="cast"><div class="face">${c.profile_path ? `<img class="fade" src="${IMG(c.profile_path, 'w185')}" alt="${esc(c.name)}" loading="lazy">` : esc(c.name.split(' ').map((s) => s[0]).slice(0, 2).join(''))}</div><b>${esc(c.name)}</b><span>${esc(c.character || c.roles?.[0]?.character || '')}</span></div>`).join('')}</div></section>` : ''}`;

    const wp = d['watch/providers']?.results || {};
    const region = wp.IN && (wp.IN.flatrate || wp.IN.rent || wp.IN.buy) ? 'IN' : wp.US ? 'US' : null;
    const R = region ? wp[region] : null;
    const line = (k, list) => (list?.length ? `<div class="prov-line"><span class="k">${k}</span>${list.slice(0, 4).map((p) => `<span class="prov"><img src="${IMG(p.logo_path, 'w92')}" alt="">${esc(p.provider_name)}</span>`).join('')}</div>` : '');
    $('#fside', view).insertAdjacentHTML('beforeend', `<section class="f-section rise" style="--d:2"><h2>Where to <em>watch</em></h2>
      ${R ? `<div class="providers">${line('Stream', R.flatrate)}${line('Rent', R.rent)}${line('Buy', R.buy)}</div><p class="region">${region === 'IN' ? 'Availability in India' : 'Not listed in India · showing the US'} · data by JustWatch</p>` : '<p class="nolog">Not streaming in India or the US right now.</p>'}
    </section>`);

    const recs = (d.recommendations?.results || []).filter((r) => r.poster_path).map((r) => norm(r, type)).slice(0, 14);
    $('#fmore .row', view).innerHTML = recs.length ? recs.map((r, i) => posterCard(r, { sub: r.year, cls: 'pop-in' }).replace('class="pcard', `style="--d:${i}" class="pcard`)).join('') : '<p class="nolog" style="margin:0 var(--gutter)">Nothing similar on record.</p>';
    hydrate(view);
    setScene(it); setFab(it);
  };
  const cached = peekFull(type, id);
  if (cached) paint(cached);
  else full(type, id).then((d) => alive() && paint(d)).catch((e) => {
    if (!alive()) return;
    $('#fmain', view).innerHTML = `<div class="err" style="margin:24px 0"><span>${e.status === 404 ? "We couldn't find that title." : "Couldn't load this title."}</span>${e.status === 404 ? '<a class="btn btn-glass tap" href="#/today">Back to Today</a>' : '<button type="button" class="tap" data-retry>Retry</button>'}</div>`;
    $('#fmore', view).remove();
  });
  view.addEventListener('click', (e) => {
    if (e.target.closest('[data-retry]')) render();
    if (e.target.closest('#fwl')) {
      const b = $('#fwl', view); const on = b.getAttribute('aria-pressed') !== 'true';
      if (on) WATCHLIST.push({ type, id, added: isoToday() }); else WATCHLIST.splice(WATCHLIST.findIndex((w) => keyOf(w) === key), 1);
      loads.delete('watchlist');
      b.setAttribute('aria-pressed', on); b.querySelector('span').textContent = on ? 'Saved' : 'Later';
      if (!RM.matches) b.animate([{ transform: 'scale(.9)' }, { transform: 'scale(1.06)' }, { transform: 'none' }], { duration: 420, easing: SPRING });
      toast(on ? 'Added to your watchlist' : 'Removed from your watchlist');
    }
  });
  return () => { scrollHook = null; setFab(null); };
}
function paintHistory(view, key) {
  const side = $('#fside', view); if (!side) return;
  const h = diaryFor(key);
  const html = `<section class="f-section" id="fhist"><h2>Your <em>diary</em></h2>${h.length ? `<div class="history">${h.map((d) => { const [y, m, dd] = d.date.split('-'); return `<div class="hrow"><div class="d"><b>${+dd}</b><small>${MONTHS[+m - 1]} ${y.slice(2)}</small></div><div><div class="s"><span class="stars" aria-label="${d.rating} stars">${stars(d.rating)}</span>${d.liked ? '<span class="tag like"><svg><use href="#i-heart"/></svg>Liked</span>' : ''}${d.rewatch ? '<span class="tag"><svg><use href="#i-repeat"/></svg>Rewatch</span>' : ''}</div>${d.review ? `<q>${esc(d.review)}</q>` : ''}</div></div>`; }).join('')}</div>` : '<p class="nolog">Not in your diary yet. Hit <b>Log it</b> when the credits roll.</p>'}</section>`;
  const old = $('#fhist', side);
  if (old) old.outerHTML = html; else side.insertAdjacentHTML('afterbegin', html);
}

// ───────────────────────── DIARY
function Diary(view, alive) {
  view.innerHTML = `<div class="diary"><header class="topbar"><div><p class="date">${DIARY.length} entries · since 2025</p><h1 class="display">Diary</h1></div><button class="icon-btn tap" type="button" data-open-search aria-label="Search"><svg><use href="#i-search"/></svg></button></header><div id="dlist">${Array.from({ length: 5 }, () => '<div class="drow"><div class="sk" style="height:36px"></div><div class="pimg sk"></div><div><div class="sk sk-line" style="width:50%"></div></div></div>').join('')}</div></div>`;
  fill($('#dlist', view), want('diary', loadDiary), (_, anim) => {
    const groups = new Map();
    [...DIARY].sort((a, b) => b.date.localeCompare(a.date)).forEach((d) => { const k = d.date.slice(0, 7); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(d); });
    let i = 0;
    $('#dlist', view).innerHTML = [...groups].map(([ym, list]) => {
      const [y, m] = ym.split('-');
      return `<section class="month"><div class="month-h"><h2 class="display">${MONTHS_L[+m - 1]}</h2><span>${y} · ${list.length} ${list.length > 1 ? 'entries' : 'entry'}</span></div>
      ${list.map((d) => { const it = items.get(keyOf(d)); if (!it) return ''; const dd = new Date(d.date + 'T12:00'); return `<a class="drow tap ${anim ? 'rise' : ''}" style="--d:${Math.min(i++, 10)}" href="#/film/${it.type}/${it.id}">
        <div class="day">${dd.getDate()}<small>${dd.toLocaleDateString('en-GB', { weekday: 'short' }).toUpperCase()}</small></div>
        <div class="pimg"><img class="fade" ${vt('poster', it.key)} src="${IMG(it.poster, 'w185')}" alt="${esc(it.title)} poster" loading="lazy"></div>
        <div><b>${esc(it.title)}</b> <span class="muted" style="font-size:13px">${it.year}</span>
        <div class="meta"><span class="stars" aria-label="${d.rating} stars">${stars(d.rating)}</span>${d.liked ? '<svg class="like" aria-label="Liked"><use href="#i-heart"/></svg>' : ''}${d.rewatch ? '<svg aria-label="Rewatch"><use href="#i-repeat"/></svg>' : ''}${it.type === 'tv' ? '<span>Series</span>' : ''}</div>
        ${d.review ? `<q>${esc(d.review)}</q>` : ''}</div></a>`; }).join('')}</section>`;
    }).join('');
    const first = items.get(keyOf([...DIARY].sort((a, b) => b.date.localeCompare(a.date))[0]));
    setScene(first);
  }, alive, () => { $('#dlist', view).innerHTML = errBox(); });
  view.addEventListener('click', (e) => { if (e.target.closest('[data-retry]')) { loads.delete('diary'); render(); } });
  return null;
}

// ───────────────────────── SEARCH (shared component for page + overlay)
const resultCache = new Map();
const recent = { get: () => store.get('mq.recent', []), add(q) { q = q.trim(); if (q.length < 2) return; store.set('mq.recent', [q, ...recent.get().filter((x) => fold(x) !== fold(q))].slice(0, 8)); }, del(q) { store.set('mq.recent', recent.get().filter((x) => x !== q)); }, clear() { store.set('mq.recent', []); } };

function createSearch({ inOverlay = false } = {}) {
  const el = document.createElement('div');
  el.className = 'search';
  const st = { q: '', type: 'all', decade: null, genre: null, diary: false, raw: null, ctrl: null, timer: 0, seq: 0, err: null, topKey: null, zeroBuilt: false };
  el.innerHTML = `
    ${inOverlay ? '' : '<h1 class="display search-title">Search</h1>'}
    <div class="search-head">
      <div class="sfield" role="search"><svg aria-hidden="true"><use href="#i-search"/></svg>
        <input type="search" enterkeyhint="search" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Films, shows, people…" aria-label="Search films and shows" aria-controls="${inOverlay ? 'ov' : 'pg'}-results">
        <button class="clear tap" type="button" aria-label="Clear search"><svg><use href="#i-close"/></svg></button>
        ${inOverlay ? '<kbd class="esc-k">esc</kbd>' : ''}<span class="sprog" aria-hidden="true"></span></div>
      ${inOverlay ? '<button class="icon-btn close tap" type="button" data-close-overlay aria-label="Close search"><svg><use href="#i-close"/></svg></button>' : ''}
    </div>
    <div class="logmode" hidden>Pick what you watched. Tap it to log.</div>
    <div class="chips" role="toolbar" aria-label="Filters">
      ${[['all', 'All'], ['movie', 'Films'], ['tv', 'Shows']].map(([v, l]) => `<button type="button" class="chip tap" data-f="type" data-v="${v}" aria-pressed="${v === 'all'}">${l}</button>`).join('')}
      <span class="chip-sep"></span>
      <button type="button" class="chip tap" data-f="diary" aria-pressed="false"><svg><use href="#i-diary"/></svg>On my diary</button>
      <span class="chip-sep"></span>
      ${DECADES.map((d) => `<button type="button" class="chip tap" data-f="decade" data-v="${d}" aria-pressed="false">${d >= 2000 ? d + 's' : "'" + String(d).slice(2) + 's'}</button>`).join('')}
      <span class="chip-sep"></span>
      ${GENRES.map(([g, n]) => `<button type="button" class="chip tap" data-f="genre" data-v="${g}" aria-pressed="false">${n}</button>`).join('')}
    </div>
    <div class="s-zero"></div>
    <div class="s-results" id="${inOverlay ? 'ov' : 'pg'}-results" hidden>
      <div class="s-err"></div>
      <div class="s-section dsec" hidden><p class="s-label">On your diary</p><div class="dmatch"></div></div>
      <div class="s-section topsec" hidden><p class="s-label">Top result</p><div class="topslot"></div></div>
      <div class="s-section gridsec"><p class="s-label"><span class="glabel">Films &amp; shows</span><span class="gcount"></span></p><div class="rgrid"></div></div>
      <div class="emptyslot"></div>
    </div>`;
  const input = $('input', el), field = $('.sfield', el), zero = $('.s-zero', el), res = $('.s-results', el), grid = $('.rgrid', el);

  const setLoading = (on) => field.classList.toggle('loading', on);
  const hasFilters = () => st.type !== 'all' || st.decade || st.genre || st.diary;
  const reqKey = () => {
    if (st.q) return `q:${fold(st.q)}`;
    if (st.genre || st.decade) return `d:${st.type === 'tv' ? 'tv' : 'movie'}:${st.genre || ''}:${st.decade || ''}`;
    if (st.diary) return 'diary';
    return null;
  };
  async function fetchFor(key, signal) {
    if (key === 'diary') { await want('diary', loadDiary).p; return { items: [...new Set(DIARY.map(keyOf))].map((k) => items.get(k)).filter(Boolean) }; }
    if (key.startsWith('q:')) {
      const j = await tmdb('search/multi', { query: st.q.trim(), include_adult: 'false' }, { signal });
      const out = [], seen = new Set();
      for (const r of j.results) {
        if (r.media_type === 'person') { (r.known_for || []).forEach((k) => { if (k.media_type === 'person') return; const it = norm(k); if (!seen.has(it.key)) { seen.add(it.key); out.push({ ...it, via: r.name }); } }); continue; }
        const it = norm(r); if (!seen.has(it.key)) { seen.add(it.key); out.push(it); }
      }
      return { items: out, total: j.total_results };
    }
    const [, t, g, dec] = key.split(':');
    const p = { sort_by: 'popularity.desc', 'vote_count.gte': '80', include_adult: 'false' };
    if (g) p.with_genres = t === 'tv' ? TVG[g] || g : g;
    if (dec) { const f = t === 'tv' ? 'first_air_date' : 'primary_release_date'; p[`${f}.gte`] = `${dec}-01-01`; p[`${f}.lte`] = `${+dec + 9}-12-31`; }
    const j = await tmdb(`discover/${t}`, p, { signal });
    return { items: j.results.map((r) => norm(r, t)), total: j.total_results };
  }
  const score = (it, q) => {
    const t = fold(it.title), qq = fold(q); let s = 0;
    if (t === qq) s += 6; else if (t.startsWith(qq)) s += 3; else if (t.includes(qq)) s += 1.2;
    s += Math.log10(it.votes + 1) * 0.9 + Math.log10(it.pop + 1) * 0.4 + (onDiary(it.key) ? 1 : 0) - (it.via ? 2.5 : 0) - (it.poster ? 0 : 3);
    return s;
  };
  const matchG = (it, g) => it.genres.includes(g) || (TVG[g] && it.genres.includes(TVG[g]));
  const compute = (list) => list.filter((it) => (st.type === 'all' || it.type === st.type) && (!st.decade || (it.year && Math.floor(+it.year / 10) * 10 === st.decade)) && (!st.genre || matchG(it, st.genre)) && (!st.diary || onDiary(it.key)));

  function schedule() {
    clearTimeout(st.timer);
    st.q = input.value;
    field.classList.toggle('has-q', !!st.q);
    paintDiaryMatches();
    const key = reqKey();
    if (!key) { st.ctrl?.abort(); st.seq++; setLoading(false); showZero(); return; }
    if (resultCache.has(key)) { st.ctrl?.abort(); st.seq++; setLoading(false); st.raw = resultCache.get(key); st.err = null; paint(); return; }
    setLoading(true);
    if (!st.raw) { showResults(); paintSkeleton(); }
    st.timer = setTimeout(run, 120);
  }
  async function run() {
    st.ctrl?.abort();
    const ctrl = (st.ctrl = new AbortController()), seq = ++st.seq, key = reqKey();
    if (!key) return;
    try {
      const raw = await fetchFor(key, ctrl.signal);
      if (seq !== st.seq) return;
      resultCache.set(key, raw); st.raw = raw; st.err = null; paint();
    } catch (e) {
      if (e.name === 'AbortError' || seq !== st.seq) return;
      st.err = e; paint();
    } finally { if (seq === st.seq) setLoading(false); }
  }
  function showZero() {
    res.hidden = true; zero.hidden = false;
    if (!st.zeroBuilt) buildZero();
    else paintRecent();
    if (inOverlay && overlay.prevScene) setScene(overlay.prevScene);
  }
  function showResults() { zero.hidden = true; res.hidden = false; }
  function paintSkeleton() {
    $('.topsec', el).hidden = !st.q;
    $('.topslot', el).innerHTML = '<div class="top sk" style="min-height:172px"></div>';
    grid.innerHTML = skRow(9);
  }
  function paintDiaryMatches() {
    const q = fold(st.q), sec = $('.dsec', el);
    if (q.length < 1) { sec.hidden = true; return; }
    const seen = new Set();
    const hits = DIARY.filter((d) => { const k = keyOf(d), it = items.get(k); if (!it || seen.has(k)) return false; seen.add(k); return fold(it.title).includes(q); });
    sec.hidden = !hits.length;
    $('.dmatch', sec).innerHTML = hits.slice(0, 8).map((d) => { const it = items.get(keyOf(d)); const last = diaryFor(it.key)[0]; return `<a class="dm tap" href="#/film/${it.type}/${it.id}" data-key="${it.key}"><img src="${IMG(it.poster, 'w92')}" alt=""><div><b>${esc(it.title)}</b><span class="stars">${stars(last.rating)}</span> <span class="muted">${fmtDay(last.date)}</span></div></a>`; }).join('');
  }
  function paint() {
    showResults();
    $('.s-err', el).innerHTML = st.err ? `<div class="err" style="margin-top:18px"><span>Search hiccup: ${esc(st.err.message)}. ${st.raw ? 'Showing your last results.' : ''}</span><button type="button" class="tap" data-sretry>Retry</button></div>` : '';
    if (!st.raw) { grid.innerHTML = ''; $('.topsec', el).hidden = true; return; }
    let list = compute(st.raw.items);
    if (st.q) list = list.map((it, i) => [it, score(it, st.q) - i * 0.02]).sort((a, b) => b[1] - a[1]).map(([it]) => it);
    const top = st.q ? list[0] : null;
    const rest = (top ? list.slice(1) : list).filter((it) => it.poster).slice(0, 36);
    // top result
    const ts = $('.topsec', el);
    ts.hidden = !top;
    if (top && top.key !== st.topKey) {
      st.topKey = top.key;
      const last = diaryFor(top.key)[0];
      $('.topslot', el).innerHTML = `<a class="top tap" href="#/film/${top.type}/${top.id}" data-key="${top.key}">
        <div class="top-bg">${top.backdrop ? `<img class="fade" src="${IMG(top.backdrop, 'w780')}" alt="">` : ''}</div>
        <div class="pimg">${top.poster ? `<img class="fade" ${vt('poster', top.key)} src="${IMG(top.poster)}" alt="${esc(top.title)} poster">` : ''}</div>
        <div><p class="eyebrow">${top.type === 'tv' ? 'Series' : 'Film'}${top.via ? ' · via ' + esc(top.via) : ''}</p><h3>${esc(top.title)}</h3><p>${esc(top.year || 'Unreleased')}</p>
        ${top.overview ? `<p class="ov">${esc(top.overview)}</p>` : ''}
        ${last ? `<span class="yours"><span class="stars">${stars(last.rating)}</span> you, ${fmtDay(last.date)}</span>` : ''}</div></a>`;
      const card = $('.top', el);
      if (!RM.matches) card.animate([{ opacity: 0.2, transform: 'translateY(6px) scale(.985)' }, { opacity: 1, transform: 'none' }], { duration: 380, easing: OUT });
      const k = top.key;
      palFor(top).then((p) => { if (st.topKey === k) { card.setAttribute('style', palStyle(p)); if (!inOverlay || overlay.open) setScene(top); } });
    } else if (!top) st.topKey = null;
    $('.glabel', el).textContent = st.q ? 'More results' : st.diary && !st.genre && !st.decade ? 'Everything on your diary' : 'Discover';
    $('.gcount', el).textContent = rest.length ? `${rest.length}${st.raw.total > 40 ? '+' : ''}` : '';
    $('.gridsec', el).hidden = !rest.length;
    reconcile(grid, rest);
    $('.emptyslot', el).innerHTML = !list.length && !st.err ? `<div class="empty"><p class="display">Nothing on the reel</p><p>No matches for ${st.q ? `<b>“${esc(st.q)}”</b>` : 'that combination'}${hasFilters() ? ' with these filters' : ''}.</p>${hasFilters() ? '<button type="button" class="btn btn-glass tap" data-clearf>Clear filters</button>' : ''}</div>` : '';
    hydrate(el);
  }
  function reconcile(container, list) {
    const old = new Map($$(':scope > [data-key]', container).map((n) => [n.dataset.key, n]));
    const first = new Map(); old.forEach((n, k) => first.set(k, n.getBoundingClientRect()));
    const next = list.map((it) => {
      let n = old.get(it.key);
      if (n) old.delete(it.key);
      else {
        const t = document.createElement('template');
        const ld = diaryFor(it.key)[0];
        t.innerHTML = posterCard(it, { sub: `${it.year || '—'} · ${it.type === 'tv' ? 'Series' : 'Film'}${it.via ? ' · ' + esc(it.via) : ''}` }).trim();
        n = t.content.firstElementChild;
        if (ld) $('.pimg', n).insertAdjacentHTML('beforeend', `<span class="ondiary">${stars(ld.rating)}</span>`);
        n.dataset.new = '1';
      }
      return n;
    });
    container.replaceChildren(...next);
    if (RM.matches) { next.forEach((n) => delete n.dataset.new); return; }
    let ni = 0;
    next.forEach((n) => {
      if (n.dataset.new) { delete n.dataset.new; n.animate([{ opacity: 0, transform: 'translateY(14px) scale(.95)' }, { opacity: 1, transform: 'none' }], { duration: 460, delay: Math.min(ni++, 14) * 26, easing: OUT, fill: 'backwards' }); return; }
      const f = first.get(n.dataset.key), l = n.getBoundingClientRect();
      const dx = f.left - l.left, dy = f.top - l.top;
      if (Math.abs(dx) > 1 || Math.abs(dy) > 1) n.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: 'none' }], { duration: 480, easing: 'cubic-bezier(.3,1.2,.4,1)' });
    });
  }
  // zero state
  function paintRecent() {
    const r = recent.get(), sec = $('.zrecent', zero); if (!sec) return;
    sec.hidden = !r.length;
    $('.recent', sec).innerHTML = r.map((q) => `<span class="chip"><button type="button" class="tap" data-recent="${esc(q)}" style="min-height:38px">${esc(q)}</button><button type="button" class="x tap" data-del="${esc(q)}" aria-label="Remove ${esc(q)} from recent"><svg><use href="#i-close"/></svg></button></span>`).join('');
  }
  function buildZero() {
    st.zeroBuilt = true;
    zero.innerHTML = `
      <div class="s-section zrecent" hidden><p class="s-label">Recent <button type="button" class="tap" data-clear-recent>Clear</button></p><div class="recent"></div></div>
      <div class="s-section"><p class="s-label">From your diary</p><div class="row zdiary">${skRow(6)}</div></div>
      <div class="zero-cols">
        <div class="s-section"><p class="s-label">Browse by mood</p><div class="moods">${MOODS.map((m) => `<button type="button" class="mood tap" data-mood="${m.g}"><div class="sk" style="position:absolute;inset:0;z-index:-2;border-radius:0"></div><span><b>${m.label}</b><small>${m.sub}</small></span></button>`).join('')}</div></div>
        <div class="s-section"><p class="s-label">Trending this week</p><div class="tlist">${Array.from({ length: 6 }, () => '<div class="trow"><span></span><div class="sk" style="width:46px;height:69px"></div><div class="sk sk-line"></div></div>').join('')}</div></div>
      </div>`;
    paintRecent();
    const zd = $('.zdiary', zero);
    want('diary', loadDiary).p.then(() => {
      const seen = new Set();
      zd.innerHTML = [...DIARY].sort((a, b) => b.date.localeCompare(a.date)).filter((d) => { const k = keyOf(d); if (seen.has(k) || !items.has(k)) return false; seen.add(k); return true; }).slice(0, 10)
        .map((d, i) => posterCard(items.get(keyOf(d)), { sub: `<span class="stars">${stars(d.rating)}</span>`, cls: 'pop-in' }).replace('class="pcard', `style="--d:${i}" class="pcard`)).join('');
      hydrate(zd);
    }).catch(() => { zd.innerHTML = errBox(); });
    tmdb('trending/all/week').then((j) => {
      const list = j.results.filter((r) => r.media_type !== 'person').slice(0, 8).map((r) => norm(r));
      $('.tlist', zero).innerHTML = list.map((it, i) => `<a class="trow tap pop-in" style="--d:${i}" href="#/film/${it.type}/${it.id}" data-key="${it.key}"><span class="n">${i + 1}</span><img class="fade" ${vt('poster', it.key)} src="${IMG(it.poster, 'w185')}" alt="${esc(it.title)} poster" loading="lazy"><span><span class="tt">${esc(it.title)}</span><br><span class="ts">${it.year}</span></span><span class="badge">${it.type === 'tv' ? 'SERIES' : 'FILM'}</span></a>`).join('');
      hydrate(zero);
    }).catch(() => { $('.tlist', zero).innerHTML = errBox(); });
    const used = new Set();
    settle(MOODS.map((m) => tmdb('discover/movie', { with_genres: m.g, sort_by: 'vote_count.desc', include_adult: 'false' }).then((j) => ({ m, j })))).then((rs) => {
      rs.forEach(({ m, j }) => {
        const pick = j.results.find((r) => r.backdrop_path && !used.has(r.id)); if (!pick) return; used.add(pick.id);
        const tile = $(`[data-mood="${m.g}"]`, zero);
        const it = norm(pick, 'movie');
        tile.querySelector('.sk').outerHTML = `<img class="fade" src="${IMG(pick.backdrop_path, 'w780')}" alt="">`;
        tile.querySelector('small').textContent = `${m.sub} · think ${pick.title}`;
        tile.setAttribute('aria-label', `${m.label}: browse ${m.sub}`);
        palFor(it).then((p) => tile.style.setProperty('--mc', css(p.deep.map((v, i) => Math.round(v * 0.4 + p.tint[i] * 0.6)))));
      });
      hydrate(zero);
    });
  }
  function syncChips() {
    $$('.chip[data-f]', el).forEach((c) => {
      const f = c.dataset.f, v = c.dataset.v;
      const on = f === 'type' ? st.type === v : f === 'diary' ? st.diary : String(st[f]) === v;
      c.setAttribute('aria-pressed', String(on));
    });
  }
  function setFilter(f, v) {
    if (f === 'type') st.type = v;
    else if (f === 'diary') st.diary = !st.diary;
    else { const n = +v; st[f] = st[f] === n ? null : n; }
    syncChips(); schedule();
  }
  // events
  input.addEventListener('input', schedule);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); clearTimeout(st.timer); const a = $('.top, .rgrid .pcard', el); recent.add(input.value); if (a && !res.hidden) a.click(); }
    if (e.key === 'ArrowDown') { const a = $('.s-results:not([hidden]) .top, .s-results:not([hidden]) .rgrid .pcard, .s-zero:not([hidden]) a', el); if (a) { e.preventDefault(); a.focus(); } }
  });
  el.addEventListener('click', (e) => {
    const t = e.target;
    const chip = t.closest('.chip[data-f]'); if (chip) { setFilter(chip.dataset.f, chip.dataset.v); if (!RM.matches) chip.animate([{ transform: 'scale(.92)' }, { transform: 'scale(1.05)' }, { transform: 'none' }], { duration: 380, easing: SPRING }); return; }
    if (t.closest('.clear')) { input.value = ''; schedule(); input.focus(); return; }
    const r = t.closest('[data-recent]'); if (r) { input.value = r.dataset.recent; schedule(); input.focus(); return; }
    const d = t.closest('[data-del]'); if (d) { recent.del(d.dataset.del); paintRecent(); return; }
    if (t.closest('[data-clear-recent]')) { recent.clear(); paintRecent(); return; }
    const mood = t.closest('[data-mood]'); if (mood) { st.genre = +mood.dataset.mood; st.type = 'movie'; input.value = ''; syncChips(); schedule(); el.scrollIntoView?.({ block: 'start' }); return; }
    if (t.closest('[data-clearf]')) { st.type = 'all'; st.decade = null; st.genre = null; st.diary = false; syncChips(); schedule(); return; }
    if (t.closest('[data-sretry]')) { run(); return; }
    if (t.closest('a[href^="#/film/"]') && st.q) recent.add(st.q);
  });
  schedule();
  return {
    el, input,
    setQuery(q) { input.value = q; schedule(); },
    focus(select) { input.focus({ preventScroll: true }); if (select) input.select(); },
  };
}

let searchPage = null;
function SearchPage(view, r) {
  if (!searchPage) searchPage = createSearch();
  view.append(searchPage.el);
  const q = r.q.get('q');
  if (q != null && q !== searchPage.input.value) searchPage.setQuery(q);
  if (DESK.matches) requestAnimationFrame(() => searchPage.focus(false));
  setFab(null);
  return null;
}

// ───────────────────────── overlay (search from anywhere)
const overlay = { open: false, inst: null, mode: 'browse', prevScene: null, lastFocus: null };
const ovEl = $('#overlay');
function setInert(on) { ['#view', '.rail', '.dock', '#fab'].forEach((s) => { const n = $(s); if (n) n.inert = on; }); }
function openOverlay({ mode = 'browse' } = {}) {
  if (route?.name === 'search' && mode === 'browse') { searchPage?.focus(true); return; }
  if (!overlay.inst) { overlay.inst = createSearch({ inOverlay: true }); $('#overlayPanel').append(overlay.inst.el); }
  overlay.mode = mode;
  $('.logmode', overlay.inst.el).hidden = mode !== 'log';
  if (overlay.open) { overlay.inst.focus(true); return; }
  overlay.open = true; overlay.lastFocus = document.activeElement;
  overlay.prevScene = items.get(sceneKey) || null;
  ovEl.hidden = false; setInert(true);
  history.pushState({ overlay: true }, '', location.href);
  requestAnimationFrame(() => { ovEl.classList.add('open'); overlay.inst.focus(true); });
}
function closeOverlay({ instant = false, viaPop = false, keepHistory = false } = {}) {
  if (!overlay.open) return;
  overlay.open = false;
  ovEl.classList.remove('open'); setInert(false);
  if (instant) ovEl.hidden = true; else setTimeout(() => { if (!overlay.open) ovEl.hidden = true; }, 420);
  if (!viaPop && !keepHistory && history.state?.overlay) history.back();
  if (!keepHistory && overlay.prevScene) setScene(overlay.prevScene);
  if (!keepHistory) overlay.lastFocus?.focus?.({ preventScroll: true });
}

// ───────────────────────── FAB (contextual)
let fabItem = null;
function setFab(it) {
  const fab = $('#fab');
  if (it?.key === fabItem?.key) return;
  fabItem = it || null;
  fab.classList.toggle('has-thumb', !!(it && it.poster));
  if (it?.poster) $('#fabThumb').src = IMG(it.poster, 'w92');
  $('#fabLabel').textContent = it ? `Log ${it.title}` : 'Log a film';
  fab.setAttribute('aria-label', it ? `Log ${it.title}` : 'Log a film');
  fab.classList.remove('bump'); void fab.offsetWidth; if (!RM.matches) fab.classList.add('bump');
}
$('#fab').addEventListener('click', () => (fabItem ? openLog(fabItem) : openOverlay({ mode: 'log' })));

// ───────────────────────── LOG SHEET
const sheetState = { open: false, it: null, rating: 0, liked: false, rewatch: false, date: isoToday(), lastFocus: null };
const sheetEl = $('#sheet'), rateEl = $('#rate');
const WORDS = { 0.5: 'Dreadful', 1: 'Bad', 1.5: 'Poor', 2: 'Meh', 2.5: 'Mixed', 3: 'Decent', 3.5: 'Good', 4: 'Great', 4.5: 'Superb', 5: 'Masterpiece' };
rateEl.innerHTML = Array.from({ length: 5 }, () => '<span class="rstar"><svg class="o"><use href="#i-star"/></svg><svg class="f"><use href="#i-star"/></svg></span>').join('');
const rstars = $$('.rstar', rateEl);
function setRating(v, { silent = false } = {}) {
  v = clamp(Math.round(v * 2) / 2, 0, 5);
  if (v === sheetState.rating && !silent) return;
  sheetState.rating = v;
  rstars.forEach((s, i) => s.style.setProperty('--f', `${clamp((v - i) * 100, 0, 100)}%`));
  rateEl.setAttribute('aria-valuenow', v);
  rateEl.setAttribute('aria-valuetext', v ? `${v} stars, ${WORDS[v]}` : 'No rating');
  const w = $('#rateWord');
  w.innerHTML = v ? `<span><span class="num">${v % 1 ? v : v + '.0'}</span>${WORDS[v]}</span>` : '<span>Drag across the stars</span>';
  if (silent || RM.matches) return;
  const idx = Math.ceil(v) - 1;
  if (idx >= 0) rstars[idx].animate([{ transform: 'scale(1)' }, { transform: 'scale(1.34) rotate(-10deg)' }, { transform: 'scale(1)' }], { duration: 420, easing: SPRING });
  w.firstElementChild.animate([{ transform: 'translateY(6px)', opacity: 0.3 }, { transform: 'none', opacity: 1 }], { duration: 260, easing: OUT });
  vibe(7);
}
const valueAt = (x) => {
  for (let i = 0; i < rstars.length; i++) {
    const r = rstars[i].getBoundingClientRect();
    if (x < r.right + 2 || i === rstars.length - 1) return x < r.left ? (i === 0 ? 0.5 : i) : i + (x < r.left + r.width / 2 ? 0.5 : 1);
  }
  return 5;
};
let drag = null;
rateEl.addEventListener('pointerdown', (e) => { rateEl.setPointerCapture(e.pointerId); drag = { start: sheetState.rating, moved: false, x: e.clientX }; setRating(valueAt(e.clientX)); });
rateEl.addEventListener('pointermove', (e) => { if (!drag) return; if (Math.abs(e.clientX - drag.x) > 4) drag.moved = true; setRating(valueAt(e.clientX)); });
rateEl.addEventListener('pointerup', (e) => { if (drag && !drag.moved && drag.start === valueAt(e.clientX)) setRating(0); drag = null; });
rateEl.addEventListener('pointercancel', () => (drag = null));
rateEl.addEventListener('keydown', (e) => {
  const m = { ArrowRight: 0.5, ArrowUp: 0.5, ArrowLeft: -0.5, ArrowDown: -0.5 };
  if (e.key in m) { e.preventDefault(); setRating(sheetState.rating + m[e.key]); }
  else if (e.key === 'Home') setRating(0); else if (e.key === 'End') setRating(5);
  else if (/^[1-5]$/.test(e.key)) setRating(+e.key);
});
const toggle = (btn, k) => btn.addEventListener('click', () => { sheetState[k] = !sheetState[k]; btn.setAttribute('aria-pressed', sheetState[k]); if (sheetState[k]) vibe(10); });
toggle($('#likeBtn'), 'liked'); toggle($('#rewatchBtn'), 'rewatch');
$('#dateSeg').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-day]'); if (!b) return;
  sheetState.date = isoToday(+b.dataset.day);
  $$('#dateSeg [role=radio]').forEach((x) => x.setAttribute('aria-checked', String(x === b)));
  $('.seg-date').classList.remove('on'); $('.seg-date span').textContent = 'Pick';
});
$('#dateInput').addEventListener('change', (e) => {
  if (!e.target.value) return;
  sheetState.date = e.target.value;
  $$('#dateSeg [role=radio]').forEach((x) => x.setAttribute('aria-checked', 'false'));
  $('.seg-date').classList.add('on'); $('.seg-date span').textContent = fmtDay(e.target.value);
});

function openLog(it) {
  if (!it) { openOverlay({ mode: 'log' }); return; }
  Object.assign(sheetState, { open: true, it, liked: false, rewatch: onDiary(it.key), date: isoToday(), lastFocus: document.activeElement });
  setRating(0, { silent: true });
  $('#sheetPoster').src = IMG(it.poster, 'w185'); $('#sheetPoster').alt = `${it.title} poster`;
  $('#sheetTitle').textContent = it.title;
  const f = peekFull(it.type, it.id);
  $('#sheetMeta').textContent = (f ? metaLine(f, it) : [it.year]).join(' · ');
  $('#likeBtn').setAttribute('aria-pressed', 'false');
  $('#rewatchBtn').setAttribute('aria-pressed', String(sheetState.rewatch));
  $$('#dateSeg [role=radio]').forEach((x, i) => x.setAttribute('aria-checked', String(i === 0)));
  $('.seg-date').classList.remove('on'); $('.seg-date span').textContent = 'Pick'; $('#dateInput').value = ''; $('#dateInput').max = isoToday();
  $('#reviewInput').value = '';
  $('#saveBtn').disabled = false; $('.sheet').classList.remove('stamping');
  $('#stub').getAnimations().forEach((a) => a.cancel()); $('#stamp').getAnimations().forEach((a) => a.cancel());
  setScene(it);
  sheetEl.hidden = false; setInert(true); sheetEl.style.removeProperty('--drag');
  requestAnimationFrame(() => { sheetEl.classList.add('open'); rateEl.focus({ preventScroll: true }); });
}
function closeSheet() {
  if (!sheetState.open) return;
  sheetState.open = false;
  sheetEl.classList.remove('open'); sheetEl.style.removeProperty('--drag');
  if (!overlay.open) setInert(false);
  setTimeout(() => { if (!sheetState.open) sheetEl.hidden = true; }, 450);
  sheetState.lastFocus?.focus?.({ preventScroll: true });
}
$('#saveBtn').addEventListener('click', async () => {
  const s = sheetState, it = s.it;
  if (!it) return;
  $('#saveBtn').disabled = true;
  const entry = { type: it.type, id: it.id, date: s.date, rating: s.rating, liked: s.liked, rewatch: s.rewatch, review: $('#reviewInput').value.trim() || undefined };
  DIARY.push(entry);
  const [y, m, d] = s.date.split('-');
  $('#stubNo').textContent = `No. ${String(DIARY.length).padStart(4, '0')}`;
  $('#stubTitle').textContent = it.title;
  $('#stubLine').textContent = `${+d} ${MONTHS[+m - 1].toUpperCase()} ${y} · ${s.rating ? stars(s.rating) : 'UNRATED'}${s.liked ? ' · ♥' : ''}`;
  $('#stampDate').textContent = `${+d} ${MONTHS[+m - 1].toUpperCase()} ${y.slice(2)}`;
  if (!RM.matches) {
    $('.sheet').classList.add('stamping');
    const stub = $('#stub'), stamp = $('#stamp');
    stub.animate([{ opacity: 0, transform: 'translateY(80px) rotate(6deg) scale(.86)' }, { opacity: 1, transform: 'translateY(0) rotate(-3deg) scale(1)' }], { duration: 620, easing: SPRING, fill: 'forwards' });
    await sleep(420);
    stamp.animate([{ opacity: 0, transform: 'rotate(-14deg) scale(2.8)' }, { opacity: 1, transform: 'rotate(-14deg) scale(.9)', offset: 0.75 }, { opacity: 1, transform: 'rotate(-14deg) scale(1)' }], { duration: 300, easing: 'cubic-bezier(.55,0,.8,.3)', fill: 'forwards' });
    await sleep(230);
    vibe([14, 40, 20]);
    stub.animate([{ transform: 'rotate(-3deg)' }, { transform: 'translate(-5px,2px) rotate(-4deg)' }, { transform: 'translate(4px,-1px) rotate(-2deg)' }, { transform: 'rotate(-3deg)' }], { duration: 240, easing: 'linear', composite: 'add' });
    await sleep(900);
  }
  closeSheet();
  const y0 = scrollY;
  loads.delete('diary');
  if (route?.name === 'film') paintHistory($('#view'), it.key); else if (route?.name !== 'search') { render(); scrollTo(0, y0); }
  toast(`Logged <b>${esc(it.title)}</b>${s.rating ? ` <span class="stars">${stars(s.rating)}</span>` : ''}`, {
    label: 'Undo', fn: () => { const i = DIARY.lastIndexOf(entry); if (i > -1) DIARY.splice(i, 1); loads.delete('diary'); if (route?.name === 'film') paintHistory($('#view'), it.key); else if (route?.name !== 'search') { const yy = scrollY; render(); scrollTo(0, yy); } toast('Removed from diary'); },
  });
});
// drag sheet down to dismiss (phone)
(() => {
  const g = $('#grabber'); let y0 = null;
  g.addEventListener('pointerdown', (e) => { y0 = e.clientY; g.setPointerCapture(e.pointerId); sheetEl.classList.add('dragging'); });
  g.addEventListener('pointermove', (e) => { if (y0 == null) return; sheetEl.style.setProperty('--drag', `${Math.max(0, e.clientY - y0)}px`); });
  const end = (e) => { if (y0 == null) return; const dy = e.clientY - y0; y0 = null; sheetEl.classList.remove('dragging'); if (dy > 110) closeSheet(); else sheetEl.style.removeProperty('--drag'); };
  g.addEventListener('pointerup', end); g.addEventListener('pointercancel', end);
})();

// ───────────────────────── toast
let toastT = 0;
function toast(html, action) {
  const t = $('#toast');
  t.innerHTML = `<span>${html}</span>${action ? `<button type="button" class="tap">${action.label}</button>` : ''}`;
  if (action) t.querySelector('button').onclick = () => { t.classList.remove('show'); action.fn(); };
  t.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), action ? 5000 : 2600);
}

// ───────────────────────── global input
document.addEventListener('click', (e) => {
  const t = e.target;
  if (t.closest('[data-open-search]')) { e.preventDefault(); openOverlay(); return; }
  if (t.closest('[data-close-overlay]')) { closeOverlay(); return; }
  if (t.closest('[data-close-sheet]')) { closeSheet(); return; }
  if (t.closest('[data-back]')) { goBack(); return; }
  const lg = t.closest('[data-log]'); if (lg) { openLog(items.get(lg.dataset.log)); return; }
  const a = t.closest('a[href^="#/"]');
  if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
  e.preventDefault();
  const href = a.getAttribute('href');
  const inOv = !!a.closest('#overlay');
  if (inOv && overlay.mode === 'log') { const it = items.get(a.dataset.key || href.split('/').slice(2).join(':')); closeOverlay(); setTimeout(() => openLog(it), 60); return; }
  const src = a.querySelector('[data-vt]') || a.closest('[data-vt-scope]')?.querySelector('[data-vt]') || null;
  go(href, src, { replace: inOv });
});
document.addEventListener('keydown', (e) => {
  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable;
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); if (overlay.open) closeOverlay(); else openOverlay(); return; }
  if (e.key === '/' && !typing && !sheetState.open) { e.preventDefault(); openOverlay(); return; }
  if (e.key === 'Escape') {
    if (sheetState.open) { e.preventDefault(); closeSheet(); }
    else if (overlay.open) { e.preventDefault(); closeOverlay(); }
  }
});
$('#kbdHint').textContent = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘K' : 'Ctrl K';

// pull down anywhere (at top of page) to search, phone
(() => {
  const pill = $('#pull'); let p = null;
  const reset = () => { pill.style.transition = 'transform .45s cubic-bezier(.34,1.56,.64,1), opacity .25s'; pill.style.transform = ''; pill.style.opacity = ''; };
  addEventListener('touchstart', (e) => {
    if (overlay.open || sheetState.open || scrollY > 2 || e.touches.length > 1) { p = null; return; }
    if (e.target.closest('.rate, input, textarea, .grabber')) { p = null; return; }
    p = { x: e.touches[0].clientX, y: e.touches[0].clientY, armed: false, lock: null };
  }, { passive: true });
  addEventListener('touchmove', (e) => {
    if (!p) return;
    const dx = e.touches[0].clientX - p.x, dy = e.touches[0].clientY - p.y;
    if (!p.lock && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) p.lock = Math.abs(dy) > Math.abs(dx) && dy > 0 ? 'y' : 'x';
    if (p.lock !== 'y' || scrollY > 2) return;
    const k = clamp(dy / 110, 0, 1);
    pill.style.transition = 'none';
    pill.style.transform = `translate(-50%, ${-60 + k * 72}px) scale(${0.8 + k * 0.2})`;
    pill.style.opacity = k;
    if (k >= 1 && !p.armed) { p.armed = true; vibe(10); pill.animate([{ scale: 1 }, { scale: 1.12 }, { scale: 1 }], { duration: 300, easing: SPRING }); }
    if (k < 1) p.armed = false;
  }, { passive: true });
  addEventListener('touchend', () => { if (!p) return; const armed = p.armed; p = null; reset(); if (armed) openOverlay(); }, { passive: true });
})();

// ───────────────────────── boot
history.scrollRestoration = 'manual';
(() => {
  const sp = new URLSearchParams(location.search);
  const id = sp.get('id');
  if (id && /^\d+$/.test(id) && !location.hash.startsWith('#/film')) history.replaceState(null, '', `${location.pathname}#/film/${sp.get('type') === 'tv' ? 'tv' : 'movie'}/${id}`);
  else if (!location.hash) history.replaceState(null, '', `${location.pathname}${location.search}#/today`);
})();
render();
// warm the caches the search zero state uses
want('diary', loadDiary);
