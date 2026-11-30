/* =========================================================================
   INTERTITLE · core: utilities, data, icons, covers, plates
   ========================================================================= */
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)');
const pad4 = (n) => String(n).padStart(4, '0');

function hash(str) { let h = 2166136261 >>> 0; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/* ---------- Colour maths: WCAG + OKLCH ----------------------------------- */
function parseColor(str) {
  str = String(str).trim();
  if (str.startsWith('#')) { let h = str.slice(1); if (h.length === 3) h = h.split('').map((c) => c + c).join(''); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), 1]; }
  const m = str.match(/rgba?\(([^)]+)\)/); if (m) { const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return [p[0], p[1], p[2], p[3] == null ? 1 : p[3]]; }
  return [0, 0, 0, 1];
}
const toHex = ([r, g, b]) => '#' + [r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('').toUpperCase();
function blend(fg, bg) { const f = parseColor(fg), b = parseColor(bg); const a = f[3]; return [f[0] * a + b[0] * (1 - a), f[1] * a + b[1] * (1 - a), f[2] * a + b[2] * (1 - a), 1]; }
function lum(c) { const [r, g, b] = (Array.isArray(c) ? c : parseColor(c)).slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; }
function contrast(a, b) { const bgc = Array.isArray(b) ? b : parseColor(b); const fgc = parseColor(Array.isArray(a) ? toHex(a) : a); const fa = fgc[3] < 1 ? blend(a, toHex(bgc)) : fgc; const x = lum(fa), y = lum(bgc); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
function srgbToLinear(v) { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
function linearToSrgb(v) { v = v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055; return v * 255; }
function hexToOklch(hex) {
  const [r, g, b] = parseColor(hex).slice(0, 3).map(srgbToLinear);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s;
  return [L, Math.hypot(A, B), (Math.atan2(B, A) * 180 / Math.PI + 360) % 360];
}
function oklchToHex(L, C, H) {
  const a = C * Math.cos(H * Math.PI / 180), b = C * Math.sin(H * Math.PI / 180);
  const l = Math.pow(L + 0.3963377774 * a + 0.2158037573 * b, 3);
  const m = Math.pow(L - 0.1055613458 * a - 0.0638541728 * b, 3);
  const s = Math.pow(L - 0.0894841775 * a - 1.2914855480 * b, 3);
  const r = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  const g = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  const bb = -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s;
  return toHex([linearToSrgb(r), linearToSrgb(g), linearToSrgb(bb)].map((v) => isNaN(v) ? 0 : v));
}
/* Accent guardrail (§3.7). Returns { fill, text, on, note } */
function fitAccent(input, ed, mode) {
  const E = EDITIONS[ed]; const pal = E.pal[mode];
  const bgCheck = ed === 'magichour' && mode === 'light' ? '#E8D3AF' : pal.bg;
  const on = mode === 'light' ? pal.surface : pal.bg;
  let [L, C, H] = hexToOklch(input); const L0 = L, C0 = C; const notes = [];
  const band = mode === 'light' ? [0.36, 0.50, 0.14] : [0.70, 0.82, 0.13];
  if (L < band[0]) L = band[0]; if (L > band[1]) L = band[1]; if (C > band[2]) C = band[2];
  const mh = hexToOklch(pal.marker)[2]; let hd = Math.abs(H - mh); hd = Math.min(hd, 360 - hd);
  if (hd < 20 && C > 0.04) { C = Math.max(0, C - 0.03); notes.push('marker'); }
  let hex = oklchToHex(L, C, H); let guard = 0;
  const ok = (h) => contrast(h, bgCheck) >= 4.5 && contrast(on, h) >= 4.5 && contrast(h, pal.bg) >= 3;
  while (!ok(hex) && guard++ < 80) { L += mode === 'light' ? -0.01 : 0.01; hex = oklchToHex(L, C, H); }
  const moved = Math.abs(L - L0) > 0.015 || C0 - C > 0.015;
  let note = '';
  if (moved) note = mode === 'light' ? (L < L0 ? 'Deepened' : 'Lifted') : (L > L0 ? 'Brightened' : 'Softened');
  if (moved && C0 - C > 0.015) note += note ? ' and calmed' : 'Calmed';
  const paper = mode === 'light' ? E.lightName : E.darkName;
  if (note) note += ` so text stays readable on ${paper} paper.`;
  if (notes.includes('marker')) note += (note ? ' ' : '') + 'Kept apart from the marker hue.';
  if (!note) note = `Passes as is: ${contrast(hex, bgCheck).toFixed(1)}:1 on ${mode === 'light' ? E.lightName : E.darkName} paper.`;
  return { fill: hex, text: hex, on, note, ratio: contrast(hex, bgCheck) };
}

/* ---------- Editions ----------------------------------------------------- */
const EDITIONS = {
  cyanotype: { name: 'Cyanotype', lightName: 'Cyanotype', darkName: 'Blueprint Night', mode: 'light', type: 'bookish', corners: 'arch', display: 'shelf', rating: 'stars', mix: [50, 25, 15, 10], mood: 'Cream laid paper, a blue engraving and one mustard marker.', plate: 0,
    accents: [['Cyanotype', '#2F4C8F', '#8FA8D8'], ['Oxblood', '#7A2620', '#D9928A'], ['Verdigris', '#2F6A5E', '#8CC2B3'], ['Aubergine ink', '#4E3352', '#B9A3C4']],
    dark: [2, 3, 6, 1], light: [4, 5], sky: [4, 5, 1], ground: [3, 6, 2],
    pal: { light: { bg: '#F2ECDF', surface: '#F7F2E7', marker: '#E3B23C' }, dark: { bg: '#1C1B19', surface: '#252320', marker: '#C99A3A' } } },
  matinee: { name: 'Matinée', lightName: 'Matinée', darkName: 'Late Show', mode: 'light', type: 'bauhaus', corners: 'ticket', display: 'grid', rating: 'stars', mix: [40, 10, 30, 20], mood: 'Monochrome Bauhaus paper. The marker is a punch of ink.', plate: 6,
    accents: [['Ink', '#111111', '#EDEAE3'], ['Bleach bypass', '#3F5F5C', '#93B5B0'], ['Carbon red', '#8E1F17', '#E08A80'], ['Graphite blue', '#3B4A63', '#A3B3D1']],
    dark: [1, 2, 3], light: [4, 5, 6], sky: [5, 6, 4], ground: [1, 2, 3],
    pal: { light: { bg: '#F6F4EE', surface: '#FBFAF6', marker: '#111111' }, dark: { bg: '#191817', surface: '#222120', marker: '#EDEAE3' } } },
  magichour: { name: 'Magic Hour', lightName: 'Magic Hour', darkName: 'Dusk', mode: 'light', type: 'bookish', corners: 'arch', display: 'list', rating: 'ten', mix: [35, 40, 15, 10], mood: 'Sun-bleached sand, long window shadows, thin clock numerals.', plate: 7,
    accents: [['Safelight', '#9A4A1A', '#E59A55'], ['Kodachrome', '#74500F', '#E0B45C'], ['Dusk rose', '#8A3E3A', '#E39A94'], ['Shade teal', '#275A5A', '#7FC0BE']],
    dark: [2, 4, 6], light: [1, 3, 5], sky: [3, 1, 5], ground: [4, 2, 6],
    pal: { light: { bg: '#F1E3C8', surface: '#F7EDDA', marker: '#EDB24A' }, dark: { bg: '#201A15', surface: '#2A221B', marker: '#8A5A22' } } },
  screening: { name: 'Screening Room', lightName: 'House Lights', darkName: 'Screening Room', mode: 'dark', type: 'mincho', corners: 'square', display: 'shelf', rating: 'stars', mix: [20, 0, 60, 20], mood: 'A charcoal stage, bone type, red as small jewellery.', plate: 1,
    accents: [['Shu', '#B3301C', '#ED6A52'], ['Ektachrome', '#2F5E8A', '#7FA6D6'], ['Nitrate', '#3F6A4A', '#9FB8A6'], ['Bone', '#1A1918', '#ECE8E1']],
    dark: [1, 2, 3, 4, 5, 6], light: [], sky: [6, 4], ground: [1, 3],
    pal: { light: { bg: '#ECE7DD', surface: '#F4F0E8', marker: '#1A1918' }, dark: { bg: '#1F1E1C', surface: '#282624', marker: '#C29243' } } },
};
const TYPE_NAMES = { bookish: ['Bookish', 'Newsreader / Jost', 'A well-kept journal'], arthouse: ['Arthouse', 'Bodoni Moda / Newsreader', 'Festival programme'], bauhaus: ['Bauhaus', 'Jost', 'Spec sheet'], mincho: ['Mincho', 'Shippori Mincho / Zen Kaku', 'Bilingual archive'] };

/* ---------- Films (titles and credits only; posters come from TMDB) ------ */
const F = (id, t, o, lang, y, d, rt, c, l) => ({ id, t, o, lang, y, d, rt, c, l });
const FILMS = [
  F('tob', 'Throne of Blood', '蜘蛛巣城', 'ja', 1957, 'Akira Kurosawa', 110, 'Japan', 'Japanese'),
  F('tks', 'Tokyo Story', '東京物語', 'ja', 1953, 'Yasujirō Ozu', 136, 'Japan', 'Japanese'),
  F('ptx', 'Paris, Texas', '', '', 1984, 'Wim Wenders', 145, 'West Germany', 'English'),
  F('itm', 'In the Mood for Love', '花樣年華', 'zh-Hant', 2000, 'Wong Kar-wai', 98, 'Hong Kong', 'Cantonese'),
  F('stk', 'Stalker', 'Сталкер', 'ru', 1979, 'Andrei Tarkovsky', 162, 'USSR', 'Russian'),
  F('cle', 'Cléo from 5 to 7', 'Cléo de 5 à 7', 'fr', 1962, 'Agnès Varda', 90, 'France', 'French'),
  F('brn', 'Burning', '버닝', 'ko', 2018, 'Lee Chang-dong', 148, 'South Korea', 'Korean'),
  F('lsp', 'Late Spring', '晩春', 'ja', 1949, 'Yasujirō Ozu', 108, 'Japan', 'Japanese'),
  F('yiy', 'Yi Yi', '一一', 'zh-Hant', 2000, 'Edward Yang', 173, 'Taiwan', 'Mandarin'),
  F('doh', 'Days of Heaven', '', '', 1978, 'Terrence Malick', 94, 'USA', 'English'),
  F('ikr', 'Ikiru', '生きる', 'ja', 1952, 'Akira Kurosawa', 143, 'Japan', 'Japanese'),
  F('aft', 'Aftersun', '', '', 2022, 'Charlotte Wells', 102, 'UK', 'English'),
  F('flw', 'Floating Weeds', '浮草', 'ja', 1959, 'Yasujirō Ozu', 119, 'Japan', 'Japanese'),
  F('hal', 'High and Low', '天国と地獄', 'ja', 1963, 'Akira Kurosawa', 143, 'Japan', 'Japanese'),
  F('mir', 'Mirror', 'Зеркало', 'ru', 1975, 'Andrei Tarkovsky', 107, 'USSR', 'Russian'),
  F('per', 'Persona', '', 'sv', 1966, 'Ingmar Bergman', 85, 'Sweden', 'Swedish'),
  F('chg', 'Chungking Express', '重慶森林', 'zh-Hant', 1994, 'Wong Kar-wai', 102, 'Hong Kong', 'Cantonese'),
  F('ugt', 'Ugetsu', '雨月物語', 'ja', 1953, 'Kenji Mizoguchi', 96, 'Japan', 'Japanese'),
  F('san', 'Sansho the Bailiff', '山椒大夫', 'ja', 1954, 'Kenji Mizoguchi', 124, 'Japan', 'Japanese'),
  F('hrk', 'Harakiri', '切腹', 'ja', 1962, 'Masaki Kobayashi', 133, 'Japan', 'Japanese'),
  F('rbd', 'Red Beard', '赤ひげ', 'ja', 1965, 'Akira Kurosawa', 185, 'Japan', 'Japanese'),
  F('hdf', 'The Hidden Fortress', '隠し砦の三悪人', 'ja', 1958, 'Akira Kurosawa', 139, 'Japan', 'Japanese'),
  F('yoj', 'Yojimbo', '用心棒', 'ja', 1961, 'Akira Kurosawa', 110, 'Japan', 'Japanese'),
  F('ply', 'Playtime', '', '', 1967, 'Jacques Tati', 124, 'France', 'French'),
  F('sdg', 'Stray Dog', '野良犬', 'ja', 1949, 'Akira Kurosawa', 122, 'Japan', 'Japanese'),
  F('rsh', 'Rashomon', '羅生門', 'ja', 1950, 'Akira Kurosawa', 88, 'Japan', 'Japanese'),
  F('ssm', 'Seven Samurai', '七人の侍', 'ja', 1954, 'Akira Kurosawa', 207, 'Japan', 'Japanese'),
  F('ran', 'Ran', '乱', 'ja', 1985, 'Akira Kurosawa', 162, 'Japan', 'Japanese'),
  F('bsw', 'The Bad Sleep Well', '悪い奴ほどよく眠る', 'ja', 1960, 'Akira Kurosawa', 151, 'Japan', 'Japanese'),
  F('dsu', 'Dersu Uzala', 'Дерсу Узала', 'ru', 1975, 'Akira Kurosawa', 142, 'USSR', 'Russian'),
  F('kgm', 'Kagemusha', '影武者', 'ja', 1980, 'Akira Kurosawa', 180, 'Japan', 'Japanese'),
  F('drm', 'Dreams', '夢', 'ja', 1990, 'Akira Kurosawa', 119, 'Japan', 'Japanese'),
  F('mdd', 'Madadayo', 'まあだだよ', 'ja', 1993, 'Akira Kurosawa', 134, 'Japan', 'Japanese'),
  F('dod', 'Dodes’ka-den', 'どですかでん', 'ja', 1970, 'Akira Kurosawa', 140, 'Japan', 'Japanese'),
  F('lrf', 'Portrait of a Lady on Fire', 'Portrait de la jeune fille en feu', 'fr', 2019, 'Céline Sciamma', 122, 'France', 'French'),
  F('pdy', 'Perfect Days', '', '', 2023, 'Wim Wenders', 124, 'Japan', 'Japanese'),
  F('pst', 'Past Lives', '', '', 2023, 'Celine Song', 106, 'USA', 'English'),
  F('ws', 'Wild Strawberries', 'Smultronstället', 'sv', 1957, 'Ingmar Bergman', 91, 'Sweden', 'Swedish'),
  F('lav', 'L’Avventura', '', 'it', 1960, 'Michelangelo Antonioni', 143, 'Italy', 'Italian'),
  F('aaf', 'An Autumn Afternoon', '秋刀魚の味', 'ja', 1962, 'Yasujirō Ozu', 113, 'Japan', 'Japanese'),
];
const FILM = Object.fromEntries(FILMS.map((f) => [f.id, f]));
const KUROSAWA = ['sdg', 'rsh', 'ikr', 'ssm', 'tob', 'hdf', 'bsw', 'yoj', 'hal', 'rbd', 'dod', 'dsu', 'kgm', 'ran', 'drm', 'mdd'];

/* ---------- Store (the prototype's local-first archive) ----------------- */
const TODAY = new Date(2026, 10, 29);
const D = (d, m = 10) => new Date(2026, m, d);
const STORE = {
  archive: 412, year: 86,
  entries: [
    { id: 'tob', date: D(29), r: 9, like: false, re: true, rev: true, no: 412 },
    { id: 'tks', date: D(28), r: 10, like: true, re: false, rev: false, no: 411 },
    { id: 'ptx', date: D(28), r: 8, like: false, re: false, rev: true, no: 410 },
    { id: 'itm', date: D(26), r: 9, like: true, re: true, rev: false, no: 409 },
    { id: 'stk', date: D(24), r: 7, like: false, re: true, rev: false, no: 408, pend: true },
    { id: 'cle', date: D(22), r: 8, like: false, re: false, rev: false, no: 407 },
    { id: 'brn', date: D(21), r: 8, like: false, re: false, rev: true, no: 406 },
    { id: 'lsp', date: D(19), r: 9, like: true, re: false, rev: false, no: 405 },
    { id: 'yiy', date: D(17), r: 10, like: true, re: false, rev: true, no: 404 },
    { id: 'doh', date: D(15), r: 7, like: false, re: false, rev: false, no: 403 },
    { id: 'ikr', date: D(12), r: 10, like: true, re: true, rev: false, no: 402 },
    { id: 'aft', date: D(9), r: 8, like: false, re: false, rev: false, no: 401 },
    { id: 'flw', date: D(6), r: 8, like: false, re: false, rev: false, no: 400 },
    { id: 'hal', date: D(3), r: 9, like: false, re: false, rev: true, no: 399 },
    { id: 'mir', date: D(30, 9), r: 6, like: false, re: false, rev: false, no: 398 },
    { id: 'per', date: D(28, 9), r: 8, like: false, re: false, rev: false, no: 397 },
    { id: 'chg', date: D(25, 9), r: 9, like: true, re: true, rev: false, no: 396 },
  ],
  watchlist: ['ugt', 'san', 'hrk', 'rbd', 'hdf', 'yoj', 'ply'],
  tonight: 'ugt',
  listeners: new Set(),
  emit() { this.listeners.forEach((f) => f()); },
  last(id) { return this.entries.find((e) => e.id === id); },
};
const SHELF_IDS = ['tob', 'tks', 'ptx', 'itm', 'stk', 'cle', 'brn', 'lsp', 'yiy', 'doh', 'ikr', 'aft', 'flw', 'hal', 'mir', 'per', 'chg', 'rsh', 'ssm', 'lrf', 'pdy', 'ws', 'lav', 'aaf'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WD = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const fmtStampDate = (d) => `${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3).toUpperCase()}`;

/* ---------- Icons (custom, 24 grid, 1.25 stroke) ------------------------- */
const ICONS = {
  log: '<path d="M6 20V11a6 6 0 0 1 12 0v9"/><path d="M12 10v6M9 13h6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  search: '<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/><path d="M7.6 9.2a3.2 3.2 0 0 1 2.2-1.9" stroke-width=".9"/>',
  shelf: '<path d="M3 20h18"/><path d="M5 20V6h3v14M10 20V9h3v11"/><path d="M15.2 8.4l2.9-.6 2.5 11.6"/>',
  diary: '<path d="M6 3h12v18H6z"/><path d="M9 8h6M9 12h6M9 16h4"/>',
  stats: '<path d="M4 7h16M4 12h9M4 17h13"/>',
  watchlist: '<path d="M7 3h10v18l-5-4-5 4z"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11"/><path d="M4.5 6h.5M4.5 12h.5M4.5 18h.5"/>',
  like: '<path d="M12 20s-7.5-4.6-7.5-10.2A4.2 4.2 0 0 1 12 7.4a4.2 4.2 0 0 1 7.5 2.4C19.5 15.4 12 20 12 20z"/>',
  rewatch: '<path d="M4 12a8 8 0 0 1 14-5.3"/><path d="M18.5 3v4h-4"/><path d="M20 12a8 8 0 0 1-14 5.3"/><path d="M5.5 21v-4h4"/>',
  review: '<path d="M13 4v16M17 4v16M19 4h-8a4 4 0 0 0 0 8h2"/>',
  settings: '<path d="M5 20v-8a7 7 0 0 1 14 0v8"/><path d="M3 20h18"/><circle cx="12" cy="15" r="1.2"/><path d="M12.8 14.2l2.6-3"/>',
  filter: '<path d="M4 6h16M7 12h10M10 18h4"/>',
  sort: '<path d="M8 4v16M5 17l3 3 3-3M16 20V4M13 7l3-3 3 3"/>',
  calendar: '<path d="M4 6h16v14H4zM4 10h16M8 3v5M16 3v5"/>',
  share: '<path d="M12 3v12M8 7l4-4 4 4M5 12v8h14v-8"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  back: '<path d="M21 12H3M8.7 8L3 12l5.7 4"/>',
  chevron: '<path d="M9 6l6 6-6 6"/>',
  chevdown: '<path d="M6 9l6 6 6-6"/>',
  more: '<circle cx="6" cy="12" r=".9"/><circle cx="12" cy="12" r=".9"/><circle cx="18" cy="12" r=".9"/>',
  offline: '<path d="M5 20v-8a7 7 0 0 1 5.6-6.9M13.4 5.1A7 7 0 0 1 19 12v8"/><path d="M3 20h18"/>',
  synced: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2.2"/>',
  pending: '<circle cx="12" cy="12" r="8"/><path d="M12 8v4l2.5 1.5"/>',
  error: '<circle cx="12" cy="12" r="8"/><path d="M6.4 17.6L17.6 6.4"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
  moon: '<path d="M19.5 14.5A8 8 0 1 1 9.5 4.5a6.4 6.4 0 0 0 10 10z"/>',
  grain: '<path d="M6 6h.4M12 5h.4M18 7h.4M8 11h.4M15 10h.4M5 15h.4M11 15h.4M18 14h.4M8 19h.4M14 19h.4"/>',
  density: '<path d="M4 5h16M4 9.7h16M4 14.3h16M4 19h16"/>',
  original: '<path d="M3.5 5h8M7.5 3v2M5 8.5c1.4 2.6 3.7 4.5 6.5 5.5M10 5c-.8 4-2.6 6.8-6 8.6"/><path d="M13.5 21l3.6-9 3.6 9M14.7 18h4.8"/>',
  star: '<path d="M12 3.6l2.5 5.3 5.8.7-4.3 4 1.1 5.7L12 16.5l-5.1 2.8 1.1-5.7-4.3-4 5.8-.7z"/>',
  grid: '<path d="M4 4h6.5v6.5H4zM13.5 4H20v6.5h-6.5zM4 13.5h6.5V20H4zM13.5 13.5H20V20h-6.5z"/>',
};
const ic = (name, size = 24, label) => `<svg class="ic${size === 20 ? ' s20' : size === 16 ? ' s16' : ''}" viewBox="0 0 24 24" ${label ? `role="img" aria-label="${esc(label)}"` : 'aria-hidden="true"'}>${ICONS[name] || ''}</svg>`;
const la = (len = 56, back = false) => {
  const w = len + 10; const head = `M${len - 5.73} 2 L${len} 6 L${len - 5.73} 10`;
  return `<svg class="la" width="${w}" height="12" viewBox="0 0 ${w} 12" aria-hidden="true" style="--la-grow:${((len + 8) / len).toFixed(3)}${back ? ';transform:scaleX(-1)' : ''}"><path class="la-line" d="M0 6H${len}"/><path class="la-head" d="${head}"/></svg>`;
};
/* Star with blunted tips */
const STAR_D = (() => { const pts = []; for (let i = 0; i < 10; i++) { const r = i % 2 ? 4.4 : 10; const a = -Math.PI / 2 + i * Math.PI / 5; pts.push([12 + r * Math.cos(a), 12.6 + r * Math.sin(a)]); } return 'M' + pts.map((p) => p.map((v) => v.toFixed(2)).join(' ')).join('L') + 'Z'; })();
function starSVG(state, size) { return `<svg class="star ${state}" viewBox="0 0 24 24" style="--ss:${size}px" aria-hidden="true"><path class="se" d="${STAR_D}"/><path class="sf" d="${STAR_D}"/></svg>`; }
const ratingText = (r) => { const s = Math.floor(r / 2); return r % 2 ? (s ? s + '½' : '½') : String(s); };
function starsHTML(r, size = 14) {
  if (r == null) return '';
  let out = ''; for (let i = 1; i <= 5; i++) { const v = r - (i - 1) * 2; out += starSVG(v >= 2 ? 'f' : v === 1 ? 'h' : 'e', size); }
  return `<span class="stars${size >= 40 ? ' s40' : ''}" role="img" aria-label="${ratingText(r)} out of 5">${out}</span>`;
}
const HEART_D = 'M12 20s-7.5-4.6-7.5-10.2A4.2 4.2 0 0 1 12 7.4a4.2 4.2 0 0 1 7.5 2.4C19.5 15.4 12 20 12 20z';
const heartSVG = (on, size = 14) => `<svg class="heart${on ? '' : ' off'}" viewBox="0 0 24 24" style="width:${size}px;height:${size}px" aria-hidden="true"><path d="${HEART_D}"/></svg>`;
/* Rating display for lists, per rating style */
function ratingDisplay(e, mode, size = 14) {
  if (!e) return '';
  if (mode === 'like') return e.like ? `${heartSVG(true, size)}<span class="vh">Liked</span>` : '';
  if (e.r == null) return e.like ? heartSVG(true, size) : '';
  if (mode === 'ten') return `<span class="ten-box" role="img" aria-label="${e.r} out of 10">${e.r}</span>`;
  return starsHTML(e.r, size);
}
const mono = () => '<span class="mono" aria-hidden="true"><i></i><b></b></span>';

/* ---------- Placeholder covers (§9) -------------------------------------- */
const ARCH = ['binding', 'still', 'label', 'leader'];
function pickW(r, w) { const t = w.reduce((a, b) => a + b, 0); let x = r() * t; for (let i = 0; i < w.length; i++) { if ((x -= w[i]) < 0) return i; } return 0; }
function coverSpec(film, theme, salt = 0) {
  const E = EDITIONS[theme]; const r = rng(hash(film.id + '|' + film.t) + salt * 7919);
  const arch = ARCH[pickW(r, E.mix)];
  const pick = (arr) => arr[Math.floor(r() * arr.length)];
  let cloth = 1 + Math.floor(r() * 6);
  if ((arch === 'leader' || arch === 'label') && E.dark.length) cloth = pick(E.dark);
  const sky = pick(E.sky); let ground = pick(E.ground); if (ground === sky) ground = E.ground[0];
  return { arch, cloth: arch === 'still' ? sky : cloth, ground, orn: Math.floor(r() * 5), dbl: r() < 1 / 3, band: r() < 1 / 4, wear: r() < 1 / 3,
    fmt: pick(['VHS', 'BETA', 'LD']), digit: 3 + Math.floor(r() * 6), hz: 55 + Math.floor(r() * 16), sil: Math.floor(r() * 6), sun: r() < 0.55, sx: 20 + Math.floor(r() * 50),
    cat: 1000 + Math.floor(r() * 9000), spineKind: pick(['dvd', 'vhs', 'bluray']), sliver: 14 + Math.floor(r() * 9), salt };
}
function rowSpecs(films, theme) {
  let prev = null;
  return films.map((f) => { let s = coverSpec(f, theme); let k = 0; while (prev && s.arch === prev.arch && s.cloth === prev.cloth && k < 8) s = coverSpec(f, theme, ++k); prev = s; return s; });
}
const ORN = [
  '<path d="M10 1.5L12.2 10 10 18.5 7.8 10Z M1.5 10L10 7.8 18.5 10 10 12.2Z"/>',
  '<path d="M4.5 18.5V9.5a5.5 5.5 0 0 1 11 0v9Z M10 4v14.5 M4.5 12h11"/>',
  '<circle cx="10" cy="10" r="8.5"/><circle cx="10" cy="10" r="1.4"/><circle cx="10" cy="4.6" r="2"/><circle cx="15.1" cy="8.3" r="2"/><circle cx="13.2" cy="14.4" r="2"/><circle cx="6.8" cy="14.4" r="2"/><circle cx="4.9" cy="8.3" r="2"/>',
  '<circle cx="10" cy="10" r="2.6"/>' + Array.from({ length: 9 }, (_, i) => { const a = -Math.PI / 2 + i * 2 * Math.PI / 9; return `<path d="M${(10 + 4 * Math.cos(a)).toFixed(2)} ${(10 + 4 * Math.sin(a)).toFixed(2)}L${(10 + 9.5 * Math.cos(a)).toFixed(2)} ${(10 + 9.5 * Math.sin(a)).toFixed(2)}"/>`; }).join(''),
  '<path d="M5.5 3L9 10 5.5 17 2 10Z M14.5 3L18 10 14.5 17 11 10Z M9 10H11"/>',
];
const SIL = [
  '<path d="M0 40V28C18 19 33 22 48 26S80 13 100 21V40Z"/>',
  '<path d="M0 40V33H64V30H67V33H100V40Z"/><path d="M8 33v7h1.6v-7zM22 33v7h1.6v-7zM36 33v7h1.6v-7zM50 33v7h1.6v-7z" opacity=".85"/>',
  '<path d="M0 40V36H100V40Z"/><path d="M67 36V22h2.2v14Z"/><circle cx="68" cy="17" r="8.5"/><circle cx="62" cy="21" r="5"/>',
  '<path d="M0 40V37H100V40Z"/><path d="M29.3 37V9h1.4v28Z"/><path d="M25.5 9h9v2.2h-9Z"/>',
  '<path d="M0 40V26H14V20H24V28H38V16H43V11H47V16H52V30H70V22H84V27H100V40Z"/>',
  '<path d="M0 40V37H100V40Z"/><path d="M38 37v-5.5l5-4h15l6 4h5v5.5Z"/><circle cx="45" cy="37" r="2.6"/><circle cx="62" cy="37" r="2.6"/>',
];
function coverHTML(film, theme, spec, o = {}) {
  spec = spec || coverSpec(film, theme);
  const cl = `var(--color-cloth-${spec.cloth})`, fl = `var(--color-foil-${spec.cloth})`;
  const e = STORE.last(film.id);
  const num = e ? `No. ${pad4(e.no)}` : `Cat. ${spec.cat}`;
  const short = film.t.length <= 14;
  const label = `${film.t}, ${film.y}${o.watched ? ', watched' : ''}`;
  let inner = '';
  if (spec.arch === 'binding') {
    inner = `<div class="cv-tex"></div><div class="cv-frame${spec.dbl ? ' dbl' : ''}"></div>${spec.band ? '<div class="cv-band"></div>' : `<div class="cv-no">${num}</div>`}
      <svg class="cv-orn" viewBox="0 0 20 20" aria-hidden="true">${ORN[spec.orn]}</svg>
      <div class="cv-tb"><div class="cv-title${short ? ' short' : ''}">${esc(film.t)}</div><i class="cv-hr"></i><div class="cv-dir">${esc(film.d)}</div>${spec.band ? `<div class="cv-yr">${film.y}</div>` : `<div class="cv-yr">${film.y}</div>`}</div>
      <div class="cv-letter">${esc(film.t.replace(/^The /, '')[0])}</div>`;
  } else if (spec.arch === 'label') {
    inner = `<div class="cv-tex"></div><div class="cv-strip"></div><div class="cv-label"><div class="lt">${esc(film.t)}</div><div class="lr"></div><div class="lm"><span>${film.y} · ${film.rt}′</span><span class="fmt">${spec.fmt}</span></div></div>
      <div class="cv-sideline"></div><div class="cv-foot">${mono()}</div>${spec.wear ? '<div class="cv-scuff"></div>' : ''}<div class="cv-letter">${esc(film.t.replace(/^The /, '')[0])}</div>`;
  } else if (spec.arch === 'still') {
    inner = `<div class="cv-still" style="--hz:${spec.hz}%;--sx:${spec.sx}%;--cl2:var(--color-cloth-${spec.ground})">${spec.sun ? '<i class="cv-sun"></i>' : ''}<i class="cv-ground"></i><svg class="cv-sil" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true">${SIL[spec.sil]}</svg></div>
      <div class="cv-grain22"></div><div class="cv-vig"></div>
      <div class="cv-stillband"><div class="st">${esc(film.t)}</div><div class="sy">${film.y}</div></div>`;
  } else {
    inner = `<div class="cv-tex"></div><div class="cv-ring"></div><div class="cv-digit">${spec.digit}</div><div class="cv-ltitle">${esc(film.t)}<span>${film.y}</span></div><div class="cv-letter" style="display:none"></div>`;
  }
  const punch = o.watched ? `<i class="cv-punch${o.anim ? ' anim' : ''}" aria-hidden="true"></i>` : '';
  return `<div class="cover ${spec.arch}${spec.arch === 'binding' && spec.band ? ' band' : ''}" style="--cl:${cl};--fl:${fl}" role="img" aria-label="${esc(label)}" data-film="${film.id}">${inner}${punch}</div>`;
}
/* Still-sky tweak: fix silhouette placement after build (bottom of sky) */
function spineHTML(film, theme, spec, o = {}) {
  spec = spec || coverSpec(film, theme);
  const titled = o.titled !== false; const tape = theme === 'screening';
  const w = titled ? ({ dvd: 34, vhs: 40, bluray: 44 })[spec.spineKind] : spec.sliver;
  const cl = `var(--color-cloth-${spec.arch === 'still' ? spec.ground : spec.cloth})`;
  const fl = `var(--color-foil-${spec.arch === 'still' ? spec.ground : spec.cloth})`;
  if (!titled) return `<div class="spine" style="width:${w}px;--cl:${cl};--fl:${fl}" aria-hidden="true"></div>`;
  return `<div class="spine${tape ? ' tape' : ''}" style="width:${w}px;--cl:${cl};--fl:${fl}" data-film="${film.id}" ${o.button ? `role="button" tabindex="0" aria-label="${esc(film.t)}, ${film.y}"` : `role="img" aria-label="${esc(film.t)} spine"`}>
    <div class="sb">${tape ? `<span>${film.y}</span>` : `${String(film.y).slice(2)}`}</div><div class="stt"><span>${esc(film.t)}</span></div><div class="smono">${mono()}</div></div>`;
}

/* ---------- Plates (original single-ink engravings, §4.4) ---------------- */
const R = (x, y, w, h, r = 0) => r ? `M${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}V${y + h - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + h}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + h - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z` : `M${x} ${y}H${x + w}V${y + h}H${x}Z`;
const Ci = (cx, cy, r) => `M${cx - r} ${cy}A${r} ${r} 0 1 0 ${cx + r} ${cy}A${r} ${r} 0 1 0 ${cx - r} ${cy}Z`;
const El = (cx, cy, rx, ry) => `M${cx - rx} ${cy}A${rx} ${ry} 0 1 0 ${cx + rx} ${cy}A${rx} ${ry} 0 1 0 ${cx - rx} ${cy}Z`;
const Po = (...p) => 'M' + p.reduce((a, v, i) => a + (i % 2 ? ' ' + v : (i ? 'L' : '') + v), '') + 'Z';
const Li = (x1, y1, x2, y2) => `M${x1} ${y1}L${x2} ${y2}`;
const around = (cx, cy, d, n, r, a0 = -90) => Array.from({ length: n }, (_, i) => { const a = (a0 + i * 360 / n) * Math.PI / 180; return Ci(+(cx + d * Math.cos(a)).toFixed(1), +(cy + d * Math.sin(a)).toFixed(1), r); }).join('');
const can = (cx, y, rx, ry, h) => `M${cx - rx} ${y}V${y + h}A${rx} ${ry} 0 0 0 ${cx + rx} ${y + h}V${y}A${rx} ${ry} 0 0 1 ${cx - rx} ${y}Z`;
const PLATES = [
  { n: 'I', name: 'The Projectionist', draw() { return {
    regions: [['l', R(6, 176, 228, 9)], ['beam', Po(158, 93, 236, 46, 236, 154, 158, 107)], ['x', R(64, 170, 52, 6, 1)], ['h', Po(82, 124, 98, 124, 102, 170, 78, 170)],
      ['x', Ci(114, 52, 20)], ['p', around(114, 52, 11, 5, 4.6, -60)], ['s', Ci(114, 52, 3)],
      ['h!', R(46, 78, 86, 46, 4)], ['x', R(46, 110, 86, 14, 2)], ['p', R(54, 86, 34, 1.2) + R(54, 91, 34, 1.2) + R(54, 96, 34, 1.2)], ['x', R(132, 90, 22, 20, 2)], ['s', El(156, 100, 3.5, 10)],
      ['l', Ci(72, 44, 28)], ['h', Ci(72, 44, 13)], ['p', around(72, 44, 19.5, 5, 6.2)], ['s', Ci(72, 44, 4)], ['p', Ci(72, 44, 1.4)], ['s', Ci(28, 114, 3.2)]],
    lines: [R(46, 78, 86, 46, 4), R(132, 90, 22, 20, 2), El(156, 100, 3.5, 10), Ci(72, 44, 28), Ci(114, 52, 20), Po(82, 124, 98, 124, 102, 170, 78, 170), R(64, 170, 52, 6, 1), Li(6, 176, 234, 176), Li(78, 70, 84, 78), Li(108, 70, 104, 78), Li(46, 100, 28, 114)],
    fines: [Li(158, 93, 236, 46), Li(158, 107, 236, 154), Li(160, 100, 236, 100), Li(160, 97, 236, 74), Li(160, 103, 236, 126), Ci(72, 44, 25)] }; } },
  { n: 'II', name: 'The Reel', draw() { return {
    regions: [['l', R(6, 178, 228, 9)], ['x', El(96, 179, 58, 4)], ['h', Ci(84, 114, 62)], ['x', Ci(84, 114, 25)], ['p', around(84, 114, 41, 3, 13.5, -90)], ['s', Ci(84, 114, 7)], ['p', Ci(84, 114, 2.4)],
      ['x', El(176, 180, 60, 5)], ['h!', can(176, 150, 56, 13, 14)], ['x', `M200 157V171A56 13 0 0 0 232 162V150A56 13 0 0 1 200 157Z`], ['l!', El(176, 150, 56, 13)], ['p', R(140, 154, 30, 7)]],
    lines: [Ci(84, 114, 62), Ci(84, 114, 7), can(176, 150, 56, 13, 14), El(176, 150, 56, 13), Li(6, 178, 234, 178), 'M60 172C74 184 98 186 120 180'],
    fines: [Ci(84, 114, 57), El(176, 150, 50, 10.5), around(84, 114, 41, 3, 13.5, -90), 'M64 176C78 186 100 188 122 184', R(140, 154, 30, 7)],
    extra: '<text x="155" y="159.6" font-size="5" text-anchor="middle" letter-spacing="1.2" class="e-sm">REEL 3</text>' }; } },
  { n: 'III', name: 'The House', draw() {
    const xs = [26, 93, 160]; const reg = [['l', R(6, 178, 228, 9)], ['x', El(120, 179, 104, 4)]]; const lin = [Li(6, 178, 234, 178)]; const fin = [];
    xs.forEach((x, i) => { reg.push(['h', R(x, 54, 54, 80, 10)], ['l', R(x + 7, 61, 40, 66, 6)]); lin.push(R(x, 54, 54, 80, 10)); fin.push(R(x + 7, 61, 40, 66, 6), Li(x + 27, 64, x + 27, 124));
      if (i === 1) { reg.push(['l!', Po(x - 2, 134, x + 56, 134, x + 63, 152, x - 9, 152)], ['x', Po(x - 9, 152, x + 63, 152, x + 63, 158, x - 9, 158)]); lin.push(Po(x - 2, 134, x + 56, 134, x + 63, 152, x - 9, 152), Po(x - 9, 152, x + 63, 152, x + 63, 158, x - 9, 158)); }
      else { reg.push(['x', R(x + 4, 134, 46, 18, 3)]); lin.push(R(x + 4, 134, 46, 18, 3)); } });
    [17, 84, 151, 218].forEach((x) => { reg.push(['x', R(x, 104, 8, 46, 2)], ['s', R(x + 1, 150, 6, 28)]); lin.push(R(x, 104, 8, 46, 2)); });
    return { regions: reg, lines: lin, fines: fin, extra: '<text x="120" y="50" font-size="7" text-anchor="middle" letter-spacing="2" class="e-sm">ROW C · 12</text>' }; } },
  { n: 'IV', name: 'The Slate', draw() {
    const stripes = [62, 90, 118, 146, 174].map((x) => Po(x, 72, x + 14, 72, x + 4, 86, x - 10, 86)).join('');
    const stripesT = [62, 90, 118, 146, 174].map((x) => Po(x, 56, x + 14, 56, x + 4, 70, x - 10, 70)).join('');
    return { regions: [['x', Po(58, 177, 198, 177, 194, 183, 62, 183)], ['x', R(52, 86, 140, 90, 3)], ['p', R(60, 112, 124, 1.3) + R(60, 136, 124, 1.3) + R(60, 158, 124, 1.3) + R(120, 112, 1.3, 46)],
      ['p', R(52, 72, 140, 14)], ['s', stripes], ['p', R(52, 56, 140, 14), 'rotate(-14 52 70)'], ['s', stripesT, 'rotate(-14 52 70)'], ['s', Ci(55, 71, 3.2)]],
      lines: [R(52, 86, 140, 90, 3), R(52, 72, 140, 14), [R(52, 56, 140, 14), 'rotate(-14 52 70)']], fines: [],
      extra: '<g class="e-chalk" font-size="7" letter-spacing="1.6"><text x="64" y="106">PROD. INTERTITLE</text><text x="64" y="130">SCENE</text><text x="126" y="130">TAKE</text><text x="64" y="152">ROLL</text><text x="126" y="152">DATE</text><text x="64" y="171">DIR. —</text><text x="100" y="130" font-size="12" font-family="var(--p-font-newsreader)">7</text><text x="164" y="130" font-size="12">3</text></g>' }; } },
  { n: 'V', name: 'The Camera', draw() { return {
    regions: [['l', R(6, 182, 228, 7)], ['x', Po(117, 118, 123, 118, 124, 186, 116, 186)], ['h!', Po(114, 118, 124, 118, 82, 182, 74, 182)], ['h!', Po(116, 118, 126, 118, 168, 182, 160, 182)], ['x', R(100, 108, 40, 12, 2)],
      ['l', Ci(102, 42, 23)], ['h', Ci(142, 38, 18)], ['p', around(102, 42, 13, 5, 5)], ['p', around(142, 38, 10, 5, 3.8)], ['s', Ci(102, 42, 3.4)], ['s', Ci(142, 38, 3)],
      ['h!', R(78, 64, 84, 46, 3)], ['x', R(138, 64, 24, 46, 3)], ['x', R(62, 74, 16, 11, 1)], ['x', R(162, 76, 16, 22, 1)], ['h!', Po(178, 73, 198, 64, 198, 110, 178, 101)], ['s', El(198, 87, 2.8, 23)]],
    lines: [R(78, 64, 84, 46, 3), Ci(102, 42, 23), Ci(142, 38, 18), R(162, 76, 16, 22, 1), Po(178, 73, 198, 64, 198, 110, 178, 101), R(62, 74, 16, 11, 1), R(100, 108, 40, 12, 2), Po(114, 118, 124, 118, 82, 182, 74, 182), Po(116, 118, 126, 118, 168, 182, 160, 182), Li(6, 182, 234, 182), Li(102, 42, 108, 64), Li(142, 38, 134, 64), Ci(110, 90, 6)],
    fines: [Li(98, 150, 140, 150), Li(110, 90, 120, 98)] }; } },
  { n: 'VI', name: 'The Stub', draw() {
    let z = 'M50 70H190'; for (let y = 70, k = 0; y < 146; y += 5, k++) z += `L${k % 2 ? 190 : 185} ${y + 5}`; z += 'L50 146V116A8 8 0 0 0 50 100Z';
    return { regions: [['x', z, 'translate(5 6) rotate(-8 120 108)'], ['p', z, 'rotate(-8 120 108)'], ['l', z, 'rotate(-8 120 108)']],
      lines: [[z, 'rotate(-8 120 108)']], fines: [[R(60, 78, 116, 60) + Li(152, 80, 152, 136), 'rotate(-8 120 108)']],
      extra: '<g transform="rotate(-8 120 108)" class="e-ink"><text x="106" y="104" font-size="13" text-anchor="middle" letter-spacing="3">ADMIT ONE</text><text x="106" y="120" font-size="7" text-anchor="middle" letter-spacing="1.8">SCREEN 2 · ROW C · SEAT 12</text><text x="106" y="132" font-size="7.5" text-anchor="middle" font-style="italic">No. 0413</text><path d="M168 98L170.5 108 168 118 165.5 108Z M158 108L168 105.5 178 108 168 110.5Z" fill="currentColor"/></g>' }; } },
  { n: 'VII', name: 'The Keeper', draw() { return {
    regions: [['l', R(6, 186, 228, 6)], ['x', El(120, 187, 70, 4)], ['x', can(120, 168, 62, 11, 14)], ['h!', can(114, 148, 58, 11, 14)], ['l!', El(114, 148, 58, 11)], ['x!', can(126, 128, 54, 10, 14)], ['l!', El(126, 128, 54, 10)],
      ['p', R(98, 156, 26, 7)], ['l!', El(130, 106, 40, 17)], ['h', 'M100 98C112 84 150 82 166 98C150 92 120 92 100 104Z'], ['l!', 'M164 108C182 118 168 132 140 126C122 123 104 122 96 116C110 118 128 120 142 120C160 120 168 116 164 108Z'],
      ['l!', Ci(92, 106, 13)], ['h!', Po(81, 98, 83, 84, 92, 94)], ['h!', Po(94, 93, 102, 85, 103, 99)]],
    lines: [can(120, 168, 62, 11, 14), can(114, 148, 58, 11, 14), El(114, 148, 58, 11), can(126, 128, 54, 10, 14), El(126, 128, 54, 10), El(130, 106, 40, 17), Ci(92, 106, 13), Po(81, 98, 83, 84, 92, 94), Po(94, 93, 102, 85, 103, 99), 'M164 108C182 118 168 132 140 126C122 123 104 122 96 116', Li(6, 186, 234, 186)],
    fines: ['M84 106q3 2.4 6 0', 'M94 106q3 2.4 6 0', 'M91 110l1 1 1-1', 'M120 94q4 6 2 12M134 92q4 6 2 14M148 94q3 6 1 12', El(126, 128, 48, 8), R(98, 156, 26, 7)],
    extra: '<text x="111" y="161.4" font-size="4.6" text-anchor="middle" letter-spacing="1" class="e-sm">REEL 1</text>' }; } },
  { n: 'VIII', name: 'The Viewer', draw() { return {
    regions: [['x', R(8, 6, 224, 188, 3)], ['p', Po(216, 10, 44, 22, 44, 104, 196, 104)], ['beam', Po(216, 10, 44, 22, 44, 104, 196, 104)], ['p', R(44, 22, 152, 82)],
      ['h!', R(16, 152, 62, 48, 9)], ['h!', R(162, 152, 62, 48, 9)], ['h!', R(86, 148, 68, 52, 10)], ['s', 'M96 168C98 150 108 142 120 142C132 142 142 150 144 168Z'], ['s', Ci(120, 128, 13)]],
    lines: [R(44, 22, 152, 82), R(16, 152, 62, 48, 9), R(162, 152, 62, 48, 9), R(86, 148, 68, 52, 10)],
    fines: [Li(216, 10, 44, 22), Li(216, 10, 44, 104), Li(216, 10, 196, 104), R(48, 26, 144, 74)],
    extra: '<path d="M110 120a12 12 0 0 1 17-3" fill="none" stroke="var(--color-bg)" stroke-width=".8" stroke-linecap="round"/>' }; } },
];
let PLATE_UID = 0;
function plateSVG(i, o = {}) {
  const P = PLATES[i]; const d = P.draw(); const u = 'pl' + (++PLATE_UID);
  const fillH = { l: `url(#${u}l)`, h: `url(#${u}h)`, x: `url(#${u}x)`, s: 'currentColor', p: 'var(--plate-paper, var(--color-bg))', beam: `url(#${u}b)` };
  const fillF = { l: 'var(--color-cloth-6)', h: 'var(--color-cloth-5)', x: 'var(--color-cloth-3)', s: 'var(--color-cloth-1)', p: 'var(--plate-paper, var(--color-bg))', beam: 'var(--plate-paper, var(--color-bg))' };
  const reg = (map) => d.regions.map(([t0, path, tr]) => { const op = t0.endsWith('!'); const t = op ? t0.slice(0, -1) : t0; const T = tr ? ` transform="${tr}"` : ''; return (op && map === fillH ? `<path d="${path}" fill="var(--plate-paper, var(--color-bg))"${T}/>` : '') + `<path d="${path}" fill="${map[t]}"${T}${t === 's' && map === fillF ? ' class="e-solid"' : ''}/>`; }).join('');
  const lp = (arr, cls) => (arr || []).map((x) => Array.isArray(x) ? `<path class="${cls}" d="${x[0]}" transform="${x[1]}"/>` : `<path class="${cls}" d="${x}"/>`).join('');
  const defs = `<defs>
    <pattern id="${u}h" width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0V3" stroke="currentColor" stroke-width=".6"/></pattern>
    <pattern id="${u}x" width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0V3M0 0H3" stroke="currentColor" stroke-width=".6"/></pattern>
    <pattern id="${u}l" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)"><path d="M0 0V4" stroke="currentColor" stroke-width=".4"/></pattern>
    <pattern id="${u}b" width="5" height="5" patternUnits="userSpaceOnUse"><circle cx="1.2" cy="1.2" r=".45" fill="currentColor"/><circle cx="3.7" cy="3.7" r=".35" fill="currentColor"/></pattern>
  </defs>`;
  const label = o.label || `Plate ${P.n}, ${P.name}: an engraving`;
  return `<svg class="plate-svg" viewBox="0 0 240 200" role="img" aria-label="${esc(label)}"${o.w ? ` style="max-width:${o.w}px"` : ''}>${defs}
    <g class="e-hatch">${reg(fillH)}</g><g class="e-flat">${reg(fillF)}</g>${lp(d.lines, 'e-line')}${lp(d.fines, 'e-fine')}${d.extra || ''}</svg>`;
}
const plateCaption = (i) => `<p class="t-label plate-cap">Pl. ${PLATES[i].n} · ${PLATES[i].name}</p>`;

/* App icon (the i in a doorway) */
function appIconSVG(size, variant = 'light', sun = false) {
  const dark = variant === 'dark';
  const tile = dark ? '#1F1E1C' : '#F2ECDF', ink = dark ? '#ECE8E1' : '#221E1A', bar = dark ? '#C29243' : '#E3B23C';
  const sw = Math.max(1, size / 48) * (100 / size);
  const W = 56, x0 = 50 - W / 2, base = 82, top = base - 56;
  const arch = `M${x0} ${base}V${top + W / 2}A${W / 2} ${W / 2} 0 0 1 ${x0 + W} ${top + W / 2}V${base}`;
  const glyph = sun ? `<clipPath id="sc${size}"><rect x="0" y="0" width="100" height="${base}"/></clipPath><circle cx="50" cy="${base - 4}" r="15" fill="${bar}" clip-path="url(#sc${size})"/>`
    : `<rect x="45" y="${base - 34}" width="10" height="34" fill="${bar}"/><circle cx="50" cy="${base - 34 - 6 - 5}" r="5" fill="${ink}"/>`;
  return `<svg class="app-icon" width="${size}" height="${size}" viewBox="0 0 100 100" role="img" aria-label="Intertitle app icon${sun ? ', setting-sun alternate' : ''}${dark ? ', dark' : ''}"><rect width="100" height="100" fill="${tile}"/>${glyph}<path d="${arch}" fill="none" stroke="${ink}" stroke-width="${sw.toFixed(2)}"/><path d="M${x0 - 6} ${base}H${x0 + W + 6}" stroke="${ink}" stroke-width="${sw.toFixed(2)}"/></svg>`;
}
