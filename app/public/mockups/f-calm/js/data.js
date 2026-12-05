/* Personal data for the mockup: seed diary + watchlist, with your own logs layered on top in localStorage. */
import { store, parseD, isoD, todayISO, daysAgo } from './core.js';
import { T, keyOf } from './tmdb.js';

const SEED = [
  ['2026-10-04', 'movie:496243', 4.5, 0, 0, 'class satire with a basement. a basement!!', ['first watch']],
  ['2026-10-09', 'movie:76', 4.5, 1, 0, "two people talking around vienna for 100 minutes and i'd watch it in real time.", ['romance', 'walk & talk']],
  ['2026-10-12', 'movie:680', 3.5, 0, 0, 'fun, but the dance scene is doing a lot of heavy lifting.', ['90s']],
  ['2026-10-16', 'movie:37165', 4, 0, 0, 'jim carrey in his sad-clown era. good afternoon, good evening and good night.', ['90s']],
  ['2026-10-19', 'movie:238', 4.5, 0, 0, 'leave the gun. log the cannoli.', ['crime', 'big night in']],
  ['2026-10-23', 'movie:157336', 3.5, 0, 1, 'the docking scene is a five. the rest is a hans zimmer organ recital.', ['imax-ish']],
  ['2026-10-26', 'movie:843', 5, 1, 0, 'two people walking past each other in slow motion for 98 minutes. perfect. no notes.', ['wong kar-wai', 'rainy']],
  ['2026-10-29', 'movie:670', 4, 0, 0, 'never ordering octopus again.', ['halloween-adjacent']],
  ['2026-11-01', 'movie:313369', 3, 0, 0, 'the ending is correct and i hate it.', ['musical']],
  ['2026-11-03', 'movie:346', 4.5, 0, 0, "207 minutes and i'd sit through 207 more. the rain fight!!", ['kurosawa month', 'criterion']],
  ['2026-11-06', 'movie:545611', 4, 1, 0, 'hot dog fingers made me cry. still processing that.', ['a24']],
  ['2026-11-08', 'tv:1396', 4, 0, 0, 'finished season three. the fly episode is a personality test.', ['tv']],
  ['2026-11-11', 'movie:389', 4.5, 0, 0, 'one room, twelve sweaty men, zero explosions. thriller of the year (1957).', ['criterion']],
  ['2026-11-14', 'movie:129', 5, 1, 1, 'no-face is just me at parties.', ['ghibli', 'comfort']],
  ['2026-11-16', 'movie:872585', 3.5, 0, 0, 'three hours of men in hats being sad near chalkboards. loved the hats.', ['big screen']],
  ['2026-11-19', 'movie:496243', 5, 1, 1, "you rated this ★★★★½ and still won't shut up about the stairs. fine. five.", ['rewatch']],
  ['2026-11-22', 'movie:18148', 5, 1, 0, 'call your parents. no, really. go.', ['ozu', 'criterion']],
  ['2026-11-24', 'movie:603', 4, 0, 1, 'still the best coats ever put on film.', ['90s', 'rewatch']],
  ['2026-11-27', 'movie:666277', 4.5, 1, 0, 'cried on a thursday. in-yun has ruined small talk for me.', ['a24', 'rainy']],
  ['2026-11-29', 'movie:14696', 5, 1, 0, "ghost wife, pottery, regret. mizoguchi said 'what if a lake, but sad'.", ['criterion', 'mizoguchi']],
  ['2026-12-01', 'tv:95396', 4.5, 1, 1, 'rewatched s1 before s2. the waffle party remains unexplained, thankfully.', ['tv', 'rewatch']],
  ['2026-12-03', 'movie:3777', 4.5, 1, 0, 'macbeth, but the fog has a better agent. mifune deserved hazard pay for the arrows.', ['kurosawa month', 'criterion']],
];
export const WATCHLIST = [
  ['movie:11216', '2026-10-24'], ['movie:194', '2026-11-02'], ['movie:4935', '2026-09-30'], ['movie:792307', '2026-11-18'],
  ['movie:915935', '2026-10-11'], ['movie:62', '2026-08-15'], ['movie:539', '2026-10-30'], ['tv:136315', '2026-11-25'],
];

const seedEntries = SEED.map(([date, key, rating, liked, rewatch, review, tags], i) => ({
  uid: `s${i + 1}`, no: i + 1 + 24, key, date, rating, liked: !!liked, rewatch: !!rewatch, review, tags,
}));
// entry numbers start at 25: you logged 24 things before this diary page begins. it's a mockup; we're allowed.

let added = store.get('logs', []);
let removed = new Set(store.get('removed', []));
let patches = store.get('patches', {});
let watch = store.get('watch', null) || WATCHLIST.map(([k, d]) => ({ key: k, added: d }));
const listeners = new Set();
export const onData = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
/* change = { type: add | update | remove | restore | watch | tonight | reset, uid?, key? } */
const emit = (change = { type: 'update' }) => listeners.forEach((fn) => fn(change));

/* ---------------- the film day: it rolls over at 04:00, so 01:30 still counts as last night ---------------- */
export const filmDay = (d = new Date()) => isoD(new Date(d.getTime() - 4 * 36e5));
export const filmDayShift = (n) => { const d = parseD(filmDay()); d.setDate(d.getDate() - n); return isoD(d); };
export const filmDayStart = () => { const d = parseD(filmDay()); d.setHours(4, 0, 0, 0); return d.getTime(); };
export const nightWord = () => { const h = new Date().getHours(); return (h >= 17 || h < 4) ? 'tonight' : 'today'; };
const dayOfYear = (iso) => { const d = parseD(iso); return Math.round((d - new Date(d.getFullYear(), 0, 0)) / 864e5); };
function save() {
  store.set('logs', added);
  store.set('removed', [...removed]);
  store.set('patches', patches);
  store.set('watch', watch);
}

export function entries() {
  return seedEntries.concat(added)
    .filter((e) => !removed.has(e.uid))
    .map((e) => (patches[e.uid] ? Object.assign({}, e, patches[e.uid]) : e))
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.no - a.no));
}
export const entry = (uid) => entries().find((e) => e.uid === uid) || null;
export const entriesFor = (key) => entries().filter((e) => e.key === key);
export function nextNo() { return Math.max(24, ...seedEntries.concat(added).map((e) => e.no)) + 1; }

export function addEntry(e) {
  const rec = Object.assign({ uid: `u${Date.now().toString(36)}`, no: nextNo(), tags: [], review: '', liked: false, rewatch: false, rating: 0, date: filmDay(), created: Date.now() }, e);
  added.push(rec);
  // logging something takes it off the watchlist (remembering where it sat, for undo)
  const wi = watch.findIndex((w) => w.key === rec.key);
  if (wi >= 0) { rec._fromWatch = watch[wi]; rec._fromWatchIdx = wi; watch.splice(wi, 1); }
  save(); emit({ type: 'add', uid: rec.uid, key: rec.key });
  return rec;
}
export function undoAdd(uid) {
  const i = added.findIndex((e) => e.uid === uid);
  if (i < 0) return;
  const [rec] = added.splice(i, 1);
  if (rec._fromWatch && !watch.some((w) => w.key === rec.key)) watch.splice(Math.min(rec._fromWatchIdx ?? watch.length, watch.length), 0, rec._fromWatch);
  save(); emit({ type: 'remove', uid, key: rec.key });
}
export function updateEntry(uid, patch) {
  if (uid.startsWith('u')) { const e = added.find((x) => x.uid === uid); if (e) Object.assign(e, patch); } else patches[uid] = Object.assign({}, patches[uid], patch);
  save(); emit({ type: 'update', uid });
}
export function removeEntry(uid) { removed.add(uid); save(); emit({ type: 'remove', uid }); }
export function restoreEntry(uid) { removed.delete(uid); save(); emit({ type: 'restore', uid }); }
export function resetAll() {
  added = []; removed = new Set(); patches = {}; watch = WATCHLIST.map(([k, d]) => ({ key: k, added: d }));
  ['logs', 'removed', 'patches', 'watch', 'recent', 'hues', 'tonight'].forEach((k) => store.del(k));
  emit({ type: 'reset' });
}
/* logged since a moment (seed entries carry no timestamp: call them 9pm on their date) */
export const loggedSince = (ms) => entries()
  .filter((e) => (e.created ?? (parseD(e.date).getTime() + 21 * 36e5)) >= ms)
  .sort((a, b) => (b.created || 0) - (a.created || 0));

/* watchlist */
export const watchlist = () => watch.slice();
export const onWatch = (key) => watch.some((w) => w.key === key);
const lastWatchIdx = {};
export function toggleWatch(key) {
  const i = watch.findIndex((w) => w.key === key);
  if (i >= 0) { lastWatchIdx[key] = { item: watch[i], index: i }; watch.splice(i, 1); }
  else if (lastWatchIdx[key]) { const { item, index } = lastWatchIdx[key]; delete lastWatchIdx[key]; watch.splice(Math.min(index, watch.length), 0, item); }
  else watch.unshift({ key, added: todayISO() });
  save(); emit({ type: 'watch', key });
  return i < 0;
}

/* tonight's pick: one per film day, stable across reloads, pinned when you chose it yourself */
const loggedTonight = (key) => entriesFor(key).some((e) => (e.created || 0) >= filmDayStart());
export function tonight() {
  const fd = filmDay();
  const s = store.get('tonight', null);
  if (s && s.key && s.date === fd && (s.pinned || onWatch(s.key) || loggedTonight(s.key))) return s;
  if (!watch.length) return null;
  const n = { key: watch[dayOfYear(fd) % watch.length].key, date: fd, pinned: false };
  store.set('tonight', n);
  return n;
}
export function setTonight(key, { add = false } = {}) {
  const prev = store.get('tonight', null);
  if (add && !onWatch(key)) watch.unshift({ key, added: todayISO() });
  store.set('tonight', { key, date: filmDay(), pinned: true });
  save(); emit({ type: 'tonight', key });
  return prev;
}
export function restoreTonight(prev, removeKey) {
  if (removeKey) { const i = watch.findIndex((w) => w.key === removeKey); if (i >= 0) watch.splice(i, 1); }
  if (prev) store.set('tonight', prev); else store.del('tonight');
  save(); emit({ type: 'tonight', key: prev ? prev.key : null });
}
export function shuffleTonight() {
  if (!watch.length) return null;
  const cur = tonight();
  const i = cur ? watch.findIndex((w) => w.key === cur.key) : -1;
  return setTonight(watch[(i + 1) % watch.length].key);
}

/* shelf = one card per title, latest entry wins */
export function shelf() {
  const seen = new Map();
  for (const e of entries()) {
    const s = seen.get(e.key);
    if (!s) seen.set(e.key, { key: e.key, last: e, count: 1, liked: e.liked, rewatched: e.rewatch, best: e.rating });
    else { s.count++; s.liked = s.liked || e.liked; s.rewatched = true; s.best = Math.max(s.best, e.rating); }
  }
  return [...seen.values()];
}

/* stats for a year */
export function stats(year = new Date().getFullYear()) {
  const es = entries().filter((e) => e.date.startsWith(String(year)));
  const films = es.filter((e) => e.key.startsWith('movie'));
  const shows = es.filter((e) => e.key.startsWith('tv'));
  let mins = 0;
  const dirs = {}, genres = {}, decades = {}, ratings = new Array(10).fill(0), wd = new Array(7).fill(0), months = new Array(12).fill(0);
  for (const e of es) {
    const r = T[e.key] || {};
    const isTv = e.key.startsWith('tv');
    mins += isTv ? (r.rt || 45) * Math.round((r.eps || 9) / (r.seasons || 1)) : (r.rt || 110);
    if (!isTv) (r.dir || []).slice(0, 1).forEach((d) => { dirs[d] = (dirs[d] || 0) + 1; });
    (r.gn || []).forEach((g) => { const n = g.replace(' & fantasy', '').replace('science fiction', 'sci-fi'); genres[n] = (genres[n] || 0) + 1; });
    if (r.y) { const dd = Math.floor(+r.y / 10) * 10; decades[dd] = (decades[dd] || 0) + 1; }
    if (e.rating) ratings[Math.round(e.rating * 2) - 1]++;
    wd[parseD(e.date).getDay()]++;
    months[parseD(e.date).getMonth()]++;
  }
  const top = (o, n) => Object.entries(o).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, n);
  const avg = es.filter((e) => e.rating).reduce((a, e, _, arr) => a + e.rating / arr.length, 0);
  return {
    year, count: es.length, films: films.length, shows: shows.length, hours: Math.round(mins / 60),
    likes: es.filter((e) => e.liked).length, rewatches: es.filter((e) => e.rewatch).length,
    fives: es.filter((e) => e.rating === 5).length, avg,
    dirs: top(dirs, 5), genres: top(genres, 8), decades: Object.entries(decades).sort((a, b) => a[0] - b[0]), ratings, wd, months,
    reviews: es.filter((e) => e.review).length,
  };
}
export const monthCount = (y, m) => entries().filter((e) => { const d = parseD(e.date); return d.getFullYear() === y && d.getMonth() === m; }).length;
export const loggedToday = () => entries().filter((e) => daysAgo(e.date) === 0);
export const keyFromParts = keyOf;

/* recent searches */
export const recent = { get: () => store.get('recent', ['kurosawa', 'past lives', 'severance']), add(q) { const r = recent.get().filter((x) => x !== q); r.unshift(q); store.set('recent', r.slice(0, 8)); }, remove(q) { store.set('recent', recent.get().filter((x) => x !== q)); } };
