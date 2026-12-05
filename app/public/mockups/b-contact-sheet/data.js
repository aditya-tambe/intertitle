// Data layer: TMDB proxy, mock diary/watchlist, metadata store, poster colour.

export const TODAY = '2026-11-30';
export const KEY = (type, id) => `${type}:${id}`;
export const img = (p, size = 'w342') => (p ? `https://image.tmdb.org/t/p/${size}${p}` : '');

/* ------------------------------------------------------------ storage --- */
const LS = {
  get(k, d) { try { const v = localStorage.getItem('intertitle.b.' + k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('intertitle.b.' + k, JSON.stringify(v)); } catch { /* private mode */ } },
};
export { LS };

/* --------------------------------------------------------------- tmdb --- */
const jsonCache = new Map();
export async function tmdb(path, params = {}, { signal } = {}) {
  const qs = new URLSearchParams(params).toString();
  const url = `/api/tmdb/${path}${qs ? '?' + qs : ''}`;
  if (jsonCache.has(url)) return jsonCache.get(url);
  const r = await fetch(url, { signal });
  if (!r.ok) { const e = new Error(`TMDB ${r.status}`); e.status = r.status; throw e; }
  const j = await r.json();
  jsonCache.set(url, j);
  return j;
}

/* ------------------------------------------------------- mock diary ----- */
const BASE_DIARY = [
  { type: 'tv', id: 95396, date: '2026-11-29', rating: 4.5, liked: true, review: 'Rewatched season one before diving back in. The elevator cuts still land like a slap.' },
  { type: 'movie', id: 3777, date: '2026-11-28', rating: 5, liked: true, rewatch: true, review: 'The fog. The arrows. Mifune’s face doing the whole of Macbeth without a soliloquy.' },
  { type: 'movie', id: 14696, date: '2026-11-26', rating: 4.5, liked: true, review: 'The lake crossing is the most beautiful dread I have ever felt.' },
  { type: 'movie', id: 545611, date: '2026-11-24', rating: 4, rewatch: true },
  { type: 'movie', id: 872585, date: '2026-11-22', rating: 3.5, review: 'Loud in the right places, long in the wrong ones.' },
  { type: 'movie', id: 843, date: '2026-11-19', rating: 5, liked: true, review: 'Every corridor is a held breath. Umebayashi’s waltz is stuck in my head again.' },
  { type: 'movie', id: 496243, date: '2026-11-17', rating: 4.5, rewatch: true },
  { type: 'movie', id: 389, date: '2026-11-14', rating: 4 },
  { type: 'movie', id: 129, date: '2026-11-11', rating: 5, liked: true, rewatch: true },
  { type: 'tv', id: 1396, date: '2026-11-08', rating: 4.5 },
  { type: 'movie', id: 670, date: '2026-11-05', rating: 4 },
  { type: 'movie', id: 37165, date: '2026-11-01', rating: 3.5 },
  { type: 'movie', id: 238, date: '2026-10-27', rating: 5, rewatch: true, review: 'Watched it with Dad. He still leaves the room for the toll booth.' },
  { type: 'movie', id: 76, date: '2026-10-21', rating: 4.5, liked: true, review: 'Two strangers, one night, no phones. I miss this kind of movie.' },
  { type: 'movie', id: 603, date: '2026-10-12', rating: 4, rewatch: true },
  { type: 'movie', id: 3777, date: '2026-10-04', rating: 4.5, review: 'First time. Need to see it again on a bigger screen.' },
];

const BASE_WATCHLIST = [
  { type: 'movie', id: 18148, why: 'Ozu, finally' },
  { type: 'movie', id: 10494, why: 'Added 3 wks ago' },
  { type: 'movie', id: 426, why: 'From your 5★ list' },
  { type: 'tv', id: 136315, why: 'Season 1 · 8 eps' },
  { type: 'movie', id: 1018, why: 'Late-night pick' },
  { type: 'movie', id: 152601, why: 'Added in Oct' },
  { type: 'movie', id: 11216, why: 'Sunday afternoon' },
];

let userLogs = LS.get('logs', []);
let removedWL = new Set(LS.get('wlRemoved', []));
let addedWL = LS.get('wlAdded', []);

export function diary() {
  return [...userLogs, ...BASE_DIARY].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}
export function diaryFor(key) { return diary().filter((e) => KEY(e.type, e.id) === key); }
export function lastRating(key) { const e = diaryFor(key)[0]; return e ? e.rating : null; }
export function addLog(entry) {
  const e = { ...entry, uid: Date.now() };
  userLogs = [e, ...userLogs];
  LS.set('logs', userLogs);
  return e;
}
export function removeLog(uid) { userLogs = userLogs.filter((e) => e.uid !== uid); LS.set('logs', userLogs); }

export function watchlist() {
  return [...addedWL, ...BASE_WATCHLIST].filter((w) => !removedWL.has(KEY(w.type, w.id)));
}
export function inWatchlist(key) { return watchlist().some((w) => KEY(w.type, w.id) === key); }
export function setWatchlist(type, id, on) {
  const k = KEY(type, id);
  if (on) {
    removedWL.delete(k);
    if (!BASE_WATCHLIST.some((w) => KEY(w.type, w.id) === k) && !addedWL.some((w) => KEY(w.type, w.id) === k)) addedWL = [{ type, id, why: 'Just added' }, ...addedWL];
  } else {
    removedWL.add(k);
    addedWL = addedWL.filter((w) => KEY(w.type, w.id) !== k);
  }
  LS.set('wlRemoved', [...removedWL]);
  LS.set('wlAdded', addedWL);
}

/* ------------------------------------------------------- meta store ----- */
export const metaStore = new Map();
export function norm(o, typeHint) {
  const type = o.media_type === 'tv' || o.media_type === 'movie' ? o.media_type : typeHint || (o.title !== undefined ? 'movie' : 'tv');
  return {
    key: KEY(type, o.id), id: o.id, type,
    title: o.title || o.name || 'Untitled',
    year: (o.release_date || o.first_air_date || '').slice(0, 4),
    poster: o.poster_path || null,
    backdrop: o.backdrop_path || null,
    genres: o.genre_ids || (o.genres || []).map((g) => g.id),
    runtime: o.runtime || (o.episode_run_time || [])[0] || 0,
    overview: o.overview || '',
    popularity: o.popularity || 0,
  };
}
export function remember(m) {
  const prev = metaStore.get(m.key) || {};
  const merged = { ...prev };
  for (const [k, v] of Object.entries(m)) if (v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && !v.length && prev[k]?.length)) merged[k] = v;
  metaStore.set(m.key, merged);
  return merged;
}
export async function loadMeta(type, id) {
  const k = KEY(type, id);
  const have = metaStore.get(k);
  if (have && have.full) return have;
  const j = await tmdb(`${type}/${id}`);
  return remember({ ...norm(j, type), full: true });
}
export function loadAll(list) {
  return Promise.allSettled(list.map((e) => loadMeta(e.type, e.id)));
}

/* --------------------------------------------------- genres ------------- */
let genreP;
export function genres() {
  genreP ||= Promise.all([tmdb('genre/movie/list'), tmdb('genre/tv/list')]).then(([a, b]) => {
    const map = new Map();
    [...a.genres, ...b.genres].forEach((g) => map.set(g.id, g.name));
    return map;
  }).catch(() => new Map());
  return genreP;
}

/* ------------------------------------------------- poster colour -------- */
const colorCache = new Map();
export function posterColor(path) {
  if (!path) return Promise.resolve(null);
  if (colorCache.has(path)) return colorCache.get(path);
  const p = new Promise((res) => {
    const im = new Image();
    im.crossOrigin = 'anonymous';
    im.decoding = 'async';
    im.onload = () => {
      try {
        const c = document.createElement('canvas');
        c.width = 24; c.height = 36;
        const x = c.getContext('2d', { willReadFrequently: true });
        x.drawImage(im, 0, 0, 24, 36);
        res(pick(x.getImageData(0, 0, 24, 36).data));
      } catch { res(null); }
    };
    // A copy cached without CORS headers fails here; retry once with a cache-busting query.
    im.onerror = () => { if (!im.src.endsWith('c=2')) im.src = img(path, 'w92') + '?c=2'; else res(null); };
    // Own cache key: a copy cached without CORS headers would taint the canvas.
    im.src = img(path, 'w92') + '?c=1';
  });
  colorCache.set(path, p);
  return p;
}
function rgb2hsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  if (mx === mn) return [0, 0, l];
  const d = mx - mn, s = l > .5 ? d / (2 - mx - mn) : d / (mx + mn);
  let h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}
function pick(d) {
  const bins = Array.from({ length: 24 }, () => ({ w: 0, h: 0, s: 0, l: 0 }));
  let gray = { w: 0, l: 0 };
  for (let i = 0; i < d.length; i += 4) {
    const [h, s, l] = rgb2hsl(d[i], d[i + 1], d[i + 2]);
    if (l < .07 || l > .94) continue;
    if (s < .18) { gray.w++; gray.l += l; continue; }
    const w = s * s * (1 - Math.abs(l - .5) * 1.1) + .02;
    const b = bins[Math.floor(h / 15) % 24];
    b.w += w; b.h += h * w; b.s += s * w; b.l += l * w;
  }
  let best = null, bestScore = 0;
  bins.forEach((b, i) => {
    const score = b.w + (bins[(i + 23) % 24].w + bins[(i + 1) % 24].w) * .35;
    if (score > bestScore) { bestScore = score; best = b; }
  });
  if (!best || best.w < .6) return { h: 28, s: .12, l: gray.w ? gray.l / gray.w : .4 };
  return { h: best.h / best.w, s: best.s / best.w, l: best.l / best.w };
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/** Turn an extracted hue into usable surfaces: deep (white text safe), soft (ink text safe), vivid. */
export function tones(c) {
  if (!c) return null;
  const h = Math.round(c.h), s = c.s;
  return {
    deep: `hsl(${h} ${Math.round(clamp(s, .12, .62) * 100)}% ${Math.round(clamp(c.l * .55, .13, .22) * 100)}%)`,
    soft: `hsl(${h} ${Math.round(clamp(s, .1, .4) * 100)}% 88%)`,
    vivid: `hsl(${h} ${Math.round(clamp(s, .45, .85) * 100)}% 56%)`,
  };
}
