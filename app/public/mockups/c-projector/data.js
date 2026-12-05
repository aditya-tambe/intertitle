// Data layer: TMDB via same-origin proxy, mock diary, colour extraction.

export const IMG = (size, path) => (path ? `https://image.tmdb.org/t/p/${size}${path}` : '');

const cache = new Map();
export async function tmdb(path, params = {}, { signal } = {}) {
  const qs = new URLSearchParams(params).toString();
  const url = `/api/tmdb/${path}${qs ? `?${qs}` : ''}`;
  if (cache.has(url)) return cache.get(url);
  const p = fetch(url, { signal }).then((r) => {
    if (!r.ok) { const e = new Error(`TMDB ${r.status}`); e.status = r.status; throw e; }
    return r.json();
  });
  if (!signal) { cache.set(url, p); p.catch(() => cache.delete(url)); return p; }
  const v = await p;
  cache.set(url, Promise.resolve(v));
  return v;
}

const yearOf = (d) => (d ? Number(String(d).slice(0, 4)) : null);

/** Normalise a TMDB list result (search/multi, trending, discover, recommendations). */
export function norm(r, fallbackType) {
  const type = r.media_type || fallbackType || (r.first_air_date !== undefined ? 'tv' : 'movie');
  if (type === 'person') {
    return {
      key: `person:${r.id}`, type, id: r.id, title: r.name, poster: r.profile_path, year: null,
      dept: r.known_for_department, knownFor: (r.known_for || []).map((k) => norm(k)), popularity: r.popularity || 0,
    };
  }
  return {
    key: `${type}:${r.id}`, type, id: r.id, title: r.title || r.name, poster: r.poster_path, backdrop: r.backdrop_path,
    year: yearOf(r.release_date || r.first_air_date), genreIds: r.genre_ids || (r.genres || []).map((g) => g.id),
    overview: r.overview || '', popularity: r.popularity || 0, vote: r.vote_average || 0, votes: r.vote_count || 0,
  };
}

/** Full details, normalised + raw. */
export async function details(type, id, { full = false } = {}) {
  const append = full ? 'credits,videos,recommendations,similar,watch/providers,release_dates' : 'credits';
  const d = await tmdb(`${type}/${id}`, { append_to_response: append });
  const crew = d.credits?.crew || [];
  const director = type === 'tv'
    ? (d.created_by || []).map((c) => c.name).slice(0, 2).join(' & ') || null
    : crew.filter((c) => c.job === 'Director').map((c) => c.name).slice(0, 2).join(' & ') || null;
  const runtime = type === 'tv'
    ? (d.episode_run_time?.[0] || d.last_episode_to_air?.runtime || null)
    : d.runtime || null;
  return {
    raw: d, key: `${type}:${id}`, type, id: Number(id), title: d.title || d.name, poster: d.poster_path, backdrop: d.backdrop_path,
    year: yearOf(d.release_date || d.first_air_date), runtime, director, genres: (d.genres || []).map((g) => g.name),
    genreIds: (d.genres || []).map((g) => g.id), overview: d.overview || '', tagline: d.tagline || '',
    seasons: d.number_of_seasons, episodes: d.number_of_episodes,
  };
}

/* ---------- Colour from artwork ---------- */
let colorStore = {};
try { colorStore = JSON.parse(localStorage.getItem('it-c:colors') || '{}'); } catch { colorStore = {}; }
const pending = new Map();
let saveT;
function persistColors() {
  clearTimeout(saveT);
  saveT = setTimeout(() => { try { localStorage.setItem('it-c:colors', JSON.stringify(colorStore)); } catch { /* quota */ } }, 400);
}

function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0; const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h *= 60;
  }
  return [h, s, l];
}
export const hsl = (h, s, l) => `hsl(${Math.round(h)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%)`;

/** Vibrant-ish dominant colour of a poster, returned as {h,s,l}. */
export function posterColor(path) {
  if (!path) return Promise.resolve(null);
  if (colorStore[path]) return Promise.resolve(colorStore[path]);
  if (pending.has(path)) return pending.get(path);
  const p = new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => {
      try {
        const c = document.createElement('canvas'); c.width = 18; c.height = 27;
        const x = c.getContext('2d', { willReadFrequently: true });
        x.drawImage(img, 0, 0, 18, 27);
        const d = x.getImageData(0, 0, 18, 27).data;
        let R = 0, G = 0, B = 0, W = 0;
        for (let i = 0; i < d.length; i += 4) {
          const [, s, l] = rgbToHsl(d[i], d[i + 1], d[i + 2]);
          const w = Math.pow(s, 2) * (l > 0.12 && l < 0.88 ? 1 : 0.08) + 0.004;
          R += d[i] * w; G += d[i + 1] * w; B += d[i + 2] * w; W += w;
        }
        let [h, s, l] = rgbToHsl(R / W, G / W, B / W);
        s = Math.min(0.85, Math.max(0.4, s * 1.25));
        l = Math.min(0.58, Math.max(0.42, l));
        const out = { h, s, l };
        colorStore[path] = out; persistColors();
        resolve(out);
      } catch { resolve(null); }
    };
    img.onerror = () => resolve(null);
    // w154 is used ONLY for sampling, so the browser never serves a cached non-CORS copy of it.
    img.src = IMG('w154', path);
  });
  pending.set(path, p);
  return p;
}

/* ---------- Mock diary (real TMDB ids) ---------- */
export const DIARY_SEED = [
  { type: 'movie', id: 872585, date: '2026-11-29', rating: 4, liked: false, rewatch: false, review: 'The Trinity test is the loudest silence I have ever sat through.' },
  { type: 'tv', id: 95396, date: '2026-11-28', rating: 4.5, liked: true, rewatch: false, review: 'Season two finale. The marching band got me again.' },
  { type: 'movie', id: 843, date: '2026-11-27', rating: 5, liked: true, rewatch: true, review: 'Every corridor is a held breath.' },
  { type: 'movie', id: 14696, date: '2026-11-25', rating: 4.5, liked: true, rewatch: false, review: '' },
  { type: 'movie', id: 3777, date: '2026-11-24', rating: 4, liked: false, rewatch: false, review: 'The arrows. The fog. Mifune’s face.' },
  { type: 'movie', id: 545611, date: '2026-11-19', rating: 4, liked: false, rewatch: true, review: '' },
  { type: 'movie', id: 670, date: '2026-11-14', rating: 4.5, liked: false, rewatch: false, review: '' },
  { type: 'movie', id: 76, date: '2026-11-09', rating: 4, liked: true, rewatch: false, review: 'Two people talking on a tram is cinema enough.' },
  { type: 'tv', id: 1396, date: '2026-11-03', rating: 5, liked: false, rewatch: true, review: '' },
  { type: 'movie', id: 129, date: '2026-10-31', rating: 5, liked: true, rewatch: true, review: 'Halloween tradition. No-Face on the train, every year.' },
  { type: 'movie', id: 37165, date: '2026-10-26', rating: 3.5, liked: false, rewatch: false, review: '' },
  { type: 'movie', id: 496243, date: '2026-10-20', rating: 4.5, liked: true, rewatch: false, review: '' },
  { type: 'movie', id: 389, date: '2026-10-14', rating: 4, liked: false, rewatch: false, review: 'One room, ninety minutes, zero slack.' },
  { type: 'movie', id: 238, date: '2026-10-08', rating: 5, liked: false, rewatch: true, review: '' },
  { type: 'movie', id: 603, date: '2026-10-02', rating: 3.5, liked: false, rewatch: true, review: 'Still the best lobby in movies.' },
];

export const WATCH_SEED = [
  { type: 'movie', id: 18148, added: '2026-11-26' },
  { type: 'movie', id: 346, added: '2026-11-20' },
  { type: 'movie', id: 666277, added: '2026-11-12' },
  { type: 'tv', id: 126308, added: '2026-11-06' },
  { type: 'movie', id: 531428, added: '2026-10-30' },
  { type: 'movie', id: 548, added: '2026-10-22' },
  { type: 'movie', id: 976893, added: '2026-10-15' },
];

export const MOODS = [
  { name: 'Slow & aching', sub: 'Drama', genre: 18 },
  { name: 'Pulse-racing', sub: 'Thriller', genre: 53 },
  { name: 'Hand-drawn', sub: 'Animation', genre: 16 },
  { name: 'Far out', sub: 'Science fiction', genre: 878 },
  { name: 'After midnight', sub: 'Horror', genre: 27 },
  { name: 'Swoon', sub: 'Romance', genre: 10749 },
  { name: 'Whodunnit', sub: 'Mystery', genre: 9648 },
  { name: 'Laugh it off', sub: 'Comedy', genre: 35 },
];
