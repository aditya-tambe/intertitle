/* TMDB through the dev proxy, with a 6s timeout, a circuit breaker, and the bundled snapshot underneath. */
import FB from './fallback.js';
import { IMG, PAL_HUES, rgb2hsl, store } from './core.js';

export const T = FB.titles;              // key "movie:3777" → title record (snapshot, merged with live data)
export const GENRES = FB.genres;
export const SNAP = FB;
const TIMEOUT = 6000;
const cache = new Map();
let downUntil = 0;                        // the owner's ISP sometimes blackholes the API: stop waiting on it for a bit
export const apiDown = () => Date.now() < downUntil;

export function tmdb(path, params = {}, signal) {
  const q = new URLSearchParams(params).toString();
  const url = `/api/tmdb/${path}${q ? `?${q}` : ''}`;
  if (cache.has(url)) return cache.get(url);
  if (apiDown()) return Promise.reject(new Error('api down'));
  const ctl = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; ctl.abort(); }, TIMEOUT);
  if (signal) {
    if (signal.aborted) ctl.abort();
    else signal.addEventListener('abort', () => ctl.abort(), { once: true });
  }
  const p = fetch(url, { signal: ctl.signal })
    .then((r) => { if (!r.ok) throw new Error(`tmdb ${r.status}`); return r.json(); })
    .catch((e) => {
      if (timedOut || (e && /tmdb 5\d\d/.test(e.message))) downUntil = Date.now() + 20000;
      throw e;
    })
    .finally(() => clearTimeout(timer));
  cache.set(url, p);
  p.catch(() => cache.delete(url));
  return p;
}

export const keyOf = (type, id) => `${type}:${id}`;
export function mini(m, type) {
  type = type || m.media_type || (m.title != null ? 'movie' : 'tv');
  const k = keyOf(type, m.id);
  const cur = T[k];
  const rec = {
    id: m.id, type, t: m.title || m.name || 'untitled', y: (m.release_date || m.first_air_date || '').slice(0, 4),
    p: m.poster_path || null, b: m.backdrop_path || null, g: m.genre_ids || (m.genres || []).map((g) => g.id),
    pop: Math.round(m.popularity || 0), va: m.vote_average ? +m.vote_average.toFixed(1) : 0, vc: m.vote_count || 0,
  };
  T[k] = cur ? Object.assign({}, rec, cur, { p: cur.p || rec.p, b: cur.b || rec.b }) : rec;
  return k;
}
export const title = (k) => T[k] || null;
export const poster = (k, size = 'w342') => IMG(size, T[k] && T[k].p);
export const backdrop = (k, size = 'w780') => IMG(size, T[k] && (T[k].b || T[k].p));

function provFrom(wp) {
  const r = (wp && wp.results) || {};
  const region = r.IN && (r.IN.flatrate || r.IN.rent || r.IN.buy) ? 'IN' : r.US ? 'US' : null;
  if (!region) return null;
  const x = r[region];
  const map = (a) => (a || []).slice(0, 6).map((p) => ({ n: p.provider_name, l: p.logo_path }));
  return { region, flat: map(x.flatrate), rent: map(x.rent), buy: map(x.buy), link: x.link };
}

/* full details: snapshot first (instant), live API for anything the snapshot doesn't know */
export async function full(type, id) {
  const k = keyOf(type, id);
  if (T[k] && T[k].full) return T[k];
  try {
    const d = await tmdb(`${type}/${id}`, { append_to_response: 'credits,videos,recommendations,watch/providers,images', include_image_language: 'en,null' });
    mini(d, type);
    const R = T[k];
    R.full = 1;
    R.ov = d.overview;
    R.gn = (d.genres || []).map((g) => g.name.toLowerCase());
    R.g = (d.genres || []).map((g) => g.id);
    if (type === 'movie') {
      R.rt = d.runtime;
      R.dir = ((d.credits && d.credits.crew) || []).filter((c) => c.job === 'Director').map((c) => c.name).slice(0, 2);
    } else {
      R.rt = (d.episode_run_time && d.episode_run_time[0]) || (d.last_episode_to_air && d.last_episode_to_air.runtime) || 45;
      R.dir = (d.created_by || []).map((c) => c.name).slice(0, 2);
      R.seasons = d.number_of_seasons; R.eps = d.number_of_episodes;
      R.status = d.status || R.status;
    }
    R.tag = d.tagline || '';
    R.cast = ((d.credits && d.credits.cast) || []).slice(0, 10).map((c) => ({ n: c.name, c: c.character, p: c.profile_path }));
    const vids = (d.videos && d.videos.results) || [];
    const tr = vids.find((v) => v.site === 'YouTube' && v.type === 'Trailer' && v.official) || vids.find((v) => v.site === 'YouTube' && v.type === 'Trailer') || vids.find((v) => v.site === 'YouTube');
    R.trailer = tr ? tr.key : null;
    R.prov = provFrom(d['watch/providers']);
    R.rec = ((d.recommendations && d.recommendations.results) || []).filter((m) => m.poster_path).slice(0, 10).map((m) => mini(m, m.media_type || type));
    const logos = (d.images && d.images.logos) || [];
    const lg = logos.find((x) => x.iso_639_1 === 'en' && !x.file_path.endsWith('.svg')) || logos.find((x) => !x.file_path.endsWith('.svg'));
    R.logo = lg ? lg.file_path : null;
    return R;
  } catch (e) {
    return T[k] || null;
  }
}

/* --------- search --------- */
export async function searchMulti(q, signal) {
  const d = await tmdb('search/multi', { query: q, include_adult: 'false' }, signal);
  return (d.results || []).filter((m) => (m.media_type === 'movie' || m.media_type === 'tv') && (m.poster_path || m.backdrop_path)).map((m) => mini(m));
}
/* the people in the same multi-search response (it's cached, so this costs nothing extra) */
export async function searchPeople(q, signal) {
  const d = await tmdb('search/multi', { query: q, include_adult: 'false' }, signal);
  return (d.results || []).filter((m) => m.media_type === 'person').map((m) => ({ id: m.id, name: m.name, pp: m.profile_path || null, pop: m.popularity || 0 }));
}
/* everything a person made or appeared in, most popular first; null when the archive is napping */
const creditCache = new Map();
export async function personCredits(id) {
  if (creditCache.has(id)) return creditCache.get(id);
  try {
    const d = await tmdb(`person/${id}/combined_credits`);
    const seen = new Set();
    const ks = [...(d.cast || []), ...(d.crew || [])]
      .filter((m) => (m.media_type === 'movie' || m.media_type === 'tv') && (m.poster_path || m.backdrop_path))
      .sort((a, b) => (b.popularity || 0) - (a.popularity || 0))
      .map((m) => mini(m))
      .filter((k) => (seen.has(k) ? false : seen.add(k)));
    creditCache.set(id, ks);
    return ks;
  } catch (_) { return null; }
}
/* typed search (films only / shows only) digs two pages deep so decade + genre filters have something to bite on */
export async function searchTyped(q, type, signal, pages = 1) {
  const all = await Promise.all(Array.from({ length: pages }, (_, i) => tmdb(`search/${type}`, { query: q, include_adult: 'false', page: i + 1 }, signal).catch((e) => { if (i === 0) throw e; return { results: [] }; })));
  return all.flatMap((d) => d.results || []).filter((m) => m.poster_path || m.backdrop_path).map((m) => mini(m, type));
}
export async function discover({ type = 'movie', genre, decade }, signal) {
  const params = { sort_by: 'popularity.desc', 'vote_count.gte': type === 'tv' ? 150 : 300, include_adult: 'false' };
  if (genre) params.with_genres = genreFor(genre, type);
  if (decade) {
    const a = `${decade}-01-01`, b = `${decade + 9}-12-31`;
    if (type === 'movie') { params['primary_release_date.gte'] = a; params['primary_release_date.lte'] = b; } else { params['first_air_date.gte'] = a; params['first_air_date.lte'] = b; }
  }
  const d = await tmdb(`discover/${type}`, params, signal);
  return (d.results || []).filter((m) => m.poster_path).map((m) => mini(m, type));
}
export const GENRE_CHIPS = [
  { id: 18, tv: 18, label: 'drama' }, { id: 35, tv: 35, label: 'comedy' }, { id: 878, tv: 10765, label: 'sci-fi' },
  { id: 27, tv: 9648, label: 'horror' }, { id: 10749, tv: 18, label: 'romance' }, { id: 16, tv: 16, label: 'animation' },
  { id: 80, tv: 80, label: 'crime' }, { id: 53, tv: 9648, label: 'thriller' }, { id: 99, tv: 99, label: 'docs' },
];
function genreFor(id, type) { const g = GENRE_CHIPS.find((x) => x.id === id); return type === 'tv' && g ? g.tv : id; }
export function matchesGenre(k, gid) {
  const r = T[k]; if (!r) return false;
  const g = GENRE_CHIPS.find((x) => x.id === gid);
  return (r.g || []).some((x) => x === gid || (g && x === g.tv && r.type === 'tv'));
}

export async function trending() {
  try {
    const d = await tmdb('trending/all/week');
    const ks = (d.results || []).filter((m) => (m.media_type === 'movie' || m.media_type === 'tv') && m.poster_path).slice(0, 18).map((m) => mini(m));
    return ks.length ? ks : FB.trending;
  } catch (_) { return FB.trending; }
}

const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, '');
export function localSearch(q) {
  const n = norm(q);
  if (!n) return [];
  const hits = [];
  const byName = (name) => norm(name).split(' ').some((w) => w.startsWith(n)) || norm(name).startsWith(n);
  for (const [k, r] of Object.entries(T)) {
    const t = norm(r.t || '');
    if (t.includes(n)) hits.push([k, t.startsWith(n) ? 0 : t.split(' ').some((w) => w.startsWith(n)) ? 1 : 2, -(r.pop || 0)]);
    // directors and cast count too, a notch below title matches
    else if (n.length >= 3 && ((r.dir || []).some(byName) || (r.cast || []).some((c) => byName(c.n || '')))) hits.push([k, 3, -(r.pop || 0)]);
  }
  hits.sort((a, b) => a[1] - b[1] || a[2] - b[2]);
  return hits.map((h) => h[0]);
}

/* --------- auto colour: which pair is nearest the poster's dominant hue? --------- */
const hueCache = store.get('hues', {});
export async function autoPalette(k) {
  if (k in hueCache) return hueCache[k];
  const r = T[k];
  if (!r || !r.p) return null;
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.src = IMG('w92', r.p);
  try { await img.decode(); } catch (_) { return null; }
  try {
    const c = document.createElement('canvas');
    const w = 30, h = 45;
    c.width = w; c.height = h;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(img, 0, 0, w, h);
    const d = x.getImageData(0, 0, w, h).data;
    const bins = new Array(36).fill(0);
    let satSum = 0, n = 0;
    for (let i = 0; i < d.length; i += 4) {
      const [hh, s, l] = rgb2hsl([d[i], d[i + 1], d[i + 2]]);
      const wgt = s * (1 - Math.abs(l - 0.5) * 2);
      satSum += wgt; n++;
      bins[Math.floor(hh / 10) % 36] += wgt;
    }
    let pick;
    if (satSum / n < 0.09) pick = 3;     // basically black & white → last reel
    else {
      let best = 0;
      for (let b = 0; b < 36; b++) {
        const s = bins[(b + 35) % 36] * 0.5 + bins[b] + bins[(b + 1) % 36] * 0.5;
        if (s > (bins[(best + 35) % 36] * 0.5 + bins[best] + bins[(best + 1) % 36] * 0.5)) best = b;
      }
      const hue = best * 10 + 5;
      let bd = 999;
      PAL_HUES.forEach(([ph, ps], idx) => {
        if (ps < 0.2) return;            // greys don't compete on hue
        const dd = Math.min(Math.abs(ph - hue), 360 - Math.abs(ph - hue));
        if (dd < bd) { bd = dd; pick = idx; }
      });
      // warm yellows/oranges read best on the cobalt-on-butter pair
      if (hue >= 35 && hue <= 70) pick = 0;
    }
    hueCache[k] = pick;
    store.set('hues', hueCache);
    return pick;
  } catch (_) { return null; }
}
