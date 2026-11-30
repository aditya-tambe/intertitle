/* =========================================================================
   INTERTITLE · the phone app (renderers + interactive prototype)
   ========================================================================= */
const showOriginal = (f, cfg) => !!f.o && cfg.originals !== 'hide';
function originalLine(f, cfg, accent = false) {
  if (!showOriginal(f, cfg)) return '';
  const script = /[^\u0000-ɏ‘-‟]/.test(f.o);
  const latin = f.t.toUpperCase();
  const inner = script ? `${accent ? esc(latin) + ' / ' : ''}<span lang="${f.lang}">${esc(f.o)}</span>` : `<span>${esc(f.o)}</span>`;
  return `<div class="t-original${accent ? ' is-accent' : ''}">${inner}</div>`;
}
const filmCaption = (f) => `Dir. ${esc(f.d.split(' ').slice(-1)[0])} · ${f.y}`;
const thumb = (f, cfg, w, o = {}) => `<div class="thumb" style="width:${w}px">${coverHTML(f, cfg.theme, null, o)}</div>`;
const statusBar = () => `<div class="statusbar" aria-hidden="true"><span>9:41</span><span class="sb-r"><span class="sig"><i style="height:4px"></i><i style="height:6px"></i><i style="height:8px"></i><i style="height:11px"></i></span><span class="bat"><i></i></span></span></div>`;

/* ---------- Screens ------------------------------------------------------ */
function todayHTML(cfg, o = {}) {
  const t = FILM[STORE.tonight];
  const dfa = FILM.sdg, dfb = FILM.hal;
  const recent = STORE.entries.slice(0, 8).map((e) => e.id);
  const hero = `<div class="hero">
      <div class="t-wordmark">Intertitle</div>
      <div class="t-numeral" data-roll="${STORE.archive}">${STORE.archive}</div>
      <div class="t-label">Films in the archive</div>
      <div class="t-caption">Sunday · 29 November</div>
      <button class="cta" data-act="log">Log a film ${la(56)}</button>
    </div>`;
  const tight = o.mini ? `<div class="tight" style="padding:28px 0 0">${diaryRowHTML(STORE.entries[0], cfg, { today: true })}${diaryRowHTML(STORE.entries[1], cfg)}</div>` : `<div class="tight">
      <div class="tsec"><div class="tsec-h"><span class="t-label">Tonight</span><span class="t-caption">from your watchlist</span></div>
        <div class="lrow" style="grid-template-columns:48px 1fr auto">
          <div data-open="${t.id}" role="button" tabindex="0" aria-label="Open ${esc(t.t)}">${coverHTML(t, cfg.theme)}</div>
          <div class="tx"><div class="t-title">${esc(t.t)}</div>${originalLine(t, cfg)}<div class="t-caption">On your watchlist for 214 days</div></div>
          <button class="cta sm" data-log="${t.id}">Log it ${la(40)}</button>
        </div></div>
      <div class="tsec"><div class="tsec-h"><span class="t-label">Double feature</span><span class="t-caption">pairs tonight</span></div>
        <div class="dfeat"><div data-open="${dfa.id}" role="button" tabindex="0" aria-label="Open ${esc(dfa.t)}">${coverHTML(dfa, cfg.theme)}</div><span class="amp" aria-hidden="true">&amp;</span><div data-open="${dfb.id}" role="button" tabindex="0" aria-label="Open ${esc(dfb.t)}">${coverHTML(dfb, cfg.theme)}</div></div>
        <p class="t-caption dfeat-r">Same cinematographer · Asakazu Nakai</p></div>
      <div class="tsec"><div class="tsec-h"><span class="t-label">Recently accessioned</span><span class="t-caption">No. ${pad4(STORE.archive)}</span></div>
        <div class="shelf-scroll" style="padding-top:16px">${shelfRowsHTML(recent, cfg, 9999, { single: true })}</div></div>
    </div>`;
  return `<div class="screen today">
    <div class="statusline"><i class="sync-dot"></i><span class="t-label">On this phone · synced 14:02</span></div>
    <div class="masthead"><div class="arch" style="${o.mini ? 'min-height:0' : ''}"><div class="arch-clip" style="height:400px;bottom:auto"><div class="atmos-beam"></div><div class="atmos-shadow"></div></div>${hero}${tight}</div></div>
  </div>`;
}

function shelfRowsHTML(ids, cfg, maxW, o = {}) {
  const films = ids.map((id) => FILM[id]); const specs = rowSpecs(films, cfg.theme);
  const h = o.h || null; const coverW = Math.round((h || cfg.coverH || 132) * 2 / 3);
  const rows = []; let cur = [], w = 0, sinceSpine = 0, count = 0;
  const r = rng(hash(ids.join('') + cfg.theme));
  const push = (html, iw) => { cur.push(html); w += iw + 5; count++; };
  films.forEach((f, i) => {
    const s = specs[i]; const watched = !!STORE.last(f.id);
    const wantSpine = sinceSpine >= 1 + Math.floor(r() * 2) && r() < 0.8;
    const titledW = ({ dvd: 34, vhs: 40, bluray: 44 })[s.spineKind];
    let html, iw;
    if (wantSpine) { const titled = r() < 0.7; iw = titled ? titledW : s.sliver; html = spineHTML(f, cfg.theme, s, { titled, button: titled && cfg.interactive }); sinceSpine = 0; }
    else { iw = coverW; const lean = count % 12 === 7 && !o.single; html = `<div class="sc${lean ? ' lean' : ''}" data-open="${f.id}" role="button" tabindex="0" aria-label="${esc(f.t)}, ${f.y}${watched ? ', watched' : ''}">${coverHTML(f, cfg.theme, s, { watched })}</div>`; sinceSpine++; }
    if (!o.single && w + iw > maxW && cur.length) {
      if (maxW - w >= 19) { cur.push(spineHTML(f, cfg.theme, s, { titled: false })); }
      rows.push(cur); cur = []; w = 0;
    }
    push(html, iw);
    if (!o.single && count % 9 === 0 && w + 30 < maxW) { cur.push('<div class="gap"></div>'); w += 35; }
  });
  if (cur.length) rows.push(cur);
  return rows.slice(0, o.maxRows || 99).map((row) => `<div class="shelf-row"${h ? ` style="--shelf-cover-h:${h}px"` : ''}>${row.join('')}</div>`).join('');
}

function shelfHTML(cfg, st) {
  const disp = st.display;
  const seg = `<div class="seg" role="group" aria-label="Display">${['grid', 'shelf', 'list'].map((d) => `<button aria-pressed="${disp === d}" data-display="${d}">${d}</button>`).join('')}</div>`;
  let body = '';
  if (disp === 'shelf') {
    if (cfg.theme === 'screening') body = `<div style="padding:8px 0 0">${archiveHTML(cfg, st)}</div>`;
    else body = `<div class="shelf-frame">${shelfRowsHTML(SHELF_IDS.slice(0, 18), cfg, 318)}</div>`;
  } else if (disp === 'grid') {
    const ids = SHELF_IDS.slice(0, 15); const specs = rowSpecs(ids.map((i) => FILM[i]), cfg.theme);
    body = `<div style="padding:4px var(--gut) 0"><div class="cgrid">${ids.map((id, i) => { const f = FILM[id]; const e = STORE.last(id); const wl = STORE.watchlist.includes(id);
      return `<div class="ccard"><div data-open="${id}" role="button" tabindex="0" aria-label="${esc(f.t)}, ${f.y}">${coverHTML(f, cfg.theme, specs[i], { watched: !!e })}</div><div class="meta"><span class="t-caption">${f.y}</span>${wl ? ic('watchlist', 16, 'On watchlist') : ''}${e ? ratingDisplay(e, cfg.rating, 12) : ''}</div></div>`; }).join('')}</div></div>`;
  } else {
    body = `<div class="clist" style="padding:0 var(--gut)">${SHELF_IDS.slice(0, 12).map((id) => { const f = FILM[id]; const e = STORE.last(id);
      return `<div class="lrow"><div data-open="${id}" role="button" tabindex="0" aria-label="${esc(f.t)}">${coverHTML(f, cfg.theme, null, { watched: !!e })}</div><div class="tx"><div class="t-title">${esc(f.t)}</div>${originalLine(f, cfg)}<div class="t-caption">${filmCaption(f)}${e ? '' : ' · Not yet watched'}</div></div><div style="display:grid;justify-items:end;gap:4px">${ratingDisplay(e, cfg.rating)}<button class="icon-btn" data-log="${id}" aria-label="More for ${esc(f.t)}">${ic('more', 20)}</button></div></div>`; }).join('')}</div>`;
  }
  return `<div class="screen shelfscreen"><div class="shelf-head" style="padding:6px var(--gut) 18px"><span class="t-caption">${disp === 'shelf' && cfg.theme === 'screening' ? 'Archive · by decade' : 'Recently added'}</span>${seg}</div>${body}</div>`;
}

function archiveHTML(cfg, st) {
  const decs = [['all', 'All'], [1940, '40s'], [1950, '50s'], [1960, '60s'], [1970, '70s'], [1980, '80s'], [1990, '90s']];
  const pool = KUROSAWA.map((id) => FILM[id]);
  const inDec = (f, d) => d === 'all' || (f.y >= d && f.y < d + 10);
  const films = pool.filter((f) => inDec(f, st.decade));
  let focus = films.find((f) => f.id === st.focus) || films[Math.min(4, films.length - 1)] || films[0];
  const specs = rowSpecs(films, 'screening');
  const strip = `<div class="decades" role="group" aria-label="Decade">${decs.map(([d, l]) => `<button aria-pressed="${st.decade === d}" data-decade="${d}"><span class="t-label">${l}</span><span class="t-caption">${pool.filter((f) => inDec(f, d)).length}</span></button>`).join('')}</div>`;
  const tapes = films.map((f, i) => f === focus ? `<div class="focus" style="--cl:var(--color-cloth-${specs[i].cloth})"><div class="case"></div>${coverHTML(f, cfg.theme, Object.assign({}, specs[i], { arch: cfg.theme === 'screening' ? 'label' : specs[i].arch }), { watched: !!STORE.last(f.id) })}</div>`
    : spineHTML(f, 'screening', specs[i], { titled: true, button: true })).join('');
  const e = STORE.last(focus.id);
  return `<div class="archive"><div class="beam" aria-hidden="true"></div>${strip}<div class="tapes" data-tapes>${tapes}</div>
    <div class="archive-nav"><button data-arch="-1" aria-label="Previous film">${la(28, true)}</button><button data-arch="1" aria-label="Next film">${la(28)}</button></div>
    <div class="archive-cap"><div class="t-headline">${esc(focus.t)}</div>${originalLine(focus, cfg, true)}<div class="t-caption">${focus.y}${e ? ` · No. ${pad4(e.no)}` : ` · ${focus.rt} min`}</div></div></div>`;
}

function diaryRowHTML(e, cfg, o = {}) {
  const f = FILM[e.id]; const d = e.date;
  const same = o.prev && o.prev.date.getTime() === d.getTime();
  const isToday = d.getTime() === TODAY.getTime();
  const showO = showOriginal(f, cfg);
  const glyphs = `${e.re ? ic('rewatch', 16, 'Rewatch') : ''}${e.rev ? ic('review', 16, 'Has review') : ''}`;
  return `<div class="drow">
    <div class="dd${same ? ' rep' : ''}">${isToday && !same ? '<i class="now-dot" aria-label="Today"></i>' : ''}<span class="t-day">${d.getDate()}</span><span class="t-label">${WD[d.getDay()]}</span></div>
    <div class="thumb" data-open="${f.id}" role="button" tabindex="0" aria-label="${esc(f.t)}">${coverHTML(f, cfg.theme)}</div>
    <div class="tx"><div class="t-title">${esc(f.t)}</div>${showO ? originalLine(f, cfg) : ''}<div class="t-caption">${filmCaption(f)}${e.pend ? '<i class="pend" aria-label="Waiting to sync"></i>' : ''}</div></div>
    <div class="rc">${ratingDisplay(e, cfg.rating)}<span class="gl">${glyphs}</span><span class="t-caption">No. ${pad4(e.no)}</span></div>
  </div>`;
}
function diaryHTML(cfg) {
  const groups = {}; STORE.entries.forEach((e) => { const k = e.date.getMonth(); (groups[k] = groups[k] || []).push(e); });
  return `<div class="screen diary" style="padding:0 var(--gut) 32px">${Object.keys(groups).sort((a, b) => b - a).map((m) => {
    const list = groups[m];
    return `<div class="month-head"><div class="r" style="text-align:left"><span class="t-label">Diary / 2026</span></div><span class="t-caption">${list.length} films</span></div><h3 class="t-display month-name" aria-label="${MONTHS[m]} 2026"><span aria-hidden="true">${MONTHS[m]}</span></h3>
      ${list.map((e, i) => diaryRowHTML(e, cfg, { prev: list[i - 1] })).join('')}`; }).join('')}</div>`;
}

const HIST = [0, 1, 2, 3, 6, 9, 14, 21, 18, 12];
const DIRS = [['Akira Kurosawa', 14], ['Yasujirō Ozu', 9], ['Wong Kar-wai', 6], ['Andrei Tarkovsky', 5], ['Agnès Varda', 4], ['Wim Wenders', 4], ['Ingmar Bergman', 3], ['Kenji Mizoguchi', 3], ['Edward Yang', 2], ['Lee Chang-dong', 2]];
function calendarHTML() {
  const start = new Date(2026, 0, 1); const off = start.getDay(); const r = rng(2026);
  const dates = new Map(STORE.entries.map((e) => [e.date.toDateString(), e]));
  let cells = ''; for (let i = 0; i < 53 * 7; i++) {
    const d = new Date(2026, 0, 1 + i - off); let cls = '';
    if (i >= off && d <= TODAY && d.getFullYear() === 2026) { const e = dates.get(d.toDateString()); const x = r();
      if (e) cls = e.r === 10 ? 'f' : e.re ? 'r' : 'w'; else if (x < 0.035) cls = 'f'; else if (x < 0.06) cls = 'r'; else if (x < 0.25) cls = 'w'; }
    else if (d.getFullYear() !== 2026) cls = 'x';
    cells += cls === 'x' ? '<i style="visibility:hidden"></i>' : `<i class="${cls}"></i>`;
  }
  return `<div class="cal" tabindex="0" aria-label="Year calendar: one dot per day, filled when you watched a film"><div class="cal-grid">${cells}</div><div class="cal-months t-caption">${MONTHS.map((m) => `<span>${m[0]}</span>`).join('')}</div></div>`;
}
function histHTML() {
  const max = Math.max(...HIST);
  return `<div class="hist" role="img" aria-label="Ratings histogram">${HIST.map((v) => `<div class="b"><span class="t-caption">${v || ''}</span><div class="bar" style="height:${Math.max(2, (v / max) * 92)}px"><i></i></div></div>`).join('')}</div>
    <div class="hist-x t-caption">${HIST.map((_, i) => `<span>${ratingText(i + 1)}</span>`).join('')}</div>`;
}
function creditsHTML(n = 10) { return `<div class="credits">${DIRS.slice(0, n).map(([d, c]) => `<div><span>${esc(d)}</span><i class="lead"></i><span class="tnum">${c}</span></div>`).join('')}</div>`; }
function dialHTML(hours = 212, frac = 0.71) {
  const ticks = Array.from({ length: 60 }, (_, i) => { const a = i * 6 * Math.PI / 180; const r1 = 79, r2 = i % 5 ? 75 : 71; return `<path d="M${(80 + r1 * Math.sin(a)).toFixed(1)} ${(80 - r1 * Math.cos(a)).toFixed(1)}L${(80 + r2 * Math.sin(a)).toFixed(1)} ${(80 - r2 * Math.cos(a)).toFixed(1)}"/>`; }).join('');
  const A = frac * 2 * Math.PI, R0 = 64; const x = 80 + R0 * Math.sin(A), y = 80 - R0 * Math.cos(A);
  return `<div class="dial" role="img" aria-label="${hours} hours watched, ${Math.round(frac * 100)} percent of last year"><svg viewBox="0 0 160 160"><circle cx="80" cy="80" r="79" fill="none" stroke="var(--color-rule-strong)" stroke-width="1"/><g stroke="var(--color-ink-2)" stroke-width="1">${ticks}</g><path d="M80 16A64 64 0 ${frac > 0.5 ? 1 : 0} 1 ${x.toFixed(1)} ${y.toFixed(1)}" fill="none" stroke="var(--color-ink)" stroke-width="1.5"/></svg>
    <div class="c"><span class="t-numeral" style="font-size:56px;line-height:1">${hours}</span><span class="t-label" style="margin-top:4px">Hours</span></div></div>`;
}
function statsHTML(cfg) {
  return `<div class="screen stats" style="padding:0 var(--gut) 32px">
    <div class="stats-hero"><div class="atm"><div class="atmos-beam"></div><div class="atmos-shadow"></div></div>
      <div style="position:relative"><div class="t-numeral" data-roll="${STORE.year}">${STORE.year}</div><div class="t-label" style="margin-top:14px">Films in 2026</div><div class="t-caption" style="margin-top:4px">${STORE.archive} in the archive since 2019</div></div></div>
    <div class="statrow"><div class="stat"><span class="t-label">Hours</span><span class="v">212<span class="t-unit">h</span></span></div><div class="stat"><span class="t-label">Directors</span><span class="v">61</span></div><div class="stat"><span class="t-label">Rewatches</span><span class="v">12</span></div></div>
    <div class="tsec"><div class="tsec-h"><span class="t-label">The year, punched</span><span class="t-caption">5★ days in marker</span></div><div style="padding-top:14px">${calendarHTML()}</div></div>
    <div class="tsec"><div class="tsec-h"><span class="t-label">Ratings</span><span class="t-caption">avg ${ratingText(8)}</span></div><div style="padding-top:16px">${histHTML()}</div></div>
    <div class="tsec"><div class="tsec-h"><span class="t-label">Directors</span><span class="t-caption">as end credits</span></div><div style="padding-top:16px">${creditsHTML(8)}</div></div>
    <div class="tsec"><div class="tsec-h"><span class="t-label">Runtime</span><span class="t-caption">of last year's 298 h</span></div><div style="padding-top:18px">${dialHTML()}</div></div>
    <div class="tsec"><div class="tsec-h"><span class="t-label">Goal</span><span class="t-caption">120 films</span></div><div class="gauge" style="padding-top:14px"><div class="track"><i style="width:${(STORE.year / 120 * 100).toFixed(1)}%"></i></div><span class="t-caption">${STORE.year} / 120</span></div></div>
    <div class="arch yearcard" data-push="year" role="button" tabindex="0" aria-label="Open your year in film">${plateSVG(7, { w: 150 })}<div class="t-numeral-xl" style="font-size:96px">2026</div><span class="t-label">Your year in film</span><span class="cta sm">Open ${la(40)}</span></div>
  </div>`;
}
function yearHTML(cfg) {
  return `<div class="screen year" style="padding:24px var(--gut) 40px">
    <div class="arch" style="padding:70px 18px 24px;display:grid;justify-items:center;text-align:center;gap:10px">
      ${plateSVG(7, { w: 160 })}${plateCaption(7)}
      <div class="t-numeral-xl" style="margin-top:12px">2026</div>
      <p class="t-quote" style="text-indent:0;margin-top:6px"><span class="marker">${STORE.year} films</span>, one year.</p>
      <div class="sprocket" style="width:100%;margin:18px 0 10px"></div>
      ${calendarHTML()}
      <div style="width:100%;margin-top:20px">${creditsHTML(5)}</div>
    </div></div>`;
}
function detailHTML(cfg, id) {
  const f = FILM[id]; const e = STORE.last(id);
  const spec = Object.assign(coverSpec(f, cfg.theme), { arch: 'still' });
  const short = f.t.length <= 12;
  const action = e ? `<div style="display:flex;align-items:center;gap:20px;flex-wrap:wrap;margin-top:22px"><span class="${cfg.stamp === 'seal' ? 'stamp seal' : 'stamp'}" style="transform:rotate(-4deg)">${cfg.stamp === 'seal' ? `<span class="seal-mark">${mono()}</span><span>Accessioned · No. ${pad4(e.no)}<br>${fmtStampDate(e.date)} 2026</span>` : `<span>Accessioned · No. ${pad4(e.no)}</span><span>${fmtStampDate(e.date)} 2026</span>`}</span>${ratingDisplay(e, cfg.rating, 20)}</div><div style="margin-top:14px"><button class="cta" data-log="${id}">Log again ${la(56)}</button></div>`
    : `<div style="margin-top:22px"><button class="cta" data-log="${id}">Log it ${la(56)}</button></div>`;
  return `<div class="screen detail">
    <div class="backdrop">${coverHTML(f, cfg.theme, spec)}</div>
    <div class="detail-body">
      <h3 class="${short ? 't-display' : 't-headline'}">${esc(f.t)}</h3>
      <div style="margin-top:8px">${originalLine(f, Object.assign({}, cfg, { originals: 'show' }), true)}</div>
      <div class="t-caption" style="margin-top:4px">${f.y} · ${f.rt} min · ${esc(f.d)}</div>
      <hr class="chapter-mark">
      ${action}
      <div style="margin-top:16px"><button class="btn btn-secondary" aria-pressed="${STORE.watchlist.includes(id)}">${ic('watchlist', 16)}${STORE.watchlist.includes(id) ? 'On watchlist' : 'Watchlist'}</button></div>
      <div class="ledger" style="margin-top:28px">${[['Director', f.d], ['Year', f.y], ['Runtime', f.rt + ' min'], ['Country', f.c], ['Language', f.l], ['Original title', f.o ? `<span lang="${f.lang}">${esc(f.o)}</span>` : '—'], ['Accession', e ? 'No. ' + pad4(e.no) : 'Not yet']].map(([k, v]) => `<div><span class="t-label">${k}</span><span>${typeof v === 'string' && !v.startsWith('<') ? esc(v) : v}</span></div>`).join('')}</div>
      <p class="t-body-serif" style="margin-top:24px;color:var(--color-ink-2)">A story set down plainly, shot with patience. The synopsis comes from TMDB at runtime; this page only sets the type.</p>
      ${e ? `<div class="tsec"><div class="tsec-h"><span class="t-label">Your history</span><span class="t-caption">1 entry</span></div>${diaryRowHTML(e, cfg)}</div>` : ''}
    </div></div>`;
}

/* ---------- Sheet --------------------------------------------------------- */
function raterHTML(cfg, st) {
  const v = st.value; const editing = st.editing ? ' editing' : '';
  if (cfg.rating === 'like') return `<div class="rater"><button class="heart-toggle" data-like aria-pressed="${!!st.like}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${HEART_D}"/></svg><span class="t-label">${st.like ? 'Liked' : 'Like'}</span></button><span class="t-caption">${st.saved ? 'Saved' : 'One tap saves'}</span></div>`;
  if (cfg.rating === 'ten') {
    const ticks = Array.from({ length: 11 }, (_, i) => `<i class="tk${i % 5 ? '' : ' maj'}" style="left:${i * 10}%"></i>${i % 5 ? '' : `<span class="tn" style="left:${i * 10}%">${i}</span>`}`).join('');
    return `<div class="rater${editing}"><div class="ten" data-ten role="slider" tabindex="0" aria-label="Rating out of 10" aria-valuemin="1" aria-valuemax="10" aria-valuenow="${v || 0}" aria-valuetext="${v ? v + ' out of 10' : 'Unrated'}"><i class="base"></i>${ticks}${v ? `<i class="ten-needle" style="left:${v * 10}%"></i>` : ''}</div><span class="readout" aria-hidden="true">${v || '–'}</span></div>`;
  }
  let cells = ''; for (let i = 1; i <= 5; i++) { const x = (v || 0) - (i - 1) * 2; cells += `<span class="cellh">${starSVG(x >= 2 ? 'f' : x === 1 ? 'h' : 'e', 40)}</span>`; }
  return `<div class="rater${editing}"><div class="cells" data-stars role="slider" tabindex="0" aria-label="Rating" aria-valuemin="1" aria-valuemax="10" aria-valuenow="${v || 0}" aria-valuetext="${v ? ratingText(v) + ' out of 5 stars' : 'Unrated'}">${cells}</div><span class="readout" aria-hidden="true">${v ? ratingText(v) : '–'}</span></div>`;
}
function stampHTML(cfg, no, date, undo = true) {
  const d = fmtStampDate(date);
  const u = undo ? `<button class="undo t-label" data-undo>Undo</button>` : '';
  if (cfg.stamp === 'seal') return `<div class="stamp seal stamp-in"><span class="seal-mark">${mono()}</span><span style="display:grid;gap:2px"><span>Accessioned</span><span>No. ${pad4(no)} · ${d}</span>${u}</span></div>`;
  return `<div class="stamp stamp-in"><span>Accessioned</span><span>No. ${pad4(no)} · ${d}</span>${u}</div>`;
}
function sheetHTML(cfg, st) {
  if (st.mode === 'search') {
    const rows = [STORE.tonight, ...STORE.watchlist.filter((x) => x !== STORE.tonight).slice(0, 6)];
    return `<div class="sheet" role="dialog" aria-modal="true" aria-label="Log a film" tabindex="-1"><div class="grab" aria-hidden="true"></div>
      <div class="sh-body"><div style="display:flex;justify-content:space-between;align-items:center"><h3 class="t-sheet-head">Log a film</h3><button class="icon-btn" data-close aria-label="Close">${ic('close', 20)}</button></div>
        <label class="search-field" style="margin-top:6px">${ic('search', 20)}<input type="search" placeholder="Search films" aria-label="Search films" data-q value="${esc(st.q || '')}"></label>
        <div class="pick-list">${rows.filter((id) => !st.q || FILM[id].t.toLowerCase().includes(st.q.toLowerCase())).map((id, i) => { const f = FILM[id];
          return `${i === 0 && !st.q ? '<div class="t-label" style="margin-top:18px">Tonight’s pick</div>' : ''}${i === 1 && !st.q ? '<div class="t-label" style="margin-top:18px">From your watchlist</div>' : ''}<div class="lrow" role="button" tabindex="0" data-pick="${id}"><div>${coverHTML(f, cfg.theme)}</div><div class="tx"><div class="t-title" style="font-size:17px;line-height:22px">${esc(f.t)}</div><div class="t-caption">${filmCaption(f)}</div></div>${ic('chevron', 16)}</div>`; }).join('')}</div>
      </div></div>`;
  }
  const f = FILM[st.film];
  const date = new Date(TODAY.getTime() - (st.dateIdx || 0) * 864e5);
  const dateStr = `${st.dateIdx ? 'Watched' : 'Watched today'} · ${WD[date.getDay()][0] + WD[date.getDay()].slice(1).toLowerCase()} ${date.getDate()} ${MONTHS[date.getMonth()].slice(0, 3)}`;
  const strip = st.dateOpen ? `<div class="datestrip" role="group" aria-label="Date watched">${Array.from({ length: 7 }, (_, i) => { const d = new Date(TODAY.getTime() - (6 - i) * 864e5); const idx = 6 - i;
      return `<button aria-pressed="${(st.dateIdx || 0) === idx}" data-date="${idx}"><span class="t-label">${WD[d.getDay()]}</span><span class="t-day">${d.getDate()}</span></button>`; }).join('')}</div>` : '';
  return `<div class="sheet" role="dialog" aria-modal="true" aria-label="Log ${esc(f.t)}" tabindex="-1"><div class="grab" aria-hidden="true"></div>
    <div class="sh-body">
      <div class="sh-head"><div style="position:relative">${coverHTML(f, cfg.theme, null, { watched: st.saved, anim: st.justSaved })}</div>
        <div class="tx"><h3 class="t-sheet-head">${esc(f.t)}</h3>${originalLine(f, cfg)}<div class="t-caption">${f.y} · ${esc(f.d)}</div></div>
        <div class="stamp-host" data-stamp-host>${st.saved ? stampHTML(cfg, st.no, date, !!st.undoable) : ''}</div></div>
      <div class="sh-div" aria-hidden="true"></div>
      ${raterHTML(cfg, st)}
      <div class="sh-extras">
        <button class="dateline t-caption" data-dateline aria-expanded="${!!st.dateOpen}">${dateStr} ${ic('chevdown', 16)}</button>${strip}
        <div class="toggles2"><button class="btoggle" data-tog="like" aria-pressed="${!!st.like}">${ic('like', 20)}${st.like ? 'Liked' : 'Like'}</button><button class="btoggle" data-tog="re" aria-pressed="${!!st.re}">${ic('rewatch', 20)}${st.re ? 'Rewatch ✓' : 'Rewatch'}</button></div>
        ${st.writeOpen ? `<textarea class="ruled" rows="4" placeholder="Write a few words…" aria-label="Review" data-review>${esc(st.review || '')}</textarea>` : `<button class="writerow" data-write>${ic('review', 20)}<span>Write a few words…</span></button>`}
      </div>
    </div>
    <div class="sh-foot">${st.saved ? '<button class="btn btn-primary btn-block" data-close>Saved · Close</button>' : `<span class="t-caption">${cfg.rating === 'like' ? 'Tap the heart to log' : cfg.rating === 'ten' ? 'Tap the scale to log' : 'Tap a star to log'}</span>`}</div>
  </div>`;
}

/* ---------- Tab bar + header -------------------------------------------- */
function tabbarHTML(cur) {
  const T = [['today', 'Today', 'sun'], ['shelf', 'Shelf', 'shelf'], ['log', 'Log', 'plus'], ['diary', 'Diary', 'diary'], ['stats', 'Stats', 'stats']];
  return `<nav class="tabbar" aria-label="Main">${T.map(([k, l, i]) => k === 'log'
    ? `<button class="tab tab-log" data-tab="log" aria-label="Log a film"><span class="cell">${ic('plus', 20)}</span><span class="t-label">${l}</span></button>`
    : `<button class="tab" data-tab="${k}"${cur === k ? ' aria-current="page"' : ''}>${ic(i, 20)}<span class="t-label">${l}</span></button>`).join('')}</nav>`;
}
function headerHTML(scr) {
  const left = { today: 'Sun 29 Nov', shelf: 'Shelf / 312', diary: 'Diary / 2026', stats: 'Stats / 2026' }[scr];
  if (scr === 'detail' || scr === 'year') return `<header class="app-header" style="padding-left:4px"><span style="display:flex;align-items:center"><button class="icon-btn" data-back aria-label="Back">${ic('back')}</button><span class="t-label">${scr === 'year' ? 'Year / 2026' : 'Film'}</span></span><span></span><span class="hr"><button class="icon-btn" aria-label="Share">${ic('share', 20)}</button></span></header>`;
  return `<header class="app-header"><span class="t-label">${left}</span><span></span><span class="hr"><button class="icon-btn" aria-label="Search">${ic('search', 20)}</button><button class="icon-btn" aria-label="Settings">${ic('settings', 20)}</button><i class="sync-dot" role="img" aria-label="Synced"></i></span></header>`;
}

/* ---------- The phone app ------------------------------------------------ */
class PhoneApp {
  constructor(el, o = {}) {
    this.el = el; this.o = o; this.tab = o.tab || 'today'; this.push = o.push || null; this.sheet = o.sheet || null;
    this.st = { display: o.display || null, decade: 'all', focus: 'tob' };
    this.rolled = !o.interactive; this.timer = null;
    if (o.interactive) this.bind();
    this.render();
  }
  get cfg() {
    const S = window.SETTINGS || {};
    const theme = this.o.theme || S.theme || 'cyanotype';
    return { theme, rating: this.o.rating || S.rating || 'stars', originals: this.o.originals || S.originals || 'different',
      stamp: (theme === 'matinee' || theme === 'screening') ? 'seal' : 'hairline', interactive: !!this.o.interactive,
      coverH: (this.o.density || S.density) === 'compact' ? 112 : 132 };
  }
  get display() { return this.st.display || (window.SETTINGS && SETTINGS.display) || 'shelf'; }
  render() {
    const scr = this.push ? this.push.screen : this.tab;
    this.el.innerHTML = `<div class="app" data-screen="${scr}">${statusBar()}<div data-slot="header">${headerHTML(scr)}</div><div class="app-body" data-slot="body">${this.screenHTML(scr)}</div>${this.push ? '' : tabbarHTML(this.tab)}<div data-slot="sheet">${this.sheet ? `<div class="scrim" data-close></div>${sheetHTML(this.cfg, this.sheet)}` : ''}</div></div>`;
    this.after(scr);
  }
  screenHTML(scr) {
    const cfg = this.cfg; const st = Object.assign({}, this.st, { display: this.display });
    if (scr === 'today') return todayHTML(cfg, { mini: this.o.mini });
    if (scr === 'shelf') return shelfHTML(cfg, st);
    if (scr === 'diary') return diaryHTML(cfg);
    if (scr === 'stats') return statsHTML(cfg);
    if (scr === 'detail') return detailHTML(cfg, this.push.id);
    if (scr === 'year') return yearHTML(cfg);
    return '';
  }
  after(scr) {
    const tapes = this.el.querySelector('[data-tapes]');
    if (tapes) { const f = tapes.querySelector('.focus'); if (f) { tapes.style.position = 'relative'; tapes.scrollLeft = f.offsetLeft - (tapes.clientWidth - f.offsetWidth) / 2; } }
    if (this.o.interactive && !this.rolled && scr === 'today') { this.rolled = true; const n = this.el.querySelector('[data-roll]'); if (n) roll(n, 0, +n.dataset.roll); }
  }
  renderBody() { const scr = this.push ? this.push.screen : this.tab; const b = this.el.querySelector('[data-slot="body"]'); if (b) { b.innerHTML = this.screenHTML(scr); this.after(scr); } }
  renderSheet() {
    const slot = this.el.querySelector('[data-slot="sheet"]'); if (!slot) return;
    if (!this.sheet) { slot.innerHTML = ''; return; }
    const had = slot.querySelector('.sheet'); const scroll = had ? had.querySelector('.sh-body').scrollTop : 0;
    slot.innerHTML = `<div class="scrim" data-close style="${had ? 'animation:none' : ''}"></div>${sheetHTML(this.cfg, this.sheet)}`;
    const sh = slot.querySelector('.sheet'); if (had) { sh.style.animation = 'none'; sh.querySelector('.sh-body').scrollTop = scroll; }
    return sh;
  }
  openSheet(film) {
    clearTimeout(this.timer);
    this.sheet = film ? { mode: 'rate', film, value: null, dateIdx: 0 } : { mode: 'search' };
    const sh = this.renderSheet(); if (sh) sh.focus({ preventScroll: true });
  }
  closeSheet() {
    clearTimeout(this.timer); clearTimeout(this.undoT);
    const slot = this.el.querySelector('[data-slot="sheet"]'); const sh = slot && slot.querySelector('.sheet');
    const wasSaved = this.sheet && this.sheet.saved; this.sheet = null;
    if (!sh) return;
    sh.classList.add('out'); const scr = slot.querySelector('.scrim'); if (scr) scr.style.opacity = '0';
    setTimeout(() => { if (!this.sheet) slot.innerHTML = ''; if (wasSaved) { this.renderBody(); const n = this.el.querySelector('[data-roll]'); if (n && !REDUCED.matches) roll(n, +n.dataset.roll - 1, +n.dataset.roll); } }, REDUCED.matches ? 0 : 240);
  }
  commit(v, like) {
    const s = this.sheet; if (!s || s.mode !== 'rate') return;
    if (v != null) s.value = v; if (like != null) s.like = like;
    s.editing = false;
    if (!s.saved) {
      STORE.archive++; STORE.year++;
      const date = new Date(TODAY.getTime() - (s.dateIdx || 0) * 864e5);
      s.entry = { id: s.film, date, r: this.cfg.rating === 'like' ? null : s.value, like: !!s.like, re: !!s.re, rev: false, no: STORE.archive };
      STORE.entries.unshift(s.entry); s.no = STORE.archive; s.saved = true; s.justSaved = true; s.undoable = true;
      clearTimeout(this.undoT); this.undoT = setTimeout(() => { if (this.sheet === s) { s.undoable = false; const u = this.el.querySelector('[data-undo]'); if (u) u.remove(); } }, 5000);
      if (navigator.vibrate) try { navigator.vibrate(8); } catch (e) { /* no haptics */ }
      STORE.emit();
    } else if (s.entry) { s.entry.r = this.cfg.rating === 'like' ? null : s.value; s.entry.like = !!s.like; s.justSaved = false; }
    this.renderSheet(); this.arm();
  }
  undo() {
    const s = this.sheet; if (!s || !s.saved) return;
    STORE.entries = STORE.entries.filter((e) => e !== s.entry); STORE.archive--; STORE.year--;
    Object.assign(s, { saved: false, entry: null, value: null, justSaved: false, undoable: false }); clearTimeout(this.timer);
    this.renderSheet(); STORE.emit();
  }
  arm() { clearTimeout(this.timer); const s = this.sheet; if (!s || !s.saved || s.typing) return; this.timer = setTimeout(() => { if (this.sheet === s) this.closeSheet(); }, 4000); }
  go(tab) { this.push = null; this.tab = tab; this.render(); const b = this.el.querySelector('.app-body'); if (b) b.scrollTop = 0; }
  bind() {
    const el = this.el; let lp = null, lpXY = null, fired = false;
    el.addEventListener('click', (ev) => {
      const t = ev.target.closest('[data-tab],[data-act],[data-log],[data-open],[data-close],[data-pick],[data-back],[data-push],[data-display],[data-decade],[data-arch],[data-undo],[data-tog],[data-like],[data-dateline],[data-date],[data-write],.tapes .spine');
      if (!t || !el.contains(t)) return;
      if (fired) { fired = false; ev.preventDefault(); return; }
      const d = t.dataset; const s = this.sheet;
      if (d.tab) { if (d.tab === 'log') this.openSheet(); else this.go(d.tab); }
      else if (d.act === 'log') this.openSheet();
      else if (d.log) this.openSheet(d.log);
      else if (d.pick) { this.sheet = { mode: 'rate', film: d.pick, value: null, dateIdx: 0 }; this.renderSheet().querySelector('[data-stars],[data-ten],[data-like]')?.focus({ preventScroll: true }); }
      else if (d.close !== undefined) this.closeSheet();
      else if (d.undo !== undefined) this.undo();
      else if (d.open) { this.push = { screen: 'detail', id: d.open }; this.render(); }
      else if (d.back !== undefined) { this.push = null; this.render(); }
      else if (d.push) { this.push = { screen: d.push }; this.render(); }
      else if (d.display) { this.st.display = d.display; this.renderBody(); if (this.o.onDisplay) this.o.onDisplay(d.display); }
      else if (d.decade) { this.st.decade = d.decade === 'all' ? 'all' : +d.decade; this.st.focus = null; this.renderBody(); }
      else if (d.arch) { const ids = this.archIds(); const i = ids.indexOf(this.curFocus()); this.st.focus = ids[(i + +d.arch + ids.length) % ids.length]; this.renderBody(); }
      else if (t.classList.contains('spine') && t.dataset.film) { this.st.focus = t.dataset.film; this.renderBody(); }
      else if (s && d.tog) { s[d.tog] = !s[d.tog]; if (s.entry) s.entry[d.tog] = s[d.tog]; this.renderSheet(); this.arm(); }
      else if (s && d.like !== undefined) { this.commit(null, !s.like); }
      else if (s && d.dateline !== undefined) { s.dateOpen = !s.dateOpen; this.renderSheet(); }
      else if (s && d.date) { s.dateIdx = +d.date; if (s.entry) s.entry.date = new Date(TODAY.getTime() - s.dateIdx * 864e5); this.renderSheet(); }
      else if (s && d.write !== undefined) { s.writeOpen = true; const sh = this.renderSheet(); const ta = sh.querySelector('textarea'); if (ta) ta.focus(); }
    });
    el.addEventListener('keydown', (ev) => {
      const t = ev.target;
      if (ev.key === 'Escape' && this.sheet) { this.closeSheet(); return; }
      if ((ev.key === 'Enter' || ev.key === ' ') && t.matches('[role="button"]')) { ev.preventDefault(); t.click(); return; }
      const slider = t.closest('[data-stars],[data-ten]');
      if (slider && this.sheet) { const v = this.sheet.value || 0; let n = null;
        if (ev.key === 'ArrowRight' || ev.key === 'ArrowUp') n = Math.min(10, v + 1); if (ev.key === 'ArrowLeft' || ev.key === 'ArrowDown') n = Math.max(1, v - 1);
        if (ev.key === 'Home') n = 1; if (ev.key === 'End') n = 10;
        if (n != null) { ev.preventDefault(); this.commit(n); this.el.querySelector('[data-stars],[data-ten]')?.focus({ preventScroll: true }); } }
    });
    el.addEventListener('input', (ev) => {
      if (ev.target.matches('[data-q]') && this.sheet) { this.sheet.q = ev.target.value; const pos = ev.target.selectionStart; this.renderSheet(); const q = this.el.querySelector('[data-q]'); q.focus(); q.setSelectionRange(pos, pos); }
      if (ev.target.matches('[data-review]') && this.sheet) { this.sheet.review = ev.target.value; if (this.sheet.entry) this.sheet.entry.rev = !!ev.target.value; }
    });
    el.addEventListener('focusin', (ev) => { if (ev.target.matches('[data-review]') && this.sheet) { this.sheet.typing = true; clearTimeout(this.timer); } });
    el.addEventListener('focusout', (ev) => { if (ev.target.matches('[data-review]') && this.sheet) { this.sheet.typing = false; this.arm(); } });
    /* Rating scrub (stars + 10-point) */
    const valueAt = (ev, box, kind) => { const r = box.getBoundingClientRect(); const x = Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width)); return kind === 'ten' ? Math.max(1, Math.round(x * 10)) : Math.max(1, Math.min(10, Math.ceil(x * 10))); };
    el.addEventListener('pointerdown', (ev) => {
      if (this.sheet && ev.target.closest('.sheet')) this.arm();
      const box = ev.target.closest('[data-stars],[data-ten]');
      if (box && this.sheet) {
        ev.preventDefault(); const kind = box.matches('[data-ten]') ? 'ten' : 'stars'; box.setPointerCapture(ev.pointerId);
        const upd = (e) => { const v = valueAt(e, box, kind); if (v !== this.sheet.value || !this.sheet.editing) { this.sheet.value = v; this.sheet.editing = true; this.paintRater(box, kind, v); } };
        upd(ev);
        const mv = (e) => upd(e); const up = (e) => { box.removeEventListener('pointermove', mv); box.removeEventListener('pointerup', up); box.removeEventListener('pointercancel', up); this.commit(valueAt(e, box, kind)); this.el.querySelector('[data-stars],[data-ten]')?.focus({ preventScroll: true }); };
        box.addEventListener('pointermove', mv); box.addEventListener('pointerup', up); box.addEventListener('pointercancel', up);
        return;
      }
      const c = ev.target.closest('[data-open]'); if (!c || this.sheet) return;
      lpXY = [ev.clientX, ev.clientY]; fired = false;
      lp = setTimeout(() => { fired = true; this.openSheet(c.dataset.open); if (navigator.vibrate) try { navigator.vibrate(8); } catch (e) { /* noop */ } }, 450);
    });
    const cancel = () => { clearTimeout(lp); lp = null; };
    el.addEventListener('pointermove', (ev) => { if (this.sheet && ev.target.closest('.sheet') && this.sheet.saved) this.arm(); if (lp && lpXY && Math.hypot(ev.clientX - lpXY[0], ev.clientY - lpXY[1]) > 8) cancel(); });
    el.addEventListener('pointerup', cancel); el.addEventListener('pointercancel', cancel);
    el.addEventListener('contextmenu', (ev) => { const c = ev.target.closest('[data-open]'); if (c) { ev.preventDefault(); cancel(); this.openSheet(c.dataset.open); } });
    STORE.listeners.add(() => { if (!this.sheet) this.renderBody(); });
  }
  paintRater(box, kind, v) {
    const rater = box.closest('.rater'); rater.classList.add('editing');
    const ro = rater.querySelector('.readout'); if (ro) ro.textContent = kind === 'ten' ? v : ratingText(v);
    if (kind === 'ten') { let n = box.querySelector('.ten-needle'); if (!n) { n = document.createElement('i'); n.className = 'ten-needle'; box.appendChild(n); } n.style.left = v * 10 + '%'; }
    else $$('.star', box).forEach((s, i) => { const x = v - i * 2; s.setAttribute('class', 'star ' + (x >= 2 ? 'f' : x === 1 ? 'h' : 'e')); });
  }
  archIds() { const d = this.st.decade; return KUROSAWA.filter((id) => d === 'all' || (FILM[id].y >= d && FILM[id].y < d + 10)); }
  curFocus() { const ids = this.archIds(); return ids.includes(this.st.focus) ? this.st.focus : ids[Math.min(4, ids.length - 1)]; }
}
function roll(el, from, to) {
  if (REDUCED.matches || from === to) { el.textContent = to; return; }
  const t0 = performance.now(), dur = 600; const ease = (x) => 1 - Math.pow(1 - x, 3);
  const step = (t) => { const k = Math.min(1, (t - t0) / dur); el.textContent = Math.round(from + (to - from) * ease(k)); if (k < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
