/* =========================================================================
   INTERTITLE · documentation page: settings, drawer, plates
   ========================================================================= */
const KEY = 'intertitle.ds.v1';
const ROOT = document.documentElement;
const DEFAULTS = { theme: 'cyanotype', mode: 'light', accent: 1, custom: '#FF00AA', type: 'bookish', corners: 'arch', density: 'comfortable', display: 'shelf', rating: 'stars', texture: 'on', originals: 'different' };
window.SETTINGS = (() => { try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s && EDITIONS[s.theme]) return Object.assign({}, DEFAULTS, s); } catch (e) { /* storage unavailable */ }
  const d = Object.assign({}, DEFAULTS);
  try { if (matchMedia('(prefers-reduced-transparency: reduce)').matches || (navigator.connection && navigator.connection.saveData) || (navigator.deviceMemory && navigator.deviceMemory <= 2)) d.texture = 'off'; } catch (e) { /* noop */ }
  return d; })();
const DARKQ = matchMedia('(prefers-color-scheme: dark)');
const resolvedMode = () => SETTINGS.mode === 'system' ? (DARKQ.matches ? 'dark' : 'light') : SETTINGS.mode;
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(SETTINGS)); } catch (e) { /* storage unavailable */ } };
let ACCENT_FIT = null;
function setAttrs(el, a) { Object.entries(a).forEach(([k, v]) => el.setAttribute('data-' + k, v)); }
const attrsFor = (theme, mode, o = {}) => ({ theme, mode, type: o.type || EDITIONS[theme].type, corners: o.corners || EDITIONS[theme].corners, density: o.density || 'comfortable', texture: SETTINGS.texture });
const attrStr = (a) => Object.entries(a).map(([k, v]) => `data-${k}="${v}"`).join(' ');

function applySettings() {
  const mode = resolvedMode();
  setAttrs(ROOT, { theme: SETTINGS.theme, mode, type: SETTINGS.type, corners: SETTINGS.corners, density: SETTINGS.density, texture: SETTINGS.texture, rating: SETTINGS.rating, originals: SETTINGS.originals });
  ['--color-accent', '--color-accent-text', '--color-focus', '--color-on-accent'].forEach((p) => ROOT.style.removeProperty(p));
  ACCENT_FIT = null;
  if (SETTINGS.accent === 'custom') {
    ROOT.removeAttribute('data-accent');
    ACCENT_FIT = fitAccent(SETTINGS.custom, SETTINGS.theme, mode);
    ROOT.style.setProperty('--color-accent', ACCENT_FIT.fill); ROOT.style.setProperty('--color-accent-text', ACCENT_FIT.text); ROOT.style.setProperty('--color-on-accent', ACCENT_FIT.on);
    if (SETTINGS.theme !== 'screening' && SETTINGS.theme !== 'matinee') ROOT.style.setProperty('--color-focus', ACCENT_FIT.fill);
  } else if (SETTINGS.accent > 1) ROOT.setAttribute('data-accent', SETTINGS.accent); else ROOT.removeAttribute('data-accent');
  const mc = $('meta[name="theme-color"]'); if (mc) mc.setAttribute('content', css('--color-bg'));
  if (SETTINGS.type === 'arthouse' || SETTINGS.type === 'mincho') loadExtraFonts();
  save();
}
const css = (p, el = ROOT) => getComputedStyle(el).getPropertyValue(p).trim();
function setSetting(k, v) { SETTINGS[k] = v; applySettings(); refresh(k); }
function applyEdition(ed) {
  const E = EDITIONS[ed];
  Object.assign(SETTINGS, { theme: ed, mode: E.mode, accent: 1, type: E.type, corners: E.corners, display: E.display, rating: E.rating, density: 'comfortable', originals: 'different' });
  applySettings(); refresh('edition');
}
let fontsLoaded = false;
function loadExtraFonts() {
  if (fontsLoaded) return; fontsLoaded = true;
  const l = document.createElement('link'); l.rel = 'stylesheet';
  l.href = 'https://fonts.googleapis.com/css2?family=Bodoni+Moda:ital,opsz,wght@0,6..96,400..900;1,6..96,400..900&family=Shippori+Mincho+B1:wght@400;500;700;800&family=Zen+Kaku+Gothic+New:wght@300;400;500;700&display=swap';
  document.head.appendChild(l);
  const k = document.createElement('link'); k.rel = 'stylesheet';
  k.href = 'https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@400;500&display=swap&text=' + encodeURIComponent('버닝');
  document.head.appendChild(k);
}

/* ---------- Plate I ------------------------------------------------------ */
let OPEN_APPS = [];
function renderOpening() {
  const host = $('#open-phones');
  host.innerHTML = ['Today', 'Shelf', 'Log · stamped'].map((c) => `<div class="ph"><div class="phone zoomed"></div><p class="t-label ph-cap">${c}</p></div>`).join('');
  const ph = $$('.phone', host);
  OPEN_APPS = [
    new PhoneApp(ph[0], { tab: 'today' }),
    new PhoneApp(ph[1], { tab: 'shelf', display: 'shelf' }),
    new PhoneApp(ph[2], { tab: 'today', sheet: { mode: 'rate', film: 'ugt', value: 9, saved: true, no: STORE.archive + 1, undoable: true } }),
  ];
  const E = EDITIONS[SETTINGS.theme]; const mode = resolvedMode();
  { const mn = mode === 'light' ? E.lightName : E.darkName; $('#meta-edition').textContent = mn === E.name ? `${E.name} · ${mode}` : `${E.name} · ${mn}`; }
  $('#meta-type').textContent = TYPE_NAMES[SETTINGS.type][1];
  $('#meta-corners').textContent = SETTINGS.corners[0].toUpperCase() + SETTINGS.corners.slice(1) + ' · ' + SETTINGS.density;
  $('#pal-ed').textContent = $('#meta-edition').textContent;
  const roles = [['Ink', '--color-ink'], ['Ink 2', '--color-ink-2'], ['Muted', '--color-muted'], ['Rule', '--color-rule-strong'], ['Paper', '--color-bg'], ['Marker', '--color-marker'], ['Plate', '--color-engraving'], ['Accent', '--color-accent']];
  $('#palette').innerHTML = roles.map(([n, v]) => { const hex = css(v); return `<div class="pal"><i class="dot" style="--c:var(${v})"></i><span class="t-label">${n}</span><span class="t-caption">${hex.replace('#', '')}</span></div>`; }).join('');
}

/* ---------- Plate II ----------------------------------------------------- */
function renderPlate2() {
  $('#p2-arch').innerHTML = `${plateSVG(0, { w: 400 })}${plateCaption(0)}`;
  const kit = [
    ['Arch', '.arch · --arch-stroke', '<div class="arch" style="width:64px;height:76px"></div>'],
    ['Marker', '.marker · --color-marker', '<span class="t-quote" style="text-indent:0">one <span class="marker">film</span></span>'],
    ['Line-arrow', '.line-arrow · 40 / 56 / 96', `<div style="display:grid;gap:10px;justify-items:start">${la(40)}${la(56)}${la(96)}</div>`],
    ['Chapter mark', '.chapter-mark · 40 × 1', '<div style="display:grid;justify-items:center"><span class="t-wordmark">Diary</span><hr class="chapter-mark c"></div>'],
    ['Ticket punch', '.punch · 8px', `<div style="width:64px">${coverHTML(FILM.lsp, SETTINGS.theme, null, { watched: true })}</div>`],
    ['Stamp · hairline', '--stamp-style: hairline', stampHTML({ stamp: 'hairline' }, 413, TODAY, false).replace('stamp-in', '')],
    ['Stamp · seal', '--stamp-style: seal', stampHTML({ stamp: 'seal' }, 413, TODAY, false).replace('stamp-in', '')],
    ['Leader ring', '.leader · 24 / 48', '<div style="display:flex;gap:18px;align-items:center"><span class="leader-ring" role="img" aria-label="Loading"></span><span class="leader-ring lg"><span class="d">3</span></span></div>'],
    ['Perforation', '.perforation · Ticket only', '<div class="perforation" style="width:120px"></div>'],
    ['Sprocket', '.sprocket · docs, share card', '<div class="sprocket" style="width:120px"></div>'],
    ['Fleuron', 'docs, share card', `<svg viewBox="0 0 20 20" width="30" height="30" style="color:var(--color-ink)" aria-hidden="true"><path d="${'M10 1.5L12.2 10 10 18.5 7.8 10Z M1.5 10L10 7.8 18.5 10 10 12.2Z'}" fill="currentColor"/></svg>`],
    ['Monogram', 'bar + dot · seal, spines', `<div style="display:flex;gap:14px;align-items:flex-end;color:var(--color-ink)">${mono()}<span class="seal-mark">${mono()}</span></div>`],
  ];
  $('#kit').innerHTML = kit.map(([n, t, h]) => `<div><span class="t-label">${n}</span><div class="spec">${h}</div><span class="tk"><code>${t}</code></span></div>`).join('');
  const fl = attrStr(attrsFor('matinee', 'light'));
  $('#plates8').innerHTML = PLATES.map((p, i) => `<figure tabindex="0" aria-label="Plate ${p.n}, ${p.name}. Press to see the flat variant."><div class="pw"><div class="en">${plateSVG(i, { w: 160 })}</div><div class="fl" ${fl} aria-hidden="true" style="border:1px solid var(--color-rule);padding:8px;background:var(--color-bg)">${plateSVG(i, { w: 140 })}</div></div><figcaption class="t-label">Pl. ${p.n} · ${p.name}</figcaption><span class="t-caption" style="margin-top:2px">${['Docs, onboarding 1', 'Empty shelf', 'Empty watchlist', 'Empty lists', 'Empty search', 'Empty stats', 'Empty diary, offline', 'Onboarding 3, Year card'][i]}</span></figure>`).join('');
  $$('#plates8 figure').forEach((f) => { const t = () => f.classList.toggle('flip'); f.addEventListener('click', t); f.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); t(); } }); });
  $('#app-icons').innerHTML = `<figure>${appIconSVG(192)}<figcaption class="t-caption">192 · manifest</figcaption></figure><figure>${appIconSVG(48)}<figcaption class="t-caption">48</figcaption></figure><figure>${appIconSVG(29)}<figcaption class="t-caption">29</figcaption></figure><figure>${appIconSVG(96, 'dark')}<figcaption class="t-caption">Screening</figcaption></figure><figure>${appIconSVG(96, 'light', true)}<figcaption class="t-caption">Alt · setting sun</figcaption></figure><figure>${appIconSVG(29, 'light', true)}<figcaption class="t-caption">29</figcaption></figure>`;
  $('#iconset').innerHTML = Object.keys(ICONS).filter((k) => !['plus', 'chevdown', 'grid'].includes(k)).slice(0, 28).map((k) => `<div title="${k}">${ic(k, 24, k)}</div>`).join('');
}

/* ---------- Plate III ---------------------------------------------------- */
const ROLES = [['label', 't-label', 'Films in the archive'], ['wordmark', 't-wordmark', 'Intertitle'], ['caption', 't-caption', '1957 · 110 min · No. 0412'], ['body', 't-body', 'Log a film in two taps.'], ['body-serif', 't-body-serif', 'A quiet note on a loud film.'],
  ['title', 't-title', 'Throne of Blood'], ['quote', 't-quote', '“Printed for one.”'], ['sheet-head', 't-sheet-head', 'Log a film'], ['headline', 't-headline', 'The Hidden Fortress'], ['display', 't-display', 'November'], ['day', 't-day', '29'], ['numeral', 't-numeral', '412'], ['original', 't-original', 'Throne of Blood / <span lang="ja">蜘蛛巣城</span>']];
function renderRoles() {
  $('#roles').innerHTML = ROLES.map(([n, c, s]) => `<div class="r"><span class="t-label">${n}</span><div class="smp ${c}" data-role="${n}">${s}</div><span class="spec" data-spec="${n}"></span></div>`).join('');
  requestAnimationFrame(updateRoleSpecs);
  $('#p3-desc').textContent = 'Type · ' + TYPE_NAMES[SETTINGS.type][1];
}
function updateRoleSpecs() {
  $$('#roles [data-role]').forEach((el) => {
    const cs = getComputedStyle(el); const fam = cs.fontFamily.split(',')[0].replace(/["']/g, '');
    const size = parseFloat(cs.fontSize); const ls = cs.letterSpacing === 'normal' ? 0 : parseFloat(cs.letterSpacing) / size;
    const lh = cs.lineHeight === 'normal' ? '—' : Math.round(parseFloat(cs.lineHeight));
    $(`[data-spec="${el.dataset.role}"]`).innerHTML = `${esc(fam)} ${cs.fontWeight}<br>${Math.round(size)} / ${lh} · ${ls >= 0 ? '+' : '−'}${Math.abs(ls).toFixed(3).replace(/0+$/, '').replace(/\.$/, '') || 0}em`;
  });
}
function renderPairings() {
  const mode = resolvedMode();
  $('#pairings').innerHTML = Object.entries(TYPE_NAMES).map(([k, [n, fam, mood]]) => {
    const a = attrStr({ theme: SETTINGS.theme, mode, type: k, corners: SETTINGS.corners, density: 'comfortable', texture: SETTINGS.texture });
    const cfg = { theme: SETTINGS.theme, rating: SETTINGS.rating, originals: 'show', stamp: 'hairline' };
    return `<div class="pairing" ${a}><div style="display:flex;justify-content:space-between;align-items:baseline"><span class="t-label">${n}</span><span class="t-caption">${fam}</span></div>
      <div><div class="t-display pd">Throne of Blood</div><div class="t-original po">Throne of Blood / <span lang="ja">蜘蛛巣城</span></div></div>
      <div style="border-top:1px solid var(--color-rule)">${diaryRowHTML(STORE.entries.find((e) => e.id === 'tob'), cfg)}</div>
      <div class="statrow"><div class="stat"><span class="t-label">Films</span><span class="v">86</span></div><div class="stat"><span class="t-label">Hours</span><span class="v">212<span class="t-unit">h</span></span></div></div>
      <p class="t-quote" style="text-indent:0">${mood}.</p></div>`;
  }).join('');
}

/* ---------- Plate IV ----------------------------------------------------- */
const POSTER_COPY = { cyanotype: ['Printed for ', 'one', '.'], matinee: ['Two taps. ', 'Logged', '.'], magichour: ['The light was ', 'perfect', '.'], screening: ['Tonight, the ', 'archive', '.'] };
const POSTER_FILMS = { cyanotype: ['tks', 'lsp', 'ptx', 'aft'], matinee: ['per', 'ws', 'cle', 'ply'], magichour: ['doh', 'pdy', 'pst', 'lav'], screening: ['tob', 'ran', 'yoj', 'hdf'] };
function renderPosters() {
  $('#posters').innerHTML = Object.entries(EDITIONS).map(([k, E], idx) => {
    const a = attrStr(attrsFor(k, E.mode));
    const films = POSTER_FILMS[k].map((id) => FILM[id]); const specs = rowSpecs(films, k);
    const cfg = { theme: k, rating: E.rating, originals: 'different', stamp: (k === 'matinee' || k === 'screening') ? 'seal' : 'hairline' };
    const [q1, qm, q2] = POSTER_COPY[k];
    const pal = ['bg', 'ink', 'ink-2', 'muted', 'rule-strong', 'accent', 'marker', 'engraving', 'cloth-1', 'cloth-2', 'cloth-3', 'cloth-4', 'cloth-5', 'cloth-6'];
    return `<article class="poster" ${a} data-ed="${k}" aria-label="${E.name} edition">
      <div class="ph"><span class="t-label">Edition ${'ABCD'[idx]}</span><div class="seg" role="group" aria-label="${E.name} mode"><button data-pm="light" aria-pressed="${E.mode === 'light'}">Light</button><button data-pm="dark" aria-pressed="${E.mode === 'dark'}">Dark</button></div></div>
      <div><h3 class="pname">${E.name}</h3><span class="t-caption" data-pmname>${E.mode === 'light' ? E.lightName : E.darkName} · ${TYPE_NAMES[E.type][0]} · ${E.corners}</span></div>
      <div class="arch parch">${plateSVG(E.plate, { w: 170 })}${plateCaption(E.plate)}</div>
      <p class="t-quote pq">${q1}<span class="marker">${qm}</span>${q2}</p>
      <div class="covers4">${films.map((f, i) => coverHTML(f, k, specs[i], { watched: i === 0 })).join('')}</div>
      <div style="border-top:1px solid var(--color-rule)">${diaryRowHTML(Object.assign({}, STORE.entries[1], { id: films[0].id }), cfg)}</div>
      <div class="pctl"><button class="btn btn-primary" tabindex="-1">Saved · Close</button><span class="tag">${E.corners}</span></div>
      <div class="palrow" aria-hidden="true">${pal.map((p) => `<i style="--c:var(--color-${p})"></i>`).join('')}</div>
      <p class="t-caption">${E.mood}</p>
    </article>`; }).join('');
  $$('#posters .poster').forEach((p) => p.addEventListener('click', (e) => { const b = e.target.closest('[data-pm]'); if (!b) return; const E = EDITIONS[p.dataset.ed];
    p.setAttribute('data-mode', b.dataset.pm); p.classList.remove('swap'); void p.offsetWidth; p.classList.add('swap');
    $$('[data-pm]', p).forEach((x) => x.setAttribute('aria-pressed', x === b)); $('[data-pmname]', p).textContent = `${b.dataset.pm === 'light' ? E.lightName : E.darkName} · ${TYPE_NAMES[E.type][0]} · ${E.corners}`; }));
}
const AUDIT_ROLES = [['ink', 4.5], ['ink-2', 4.5], ['muted', 4.5, 'surface'], ['rule-strong', 3], ['star-empty', 3], ['accent-text', 4.5], ['on-accent', 4.5, 'accent'], ['on-marker', 4.5, 'marker'], ['engraving', 3], ['focus', 3], ['danger', 4.5], ['success', 4.5]];
function probe(theme, mode, accent) {
  const p = document.createElement('div'); setAttrs(p, attrsFor(theme, mode)); if (accent) p.setAttribute('data-accent', accent); p.style.display = 'none'; document.body.appendChild(p);
  const get = (r) => getComputedStyle(p).getPropertyValue('--color-' + r).trim(); const out = {};
  ['bg', 'surface', 'accent', 'marker', 'rule', ...AUDIT_ROLES.map((r) => r[0])].forEach((r) => out[r] = get(r)); p.remove(); return out;
}
function renderAudit() {
  const cols = []; Object.keys(EDITIONS).forEach((k) => ['light', 'dark'].forEach((m) => cols.push([k, m, probe(k, m)])));
  let fails = 0;
  const rows = AUDIT_ROLES.map(([r, th, against]) => `<tr><td><span class="t-label">${r}</span></td><td class="t-caption">≥ ${th}${against ? ' vs ' + against : ''}</td>${cols.map(([k, m, v]) => {
    let bg = against === 'accent' ? v.accent : against === 'marker' ? v.marker : (k === 'magichour' && m === 'light' ? '#E8D3AF' : v.bg);
    let c = contrast(v[r], bg); if (against === 'surface') c = Math.min(c, contrast(v[r], v.bg));
    const ok = c >= th - 0.05; if (!ok) fails++;
    return `<td><span class="sw" style="--c:${v[r]}"></span>${v[r].replace(/rgba?\(.*\)/, 'rgba')} <span class="${ok ? 'ok' : 'no'}">${c.toFixed(1)} ${ok ? '✓' : '✗'}</span></td>`; }).join('')}</tr>`).join('');
  $('#audit-wrap').innerHTML = `<table class="tbl"><thead><tr><th>Role</th><th>Threshold</th>${cols.map(([k, m]) => `<th>${EDITIONS[k].name}<br>${m === 'light' ? EDITIONS[k].lightName : EDITIONS[k].darkName}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table>
    <p class="note" style="margin-top:12px">${fails ? fails + ' checks below threshold.' : 'All ' + AUDIT_ROLES.length * cols.length + ' checks pass.'} Magic Hour light is measured against its darkest wash stop, #E8D3AF. Muted is measured on both paper and surface; the lower ratio is shown.</p>`;
}

/* ---------- Plate V ------------------------------------------------------ */
const STAGE = { decade: 'all', focus: 'tob' };
function renderStage() {
  const cfg = { theme: 'screening', rating: 'stars', originals: 'show', stamp: 'seal', interactive: true };
  const host = $('#stage-archive'); host.innerHTML = archiveHTML(cfg, STAGE);
  const t = $('[data-tapes]', host); const f = t && $('.focus', t); if (f) { t.style.position = 'relative'; t.scrollLeft = f.offsetLeft - (t.clientWidth - f.offsetWidth) / 2; }
}
function bindStage() {
  $('#stage-archive').addEventListener('click', (e) => {
    const b = e.target.closest('[data-decade],[data-arch],.spine[data-film]'); if (!b) return;
    const ids = () => KUROSAWA.filter((id) => STAGE.decade === 'all' || (FILM[id].y >= STAGE.decade && FILM[id].y < STAGE.decade + 10));
    if (b.dataset.decade) { STAGE.decade = b.dataset.decade === 'all' ? 'all' : +b.dataset.decade; STAGE.focus = null; }
    else if (b.dataset.arch) { const l = ids(); const cur = l.includes(STAGE.focus) ? STAGE.focus : l[Math.min(4, l.length - 1)]; STAGE.focus = l[(l.indexOf(cur) + +b.dataset.arch + l.length) % l.length]; }
    else STAGE.focus = b.dataset.film;
    renderStage(); const nb = $(`#stage-archive [data-decade="${STAGE.decade}"]`); if (b.dataset.decade && nb) nb.focus();
  });
  $('#stage-archive').addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.spine[role="button"]')) { e.preventDefault(); e.target.click(); } });
}
function renderLibrary() {
  const host = $('#lib-arch'); const w = Math.max(280, host.clientWidth - 2 * (window.innerWidth < 768 ? 10 : 28) - 12);
  const h = window.innerWidth < 768 ? 112 : 150;
  const cfg = { theme: SETTINGS.theme, rating: SETTINGS.rating, originals: SETTINGS.originals, coverH: h };
  $$('.shelf-row', host).forEach((r) => r.remove());
  host.insertAdjacentHTML('beforeend', shelfRowsHTML(SHELF_IDS.concat(['sdg', 'rsh', 'ssm', 'ugt', 'san', 'hrk', 'rbd']), cfg, w, { h, maxRows: 3 }));
  const T = SETTINGS.theme; const names = { binding: 'Binding', label: 'Label', still: 'Still', leader: 'Leader' };
  $('#arch-legend').innerHTML = ARCH.map((a, i) => { const f = FILM[['ikr', 'hdf', 'doh', 'stk'][i]]; const s = Object.assign(coverSpec(f, T), { arch: a, cloth: a === 'still' ? EDITIONS[T].sky[0] : (EDITIONS[T].dark[i % Math.max(1, EDITIONS[T].dark.length)] || 3) });
    return `<div style="width:72px;display:grid;gap:8px">${coverHTML(f, T, s)}<span class="t-label">${names[a]}</span><span class="t-caption">${EDITIONS[T].mix[i]}%</span></div>`; }).join('');
}
function renderSpecimen() {
  const T = SETTINGS.theme; const films = [FILM.tob, FILM.yiy, FILM.pdy, FILM.stk];
  $('#specimen').innerHTML = ARCH.map((a, i) => { const f = films[i]; const base = coverSpec(f, T);
    const s = Object.assign(base, { arch: a, band: a === 'binding' ? false : base.band, cloth: a === 'still' ? EDITIONS[T].sky[0] : (EDITIONS[T].dark[i % EDITIONS[T].dark.length] || base.cloth) });
    return `<div><div class="cell-label"><span class="t-label">${['Binding · cloth-bound book', 'Still · duotone horizon', 'Label · tape case', 'Leader · countdown'][i]}</span><span class="t-caption">240 / 120 / 64 / 36</span></div>
      <div class="sz">${[240, 120, 64, 36].map((w) => `<div style="width:${w}px;flex:none">${coverHTML(f, T, s, { watched: w === 120 })}</div>`).join('')}</div></div>`; }).join('');
}

/* ---------- Plate VI ----------------------------------------------------- */
let PROTO = null;
function renderProto() {
  if (!PROTO) PROTO = new PhoneApp($('#proto'), { interactive: true, tab: 'today', onDisplay: (d) => { PROTO.st.display = null; setSetting('display', d); } });
  else PROTO.render();
  $('#proto-display').innerHTML = ['grid', 'shelf', 'list'].map((d) => `<button aria-pressed="${SETTINGS.display === d}" data-pd="${d}">${d}</button>`).join('');
}
function renderBoards() {
  const cfg = { theme: SETTINGS.theme, rating: SETTINGS.rating, originals: SETTINGS.originals, stamp: (SETTINGS.theme === 'matinee' || SETTINGS.theme === 'screening') ? 'seal' : 'hairline' };
  const sheets = [['Search-first', { mode: 'search' }], ['Rating · editing', { mode: 'rate', film: 'ugt', value: 7, editing: true }], ['Saved · stamped', { mode: 'rate', film: 'ugt', value: 9, saved: true, no: STORE.archive + 1, undoable: true, like: true }]];
  const tb = (c) => `<div class="mini-bar" data-corners="${c}"><div class="tabbar" style="height:64px;padding-bottom:0">${tabbarHTML('diary').replace(/^<nav class="tabbar" aria-label="Main">|<\/nav>$/g, '')}</div></div>`;
  const ent = STORE.entries;
  $('#boards').innerHTML = `
  <div class="board" style="grid-column:1/-1"><div class="bh"><span class="t-label">Log sheet · three states</span><span class="t-caption">tested at 375 × 667 · first star saves</span></div>
    <div class="board-sheets">${sheets.map(([n, st]) => `<div><span class="t-caption lbl">${n}</span><div class="sheet-static">${sheetHTML(cfg, st)}</div></div>`).join('')}</div></div>
  <div class="board"><div class="bh"><span class="t-label">Buttons</span><span class="t-caption">32 / 40 / 48 · hit 44</span></div>
    <div><span class="t-caption lbl">Line-arrow CTA · one per hero</span><div class="row"><button class="cta">Log it ${la(56)}</button></div></div>
    <div><span class="t-caption lbl">Primary · the ink bar (never accent)</span><div class="row"><button class="btn btn-primary">Saved · Close</button><button class="btn btn-primary" aria-disabled="true">Disabled</button></div></div>
    <div><span class="t-caption lbl">Secondary · boxed hairline</span><div class="row"><button class="btn btn-secondary">Watchlist</button><button class="btn btn-secondary" aria-pressed="true">Selected</button><button class="btn btn-secondary is-pressed">Pressed</button><button class="btn btn-secondary" aria-disabled="true">Off</button></div></div>
    <div><span class="t-caption lbl">Quiet · icon · destructive</span><div class="row"><button class="btn-quiet">Reset to edition</button><button class="icon-btn" aria-label="Settings">${ic('settings')}</button><button class="btn btn-secondary btn-danger">Delete entry</button></div></div>
    <div><span class="t-caption lbl">Focus · 2px ring with a 2px paper gap</span><div class="row"><button class="btn btn-primary" style="outline:2px solid var(--color-focus);outline-offset:2px;box-shadow:0 0 0 2px var(--color-bg)">Focused</button></div></div></div>
  <div class="board"><div class="bh"><span class="t-label">Inputs &amp; toggles</span><span class="t-caption">ledger lines, not boxes</span></div>
    <label class="field"><span class="t-label">Search</span><span class="search-field">${ic('search', 20)}<input type="search" placeholder="Films, directors, years"></span></label>
    <label class="field is-error"><span class="t-label">List name</span><input value="Late Kurosawa, my favourites, the long ones" aria-invalid="true" aria-describedby="err1"><span class="field-error" id="err1">${ic('error', 16)}Keep it under 32 characters.</span></label>
    <textarea class="ruled" rows="4" aria-label="Review sample">The rain in the last reel is the whole film.</textarea>
    <div class="toggles2"><button class="btoggle" aria-pressed="true">${ic('like', 20)}Liked</button><button class="btoggle" aria-pressed="false">${ic('rewatch', 20)}Rewatch</button></div>
    <div class="row" style="justify-content:space-between"><span class="t-label">Texture</span><button class="switch" role="switch" aria-checked="true" aria-label="Texture"><span>ON</span><span>OFF</span></button></div>
    <div class="row" style="justify-content:space-between"><span class="t-label">Display</span><div class="seg" role="group" aria-label="Display sample"><button aria-pressed="false">Grid</button><button aria-pressed="true">Shelf</button><button aria-pressed="false">List</button></div></div></div>
  <div class="board"><div class="bh"><span class="t-label">Ratings</span><span class="t-caption">stored 1–10 · lossless</span></div>
    <div><span class="t-caption lbl">Stars · 12 · 14 · 20 · 40</span><div class="row" style="align-items:flex-end">${starsHTML(9, 12)}${starsHTML(9, 14)}${starsHTML(9, 20)}${starsHTML(9, 40)}</div></div>
    <div><span class="t-caption lbl">10-point · list box and scale</span><div class="row"><span class="ten-box">9</span><span class="ten-box">7</span></div><div class="rater" style="margin-top:8px">${raterHTML(Object.assign({}, cfg, { rating: 'ten' }), { value: 9 }).replace(/^<div class="rater[^"]*">|<\/div>$/g, '')}</div></div>
    <div><span class="t-caption lbl">Like · list glyph and sheet toggle</span><div class="row">${heartSVG(true, 14)}<span class="t-caption">Liked</span>${heartSVG(false, 14)}<span class="t-caption">Rated, not liked</span></div><div style="margin-top:8px">${raterHTML(Object.assign({}, cfg, { rating: 'like' }), { like: true, saved: true })}</div></div></div>
  <div class="board"><div class="bh"><span class="t-label">Navigation</span><span class="t-caption">Log is ink in every edition</span></div>
    <div><span class="t-caption lbl">Square · labels only (archive)</span>${tb('square')}</div>
    <div><span class="t-caption lbl">Ticket · notched log cell</span>${tb('ticket')}</div>
    <div><span class="t-caption lbl">Arch · arch-topped log cell</span>${tb('arch')}</div>
    <div><span class="t-caption lbl">Sync status line</span><div style="display:grid;gap:10px">
      <div class="statusline" style="padding:0"><i class="sync-dot"></i><span class="t-label">On this phone · synced 14:02</span></div>
      <div class="statusline" style="padding:0"><i class="sync-dot ring"></i><span class="t-label">On this phone · 2 waiting</span></div>
      <div class="statusline" style="padding:0"><i class="sync-dot ring"></i><span class="t-label">On this phone · offline</span></div>
      <div class="statusline" style="padding:0"><i class="sync-dot" style="background:var(--color-danger)"></i><span class="t-label">Sync paused · tap to retry</span></div></div></div></div>
  <div class="board"><div class="bh"><span class="t-label">Diary · ledger lines</span><span class="t-caption">row ${SETTINGS.density === 'compact' ? 56 : 72}</span></div>
    <div><div class="month-head"><div class="r" style="text-align:left"><span class="t-label">Diary / 2026</span><span class="t-caption">14 films</span></div></div><h3 class="t-display" style="margin:4px 0 8px -2px">November</h3>
    ${ent.slice(0, 5).map((e, i) => diaryRowHTML(e, cfg, { prev: ent[i - 1] })).join('')}</div></div>
  <div class="board"><div class="bh"><span class="t-label">Stats</span><span class="t-caption">one hero numeral</span></div>
    <div style="text-align:center"><div class="t-numeral">86</div><span class="t-label">Films in 2026</span></div>
    <div class="statrow"><div class="stat"><span class="t-label">Hours</span><span class="v">212<span class="t-unit">h</span></span></div><div class="stat"><span class="t-label">Countries</span><span class="v">19</span></div><div class="stat"><span class="t-label">Rewatch</span><span class="v">12</span></div></div>
    ${calendarHTML()}${histHTML()}
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;align-items:center">${dialHTML()}${creditsHTML(5)}</div>
    <div class="gauge"><div class="track"><i style="width:71.6%"></i></div><span class="t-caption">86 / 120</span></div></div>
  <div class="board"><div class="bh"><span class="t-label">States</span><span class="t-caption">empty · offline · loading · confirm</span></div>
    <div class="empty"><div class="arch">${plateSVG(1, { w: 150 })}${plateCaption(1)}</div><p class="t-quote">Every archive starts with one <span class="marker">film</span>.</p><button class="cta">Log your first ${la(56)}</button></div>
    <div style="display:grid;grid-template-columns:96px 1fr;gap:16px;align-items:center;border-top:1px solid var(--color-rule);padding-top:16px">${plateSVG(6, { w: 96 })}<div><p class="t-title">The projector’s running; the internet isn’t.</p><p class="t-caption" style="margin-top:4px">You can still log films; they’ll sync later.</p></div></div>
    <div style="display:grid;grid-template-columns:36px 1fr 48px;gap:12px;align-items:center" aria-label="Loading" role="status"><div class="hatch" style="aspect-ratio:2/3"></div><div style="display:grid;gap:8px"><div class="hatch" style="height:12px;width:70%"></div><div class="hatch" style="height:10px;width:40%"></div></div><span class="leader-ring" style="justify-self:end"></span></div>
    <div class="toast" role="status"><span class="t-label">Added to watchlist</span><button class="btn-quiet">Undo</button></div>
    <div class="dialog notched"><h4 class="t-sheet-head">Delete this entry?</h4><p class="t-body ink2">No. 0412 will be removed from your diary. This can’t be undone.</p><div class="row" style="justify-content:flex-end"><button class="btn btn-secondary">Keep</button><button class="btn btn-secondary btn-danger">Delete</button></div></div></div>
  <div class="board"><div class="bh"><span class="t-label">Film cards · grid</span><span class="t-caption">punch = watched · ribbon = watchlist</span></div>
    <div class="cgrid">${['tob', 'ugt', 'itm'].map((id, i) => { const f = FILM[id]; const e = STORE.last(id); return `<div class="ccard">${coverHTML(f, SETTINGS.theme, null, { watched: !!e })}<div class="meta"><span class="t-caption">${f.y}</span>${STORE.watchlist.includes(id) ? ic('watchlist', 16, 'On watchlist') : ''}${ratingDisplay(e, SETTINGS.rating, 12)}</div></div>`; }).join('')}</div>
    <p class="t-caption">Long-press any cover (450 ms) to log it. No “+” badges.</p></div>`;
}

/* ---------- Plate VII ---------------------------------------------------- */
function renderMatrix() {
  const eds = Object.keys(EDITIONS); const types = Object.keys(TYPE_NAMES);
  let h = `<div class="rh-col"></div>${types.map((t) => `<div class="mh"><span class="t-label">${TYPE_NAMES[t][0]}</span><br><span class="t-caption">${TYPE_NAMES[t][1]}</span></div>`).join('')}`;
  eds.forEach((k) => { const E = EDITIONS[k]; h += `<div class="rh rh-col"><span class="t-label">${E.name}</span><br><span class="t-caption">${E.mode === 'light' ? E.lightName : E.darkName}${(E.mode === 'light' ? E.lightName : E.darkName) === E.name ? '' : ''} · ${E.mode}</span></div>`;
    types.forEach((t) => { h += `<div class="mphone"><div class="phone zoomed" ${attrStr(attrsFor(k, E.mode, { type: t }))} data-mx="${k}|${t}" aria-label="${E.name} with ${TYPE_NAMES[t][0]}" role="img"></div></div>`; }); });
  $('#matrix').innerHTML = h;
  $$('#matrix [data-mx]').forEach((el) => { const [k] = el.dataset.mx.split('|'); new PhoneApp(el, { tab: 'today', mini: true, theme: k, rating: EDITIONS[k].rating, originals: 'different' }); });
  let c = `<div class="rh-col"></div>${eds.map((k) => `<div class="mh"><span class="t-label">${EDITIONS[k].name}</span></div>`).join('')}`;
  ['square', 'ticket', 'arch'].forEach((cn) => { c += `<div class="rh rh-col"><span class="t-label">${cn}</span></div>`;
    eds.forEach((k) => { c += `<div class="cbar" ${attrStr(attrsFor(k, EDITIONS[k].mode, { corners: cn }))}><div class="sheet-edge"><i class="grab"></i><i class="sh-div"></i></div>${tabbarHTML('shelf')}</div>`; }); });
  $('#corners-grid').innerHTML = c;
  const fitA = fitAccent('#FF00AA', 'magichour', 'dark');
  $('#stress').innerHTML = `<div class="mphone"><div class="phone zoomed" id="stressA" ${attrStr(attrsFor('magichour', 'dark', { type: 'arthouse', corners: 'ticket', density: 'compact' }))} style="--color-accent:${fitA.fill};--color-accent-text:${fitA.text};--color-focus:${fitA.fill};--color-on-accent:${fitA.on}"></div><p class="t-caption" style="margin-top:12px;text-align:center;max-width:240px">Magic Hour · Dusk · Arthouse · compact · Ticket<br>custom #FF00AA → ${fitA.fill}</p></div>
    <div class="mphone"><div class="phone zoomed" id="stressB" ${attrStr(attrsFor('cyanotype', 'light', { type: 'mincho', corners: 'square' }))}></div><p class="t-caption" style="margin-top:12px;text-align:center;max-width:240px">Cyanotype · Mincho · Square · Like mode</p></div>
    <div class="ncap"><span class="t-label">Stress strip</span><p class="nothing" style="margin-top:12px">Nothing <em>breaks</em>.</p><p class="t-body ink2" style="margin-top:16px;max-width:36ch">A shocking-pink custom accent is snapped into the Dusk band, checked against paper and on-accent, and kept clear of the marker hue. ${esc(fitA.note)}</p></div>`;
  new PhoneApp($('#stressA'), { tab: 'today', theme: 'magichour', rating: 'stars', density: 'compact', sheet: { mode: 'rate', film: 'tob', value: 7, editing: true } });
  new PhoneApp($('#stressB'), { tab: 'diary', theme: 'cyanotype', rating: 'like', originals: 'show' });
}

/* ---------- Plate VIII --------------------------------------------------- */
function renderTokens() {
  const L = probe(SETTINGS.theme, 'light', SETTINGS.accent > 1 ? SETTINGS.accent : null), Dk = probe(SETTINGS.theme, 'dark', SETTINGS.accent > 1 ? SETTINGS.accent : null);
  const pL = document.createElement('div'); setAttrs(pL, attrsFor(SETTINGS.theme, 'light')); pL.style.display = 'none'; document.body.appendChild(pL);
  const pD = document.createElement('div'); setAttrs(pD, attrsFor(SETTINGS.theme, 'dark')); pD.style.display = 'none'; document.body.appendChild(pD);
  const g = (el, p) => getComputedStyle(el).getPropertyValue(p).trim();
  const colorRoles = ['bg', 'canvas', 'surface', 'sunken', 'ink', 'ink-2', 'muted', 'rule', 'rule-strong', 'star-empty', 'accent', 'on-accent', 'accent-text', 'marker', 'on-marker', 'engraving', 'focus', 'danger', 'success', 'label-band', 'seal', 'cloth-1', 'cloth-2', 'cloth-3', 'cloth-4', 'cloth-5', 'cloth-6'];
  const cell = (v) => `<span class="sw" style="--c:${v}"></span>${esc(v)}`;
  let rows = `<tr class="grp"><td colspan="4">Tier 2 · colour roles · ${EDITIONS[SETTINGS.theme].name}</td></tr>` + colorRoles.map((r) => `<tr><td>--color-${r}</td><td>${cell(g(pL, '--color-' + r))}</td><td>${cell(g(pD, '--color-' + r))}</td><td class="t-caption">${r.startsWith('cloth') ? 'cloth-' + r.slice(6) : r}</td></tr>`).join('');
  rows += `<tr class="grp"><td colspan="4">Tier 2 · type roles · ${TYPE_NAMES[SETTINGS.type][0]}</td></tr>` + ['label', 'caption', 'body', 'body-serif', 'title', 'quote', 'sheet-head', 'headline', 'display', 'day', 'original'].map((r) => `<tr><td>--type-${r}-*</td><td colspan="2">${esc(g(ROOT, `--type-${r}-font`).split(',')[0].replace(/"/g, ''))} ${g(ROOT, `--type-${r}-weight`)} · ${g(ROOT, `--type-${r}-size`)} / ${g(ROOT, `--type-${r}-lh`)} · ${g(ROOT, `--type-${r}-track`)}</td><td class="t-caption">text-${r}</td></tr>`).join('');
  rows += `<tr><td>--type-numeral-*</td><td colspan="2">${esc(g(ROOT, '--numeral-family').split(',')[0].replace(/"/g, ''))} ${css('--numeral-weight')} · ${g(ROOT, '--type-numeral-size')} / ${g(ROOT, '--type-numeral-lh')}</td><td class="t-caption">text-numeral</td></tr>`;
  rows += `<tr class="grp"><td colspan="4">Tier 2 · shape · ${SETTINGS.corners} · ${SETTINGS.density}</td></tr>` + ['--radius-control', '--radius-card', '--radius-sheet', '--radius-dialog', '--radius-cover', '--radius-tag', '--row-h', '--gutter', '--hit', '--ctl-sm', '--ctl-md', '--ctl-lg'].map((p) => `<tr><td>${p}</td><td colspan="2">${esc(g(ROOT, p))}</td><td class="t-caption">${p.replace('--radius-', 'rounded-').replace('--', '')}</td></tr>`).join('');
  rows += `<tr class="grp"><td colspan="4">Tier 2 · motion</td></tr>` + ['--dur-fast', '--dur-base', '--dur-slow', '--dur-sheet', '--dur-stamp', '--dur-roll', '--ease-out', '--ease-in-out', '--ease-settle'].map((p) => `<tr><td>${p}</td><td colspan="2">${esc(g(ROOT, p))}</td><td class="t-caption">${p.startsWith('--dur') ? 'duration-' + p.slice(6) : p.replace('--ease-', 'ease-')}</td></tr>`).join('');
  rows += `<tr class="grp"><td colspan="4">Tier 3 · component</td></tr>` + ['--sheet-radius', '--sheet-max-h', '--cover-radius', '--tabbar-h', '--header-h', '--logcell-radius', '--spine-w-vhs', '--star-size-sheet'].map((p) => `<tr><td>${p}</td><td colspan="2">${esc(g(ROOT, p))}</td><td class="t-caption">—</td></tr>`).join('');
  pL.remove(); pD.remove();
  $('#tokens-table').innerHTML = `<table class="tbl"><thead><tr><th>Role</th><th>Light</th><th>Dark</th><th>Tailwind</th></tr></thead><tbody>${rows}</tbody></table>`;
  void L; void Dk;
}
const TW = `<b>// tailwind.config.js · preset</b>
colors: {
  bg: 'var(--color-bg)', canvas: 'var(--color-canvas)',
  surface: 'var(--color-surface)', sunken: 'var(--color-sunken)',
  ink: 'var(--color-ink)', 'ink-2': 'var(--color-ink-2)',
  muted: 'var(--color-muted)', rule: 'var(--color-rule)',
  'rule-strong': 'var(--color-rule-strong)',
  'star-empty': 'var(--color-star-empty)',
  accent: 'var(--color-accent)', 'on-accent': 'var(--color-on-accent)',
  'accent-text': 'var(--color-accent-text)',
  marker: 'var(--color-marker)', 'on-marker': 'var(--color-on-marker)',
  engraving: 'var(--color-engraving)', focus: 'var(--color-focus)',
  danger: 'var(--color-danger)', success: 'var(--color-success)',
  cloth: { 1: 'var(--color-cloth-1)', … 6: 'var(--color-cloth-6)' },
  'label-band': 'var(--color-label-band)',
  foil: 'var(--color-foil)', seal: 'var(--color-seal)',
},
fontFamily: {
  display: 'var(--font-display)', ui: 'var(--font-ui)',
  script: 'var(--font-script-serif)',
  'script-sans': 'var(--font-script-sans)',
  numeral: 'var(--numeral-family)',
},
fontSize: { <b>// [size, { lineHeight, letterSpacing, fontWeight }]</b>
  label: ['var(--type-label-size)', { lineHeight: 'var(--type-label-lh)',
          letterSpacing: 'var(--type-label-track)' }],
  … caption, body, 'body-serif', title, quote, 'sheet-head',
    headline, display, numeral, 'numeral-xl', day, original
},
borderRadius: {
  control: 'var(--radius-control)', card: 'var(--radius-card)',
  sheet: 'var(--radius-sheet)', dialog: 'var(--radius-dialog)',
  cover: 'var(--radius-cover)', pill: '999px',
},
spacing: { hit: 'var(--hit)', gutter: 'var(--gutter)',
  row: 'var(--row-h)', tabbar: 'calc(64px + var(--safe-bottom))' },
boxShadow: { 'lift-1': 'var(--lift-1)',
  'lift-sheet': 'var(--lift-sheet)', 'lift-cover': 'var(--lift-cover)' },
transitionDuration: { fast: '120ms', base: '200ms', slow: '320ms',
  sheet: '380ms', stamp: '240ms', roll: '600ms' },
transitionTimingFunction: { out: 'var(--ease-out)',
  'in-out': 'var(--ease-in-out)', settle: 'var(--ease-settle)' },
zIndex: { sticky: 10, tabbar: 20, sheet: 40, stamp: 50,
  dialog: 60, drawer: 70 },
screens: { sm: '390px', md: '768px', lg: '1120px' },`;

/* ---------- Drawer ------------------------------------------------------- */
const SEGS = [['mode', 'Mode', [['light', 'Light'], ['dark', 'Dark'], ['system', 'System']]], ['type', 'Type', [['bookish', 'Bookish'], ['arthouse', 'Arthouse'], ['bauhaus', 'Bauhaus'], ['mincho', 'Mincho']]],
  ['corners', 'Corners', [['square', 'Square'], ['ticket', 'Ticket'], ['arch', 'Arch']]], ['density', 'Density', [['comfortable', 'Comfortable'], ['compact', 'Compact']]],
  ['display', 'Shelf display', [['grid', 'Grid'], ['shelf', 'Shelf'], ['list', 'List']]], ['rating', 'Rating', [['stars', 'Stars'], ['ten', '10-point'], ['like', 'Like']]],
  ['originals', 'Original titles', [['show', 'Show'], ['hide', 'Hide'], ['different', 'If different']]]];
function renderDrawer() {
  const mode = resolvedMode(); const E = EDITIONS[SETTINGS.theme];
  const cards = Object.entries(EDITIONS).map(([k, X]) => `<button class="ed-card" data-ed="${k}" aria-pressed="${SETTINGS.theme === k}" ${attrStr(attrsFor(k, X.mode))}>
      <span class="ec-top"><span class="ec-sw">${['bg', 'ink', 'marker', 'engraving', 'accent'].map((r) => `<i style="--c:var(--color-${r})"></i>`).join('')}</span><span class="arch"><span class="t-numeral">412</span></span></span>
      <span class="ec-b"><span class="t-label" style="color:var(--color-ink)">${X.name}</span><span class="t-caption">${X.mood}</span></span></button>`).join('');
  const acc = E.accents.map(([n, l, d], i) => `<button class="swatch" data-acc="${i + 1}" aria-pressed="${SETTINGS.accent === i + 1}" aria-label="${n}" title="${n}"><i style="--c:${mode === 'light' ? l : d}"></i></button>`).join('');
  const accName = SETTINGS.accent === 'custom' ? 'Custom' : E.accents[SETTINGS.accent - 1][0];
  $('#drawer-body').innerHTML = `
    <div class="dsec"><span class="t-label">Edition</span><div class="ed-cards">${cards}</div></div>
    <div class="dsec"><span class="t-label">Refine</span>
      ${SEGS.slice(0, 1).map(segRow).join('')}
      <div class="dline"><span class="t-label">Accent · <span class="accent-name" style="letter-spacing:0.08em">${accName}</span></span><div class="swatches">${acc}<label class="swatch custom" aria-pressed="${SETTINGS.accent === 'custom'}" title="Custom colour"><i></i><input type="color" value="${SETTINGS.custom}" aria-label="Custom accent colour" data-custom></label></div>
        <p class="t-caption accent-note" aria-live="polite">${ACCENT_FIT ? esc(ACCENT_FIT.note) + ` (${ACCENT_FIT.fill})` : 'The accent appears at most once per screen. It never feeds the marker, stars or plates.'}</p></div>
      ${SEGS.slice(1).map(segRow).join('')}
      <div class="dline" style="grid-template-columns:1fr auto;align-items:center"><span class="t-label">Texture · grain &amp; light</span><button class="switch" role="switch" data-texture aria-checked="${SETTINGS.texture === 'on'}" aria-label="Texture"><span>ON</span><span>OFF</span></button></div>
    </div>
    <div class="dsec" id="reset-row"><button class="btn-quiet" data-reset>Reset to ${E.name} defaults</button></div>`;
}
const segRow = ([k, label, opts]) => `<div class="dline"><span class="t-label">${label}</span><div class="seg" role="group" aria-label="${label}">${opts.map(([v, l]) => `<button data-set="${k}" data-val="${v}" aria-pressed="${SETTINGS[k] === v}">${l}</button>`).join('')}</div></div>`;
function bindDrawer() {
  const dr = $('#drawer'), scrim = $('#drawer-scrim'); let last = null;
  const open = () => { last = document.activeElement; renderDrawer(); dr.classList.add('on'); scrim.classList.add('on'); dr.setAttribute('aria-hidden', 'false'); setTimeout(() => $('#drawer-close').focus(), 50); };
  const close = () => { dr.classList.remove('on'); scrim.classList.remove('on'); dr.setAttribute('aria-hidden', 'true'); if (last) last.focus({ preventScroll: true }); };
  $('#drawer-close').innerHTML = ic('close');
  $$('[data-open-drawer]').forEach((b) => b.addEventListener('click', open));
  $('#drawer-close').addEventListener('click', close); scrim.addEventListener('click', close);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && dr.classList.contains('on')) close();
    if (e.key === 'Tab' && dr.classList.contains('on')) { const f = $$('button, input, [tabindex="0"]', dr).filter((x) => x.offsetParent !== null); if (!f.length) return; const a = f[0], z = f[f.length - 1];
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); } } });
  dr.addEventListener('click', (e) => {
    const b = e.target.closest('[data-ed],[data-set],[data-acc],[data-texture],[data-reset],[data-reset-yes],[data-reset-no]'); if (!b) return;
    const keep = b.dataset.set ? `[data-set="${b.dataset.set}"][data-val="${b.dataset.val}"]` : b.dataset.ed ? `[data-ed="${b.dataset.ed}"]` : b.dataset.acc ? `[data-acc="${b.dataset.acc}"]` : b.matches('[data-texture]') ? '[data-texture]' : null;
    if (b.dataset.ed) applyEdition(b.dataset.ed);
    else if (b.dataset.set) setSetting(b.dataset.set, b.dataset.val);
    else if (b.dataset.acc) setSetting('accent', +b.dataset.acc);
    else if (b.matches('[data-texture]')) setSetting('texture', SETTINGS.texture === 'on' ? 'off' : 'on');
    else if (b.matches('[data-reset]')) { $('#reset-row').innerHTML = `<div class="dialog" role="alertdialog" aria-labelledby="rst-h"><h4 class="t-sheet-head" id="rst-h">Reset every refinement?</h4><p class="t-body ink2">Mode, accent, type, corners, density, display and rating return to the ${EDITIONS[SETTINGS.theme].name} defaults.</p><div class="row" style="display:flex;gap:10px;justify-content:flex-end"><button class="btn btn-secondary" data-reset-no>Keep</button><button class="btn btn-primary" data-reset-yes>Reset</button></div></div>`; $('[data-reset-no]').focus(); return; }
    else if (b.matches('[data-reset-yes]')) { applyEdition(SETTINGS.theme); }
    else if (b.matches('[data-reset-no]')) { renderDrawer(); $('[data-reset]').focus(); return; }
    renderDrawer(); const nb = keep && $(keep, dr); if (nb) nb.focus({ preventScroll: true });
  });
  dr.addEventListener('input', (e) => { if (e.target.matches('[data-custom]')) { SETTINGS.custom = e.target.value; SETTINGS.accent = 'custom'; applySettings(); refreshLight(); const n = $('.accent-note', dr); if (n && ACCENT_FIT) n.textContent = `${ACCENT_FIT.note} (${ACCENT_FIT.fill})`; $$('.swatch', dr).forEach((s) => s.setAttribute('aria-pressed', s.classList.contains('custom'))); $('.accent-name', dr).textContent = 'Custom'; } });
  dr.addEventListener('change', (e) => { if (e.target.matches('[data-custom]')) refresh('accent'); });
  const fab = $('#fab'); const io = new IntersectionObserver(([en]) => fab.classList.toggle('on', !en.isIntersecting && en.boundingClientRect.top < 0), { threshold: 0 });
  io.observe($('#hero-cta'));
}

/* ---------- Refresh orchestration --------------------------------------- */
function refreshLight() { renderOpening(); renderProto(); }
function refresh(what) {
  renderOpening(); renderProto(); renderRoles(); renderPairings(); renderLibrary(); renderSpecimen(); renderBoards(); renderTokens();
  if (what === 'edition' || what === 'theme') renderPlate2();
}
function init() {
  applySettings();
  renderOpening(); renderPlate2(); renderRoles(); renderPairings(); renderPosters(); renderStage(); bindStage(); renderLibrary(); renderSpecimen(); renderProto(); renderBoards(); renderMatrix(); renderTokens();
  $('#tw-code').innerHTML = TW;
  $('#credits').innerHTML = ['Newsreader · Production Type', 'Jost · Owen Earl', 'Bodoni Moda · Owen Earl', 'Shippori Mincho B1 · FONTDASU', 'Zen Kaku Gothic New · Yoshimichi Ohira'].map((c) => `<span>${c}</span>`).join('<svg viewBox="0 0 20 20" width="9" height="9" aria-hidden="true"><path d="M10 1.5L12.2 10 10 18.5 7.8 10Z M1.5 10L10 7.8 18.5 10 10 12.2Z" fill="currentColor"/></svg>') + '<span style="flex-basis:100%">All typefaces SIL Open Font License. Plates drawn in-house. Posters arrive from TMDB at runtime.</span>';
  $$('[data-la]').forEach((s) => { s.outerHTML = la(+s.dataset.la); });
  bindDrawer();
  $('#audit').addEventListener('toggle', (e) => { if (e.target.open) renderAudit(); });
  $('#proto-display').addEventListener('click', (e) => { const b = e.target.closest('[data-pd]'); if (b) setSetting('display', b.dataset.pd); });
  STORE.listeners.add(() => { OPEN_APPS.forEach((a) => a.renderBody()); });
  DARKQ.addEventListener('change', () => { if (SETTINGS.mode === 'system') { applySettings(); refresh('mode'); } });
  let rz; window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(renderLibrary, 150); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { updateRoleSpecs(); renderLibrary(); });
  window.addEventListener('load', () => setTimeout(loadExtraFonts, 300));
}
init();
