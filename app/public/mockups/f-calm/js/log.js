/* LOG SHEET: pick (watchlist poster grid, or search-as-you-type) → the rating moment (giant numeral overprinting the
   printed poster, five big stars) → when (smart default: mornings log last night) / season / love / rewatch / review / tags
   → one save button that grows with your answers → stamp slam "logged. no. 0047" → toast with undo + "see it →".
   Phone: a sheet that follows your finger. Desktop: a two-column print with quiet keyboard shortcuts. */
import { $, $$, esc, IMG, ICON, STAR_PATH, starText, starWords, RATING_QUIPS, fmtRuntime, todayISO, parseD, pad4, MONTHS, DAYS, animOK, haptic, toast, announce, settleImages, clamp, SPRING, SOFT, giant, fitGiants } from './core.js';
import { T, searchMulti, localSearch, full, keyOf } from './tmdb.js';
import { addEntry, undoAdd, updateEntry, removeEntry, restoreEntry, entry, entries, watchlist, nextNo, tonight, filmDay, filmDayShift, nightWord } from './data.js';
import { posterCard, openMenu } from './ui.js';

const ov = $('#log');
const sheet = $('#lg-sheet');
const app = $('#app');
const scrim = $('.lg-scrim', ov);
let api = { close() {}, openOverlay() {} };
let opener = null;
let D = null;            // draft
let qTimer = 0, qCtl = null, closeT = 0;
let hinted = false;      // you used a keyboard shortcut this session: show the cheat strip
let bumpSign = 1;
let dragClosed = false;

const CAL = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="3" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M3.5 10h17M8 3v4M16 3v4" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>';
const desk = () => innerWidth >= 1000;

export function init(a) { api = a; }
export const isOpen = () => !ov.hidden && ov.classList.contains('open');
export function requestClose() { api.close(); }

function freshDraft(key, edit) {
  if (edit) return { key: edit.key, rating: edit.rating, liked: edit.liked, rewatch: edit.rewatch, date: edit.date, review: edit.review || '', tags: (edit.tags || []).slice(), season: edit.season ?? null, edit: edit.uid };
  const seen = entries().some((e) => e.key === key);
  const h = new Date().getHours();
  // mornings log last night; afternoons and evenings log today; 00:00–03:59 is still that night
  const date = (h >= 4 && h < 12) ? filmDayShift(1) : filmDay();
  return { key, rating: 0, liked: false, rewatch: !!(key && seen), date, review: '', tags: [], season: null, edit: null };
}
const seasonsOf = (k) => { const r = T[k] || {}; return r.seasons ?? r.ns ?? null; };

/* ---------------- the print (desktop left column) ---------------- */
function lines(t, n = 11) {
  const out = [];
  for (const w of String(t).split(/\s+/)) {
    const last = out[out.length - 1];
    if (last && (last + ' ' + w).length <= n) out[out.length - 1] = `${last} ${w}`; else out.push(w);
  }
  return out.slice(0, 4).join('|');
}
function printHTML() {
  if (D && D.key) {
    const r = T[D.key] || { t: '…' };
    return `${r.p ? `<img class="duo fade lp-img" src="${IMG('w500', r.p)}" alt="" crossorigin="anonymous">` : ''}
      ${giant(`${lines(r.t.toLowerCase())}.`, { tag: 'p', fit: 0.92, max: 72, cls: 'over knock lp-t' })}
      <span class="lg-num lp-num disp knock" aria-hidden="true">${numText(D.rating)}</span>`;
  }
  const t = tonight();
  const r = t ? T[t.key] || {} : {};
  return `${r.p ? `<img class="duo fade lp-img" src="${IMG('w500', r.p)}" alt="" crossorigin="anonymous">` : ''}
    ${giant('what did|you|watch?', { tag: 'p', fit: 0.92, max: 72, cls: 'over knock lp-t' })}`;
}
function renderPrint() {
  const p = $('.lg-print', sheet);
  if (!p) return;
  p.innerHTML = printHTML();
  settleImages(p);
  if (desk()) fitGiants(p);
}

/* ---------------- step 1 · pick ---------------- */
function wkeys() {
  const t = tonight();
  const wl = watchlist().map((w) => w.key);
  if (t && wl.includes(t.key)) return [t.key, ...wl.filter((k) => k !== t.key)];
  return wl;
}
function wcell(k, tk) {
  const r = T[k] || {};
  return `<div class="lg-wcell" data-pick="${k}">${posterCard(k, { size: 'w185', sub: r.y || '', tag: 'button', menu: false })}${k === tk ? '<span class="lg-tn" aria-hidden="true">tonight</span>' : ''}</div>`;
}
function wgridHTML(all) {
  const ks = wkeys();
  if (!ks.length) return '<p class="cap lg-sub">your watchlist is empty. type a title above.</p>';
  const tk = (tonight() || {}).key;
  const shown = all ? ks : ks.slice(0, 9);
  return `<p class="kick lg-sub">straight off your watchlist</p>
    <div class="lg-wgrid" data-own-menu>${shown.map((k) => wcell(k, tk)).join('')}</div>
    ${ks.length > 9 && !all ? `<button class="chip ghost lg-all" type="button" data-allw>all ${ks.length} <span aria-hidden="true">→</span></button>` : ''}`;
}
function pickHTML() {
  return `<div class="lg-step lg-pick">
    <label class="field lg-field"><span class="sr-only">Find a film or show to log</span>${ICON.search}<input id="lg-q" type="search" placeholder="what did you watch?" autocomplete="off" spellcheck="false" enterkeyhint="search"></label>
    <div class="lg-list" id="lg-list">${wgridHTML(false)}</div>
  </div>`;
}
function rowHTML(k) {
  const r = T[k] || {};
  return `<button type="button" class="lg-row" role="listitem" data-pick="${k}"><span class="shape lg-thumb">${r.p ? `<img class="duo fade" src="${IMG('w185', r.p)}" alt="" crossorigin="anonymous">` : ''}</span><span class="lg-rt"><b class="disp h4">${esc(r.t)}</b><span class="meta">${esc([r.y, r.type === 'tv' ? 'series' : 'film'].filter(Boolean).join(' · '))}</span></span><span class="lg-go" aria-hidden="true">${ICON.plus}</span></button>`;
}
function pickKey(k) {
  haptic(8);
  D = freshDraft(k);
  const [type, id] = k.split(':');
  if (!T[k] || !T[k].full) full(type, +id);
  renderRate(true);
}
function wirePick() {
  const q = $('#lg-q', sheet);
  const list = $('#lg-list', sheet);
  q.addEventListener('input', () => {
    clearTimeout(qTimer);
    const v = q.value.trim();
    if (!v) { list.innerHTML = wgridHTML(false); list.removeAttribute('role'); settleImages(list); return; }
    list.classList.add('stale');
    qTimer = setTimeout(async () => {
      if (qCtl) qCtl.abort();
      const c = new AbortController(); qCtl = c;
      let ks;
      try { ks = await searchMulti(v, c.signal); } catch (e) { if (c.signal.aborted) return; ks = localSearch(v); }
      if (qCtl !== c) return;
      list.classList.remove('stale');
      list.setAttribute('role', 'list');
      // typed results stay as rows: year and type tell same-named titles apart
      list.innerHTML = ks.length ? ks.slice(0, 12).map(rowHTML).join('') : '<p class="cap lg-sub">nothing by that name. a film so obscure even we haven\'t heard of it.</p>';
      settleImages(list);
    }, 120);
  });
  const items = () => $$('.lg-row, .lg-wcell .pc', list);
  q.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { const f = items()[0]; if (f) { e.preventDefault(); f.focus(); } }
    if (e.key === 'Enter') { const f = items()[0]; if (f) { e.preventDefault(); f.click(); } }
  });
  list.addEventListener('keydown', (e) => {
    const rows = items(); const i = rows.indexOf(document.activeElement);
    if (i < 0) return;
    const grid = !!document.activeElement.closest('.lg-wgrid');
    const cols = grid ? getComputedStyle($('.lg-wgrid', list)).gridTemplateColumns.split(' ').length : 1;
    let j = null;
    if (e.key === 'ArrowDown') j = i + cols;
    if (e.key === 'ArrowUp') j = i - cols;
    if (grid && e.key === 'ArrowRight') j = i + 1;
    if (grid && e.key === 'ArrowLeft') j = i - 1;
    if (j == null) return;
    e.preventDefault();
    if (j < 0) q.focus(); else if (rows[Math.min(j, rows.length - 1)]) rows[Math.min(j, rows.length - 1)].focus();
  });
  list.addEventListener('click', (e) => {
    if (e.target.closest('[data-allw]')) {
      const n = $$('.lg-wcell', list).length;
      list.innerHTML = wgridHTML(true);
      settleImages(list);
      const first = $$('.lg-wcell .pc', list)[n];
      if (first) first.focus({ preventScroll: true });
      if (animOK()) $$('.lg-wcell', list).slice(n).forEach((c, i) => c.animate([{ transform: 'translateY(18px) scale(.9)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 460, delay: i * 30, easing: SPRING, fill: 'backwards' }));
      return;
    }
    const b = e.target.closest('[data-pick]');
    if (b) pickKey(b.dataset.pick);
  });
}

/* ---------------- step 2 · rate ---------------- */
const numText = (r) => (r ? `${Math.floor(r) || ''}${r % 1 ? '½' : ''}.` : 'hm.');
const valText = (r) => (r ? `${starWords(r)} — ${RATING_QUIPS[r]}` : 'no rating yet');
function starsInHTML() {
  return `<div class="lg-stars${D.rating === 5 ? ' five' : ''}" id="lg-stars" role="slider" tabindex="0" aria-label="Rating, drag or use arrow keys" aria-valuemin="0" aria-valuemax="5" aria-valuenow="${D.rating}" aria-valuetext="${esc(valText(D.rating))}">
    ${[0, 1, 2, 3, 4].map((i) => `<span class="lst" data-i="${i}" style="--f:${clamp(D.rating - i, 0, 1)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path class="o" d="${STAR_PATH}"/><path class="f" d="${STAR_PATH}"/></svg></span>`).join('')}
  </div>`;
}
function dayChips() {
  const A = filmDay(), B = filmDayShift(1), C = filmDayShift(2);
  const dc = parseD(C);
  return [[A, nightWord()], [B, 'last night'], [C, `${DAYS[dc.getDay()]} ${dc.getDate()}`]];
}
function dateWord() {
  const hit = dayChips().find(([iso]) => iso === D.date);
  if (hit) return hit[1];
  const d = parseD(D.date);
  return `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}`;
}
function dateRowHTML() {
  const chips = dayChips();
  const custom = !chips.some(([iso]) => iso === D.date);
  return `<div class="lg-quick" role="radiogroup" aria-label="When did you watch it?">
    ${chips.map(([iso, l], i) => `<button class="chip" type="button" role="radio" data-day="${iso}" data-dk="${'ABC'[i]}" aria-checked="${D.date === iso}">${esc(l)}</button>`).join('')}
    <span class="lg-otherw"><button class="chip lg-other" type="button" role="radio" data-other aria-checked="${custom}" aria-label="Other date${custom ? `: ${esc(dateWord())}` : ''}">${CAL}<span id="lg-dlabel">${custom ? esc(dateWord()) : 'other'}</span></button><input type="date" id="lg-date" class="lg-date" value="${D.date}" max="${todayISO()}" tabindex="-1" aria-hidden="true"></span>
  </div>`;
}
function seasonRowHTML() {
  if (!D.key || !D.key.startsWith('tv:')) return '';
  const N = seasonsOf(D.key);
  const c = (v, label, extra = '') => `<button class="chip" type="button" role="radio" data-season="${v ?? ''}" aria-checked="${(D.season ?? null) === v}"${extra}>${label}</button>`;
  let h = c(null, 'whole thing');
  if (N) {
    h += c(N, `latest (s${N})`);
    for (let s = 1; s <= Math.min(N, 5); s++) if (s !== N) h += c(s, `s${s}`);
    if (N > 6) {
      const picked = D.season && D.season > 5 && D.season !== N;
      h += `<button class="chip" type="button" role="radio" data-smore aria-haspopup="menu" aria-checked="${!!picked}">${picked ? `s${D.season}` : 's…'} <span aria-hidden="true">▾</span></button>`;
    }
  } else {
    const on = D.season != null;
    h += `<button class="chip" type="button" data-sadd aria-expanded="${on}"${on ? ' hidden' : ''}>+ season</button><input class="lg-sn" id="lg-sn" type="number" min="1" max="99" inputmode="numeric" aria-label="Season number" value="${on ? D.season : ''}"${on ? '' : ' hidden'}>`;
  }
  return `<div class="lg-seasons" role="radiogroup" aria-label="Which season?"><span class="kick">season</span>${h}</div>`;
}
function tagsHTML() {
  const all = [...new Set(entries().flatMap((e) => e.tags || []))].filter((t) => !D.tags.includes(t)).slice(0, 16);
  const nv = desk() ? 3 : 4;
  const vis = all.slice(0, nv), more = all.slice(nv);
  const chip = (t, hid) => `<button class="chip" type="button" data-addtag="${esc(t)}"${hid ? ' hidden data-more' : ''}>#${esc(t)}</button>`;
  return `<div class="chips lg-tagsug">${vis.map((t) => chip(t)).join('')}${more.map((t) => chip(t, true)).join('')}${more.length ? `<button class="chip lg-tmore" type="button" data-tmore aria-expanded="false">+ ${more.length} more</button>` : ''}</div>`;
}
function metaLine(r) {
  if (r.type === 'tv') { const N = seasonsOf(D.key); return N ? `series · ${N} season${N === 1 ? '' : 's'}` : 'series'; }
  return [r.y, fmtRuntime(r.rt), r.dir && r.dir[0]].filter(Boolean).join(' · ');
}
function rateHTML() {
  const r = T[D.key] || { t: '…' };
  return `<div class="lg-step lg-rate">
    <div class="lg-film">
      <div class="lg-pcell"><span class="shape lg-poster">${r.p ? `<img class="duo fade" src="${IMG('w342', r.p)}" alt="" crossorigin="anonymous">` : ''}</span><span class="lg-num disp knock" aria-hidden="true">${numText(D.rating)}</span></div>
      <div class="lg-ft">
        <p class="kick">${D.edit ? 'editing' : 'logging'} · ${r.type === 'tv' ? 'series' : 'film'}</p>
        <p class="disp lg-title">${esc(r.t)}.</p>
        <p class="meta lg-meta">${esc(metaLine(r))}</p>
        ${D.edit ? '' : '<button class="lg-change" type="button" data-change>not this one?</button>'}
      </div>
    </div>
    ${dateRowHTML()}
    ${seasonRowHTML()}
    <div class="lg-rating">${starsInHTML()}</div>
    <p class="cap lg-clear${D.rating ? ' on' : ''}" aria-hidden="true">tap the same star to clear</p>
    <p class="cap lg-quip" id="lg-quip">${RATING_QUIPS[D.rating]}</p>
    <div class="lg-toggles">
      <button class="tog heart" type="button" data-tog="liked" aria-pressed="${D.liked}">${ICON.heart}<span>loved it</span></button>
      <button class="tog" type="button" data-tog="rewatch" aria-pressed="${D.rewatch}">${ICON.re}<span>rewatch</span></button>
    </div>
    <label class="lg-rev"><span class="kick">review <i>(optional, like flossing)</i></span><textarea id="lg-review" rows="3" placeholder="say something. or don't.">${esc(D.review)}</textarea></label>
    <div class="lg-tags">
      <span class="kick">tags</span>
      <div class="tagbox" id="lg-tagbox">${D.tags.map(tagChip).join('')}<input id="lg-tag" type="text" placeholder="add a tag ↵" autocomplete="off" aria-label="Add a tag, press enter"></div>
      ${tagsHTML()}
    </div>
    <div class="lg-hints"${hinted ? '' : ' hidden'} aria-hidden="true"><kbd>1–5</kbd> rate · <kbd>again</kbd> for ½ · <kbd>Y</kbd> last night · <kbd>H</kbd> love · <kbd>⌘↵</kbd> log</div>
    <div class="lg-save">
      ${D.edit ? `<button class="btn ghost" type="button" data-del>${ICON.trash} delete</button>` : ''}
      <button class="btn primary wide lg-go" type="button" data-save></button>
    </div>
  </div>`;
}
const tagChip = (t) => `<span class="tagc">#${esc(t)}<button type="button" data-rmtag="${esc(t)}" aria-label="Remove tag ${esc(t)}">×</button></span>`;

/* the save button says exactly what will happen: "log it · ★★★★½ · last night" */
function syncSave(bounce) {
  const b = $('[data-save]', sheet);
  if (!b || !D) return;
  const verb = D.edit ? 'save it' : 'log it';
  const Verb = D.edit ? 'Save it' : 'Log it';
  const text = D.rating ? `${verb} · ${starText(D.rating)} · ${dateWord()}` : verb;
  const label = D.rating ? `${Verb}: ${starWords(D.rating)}, ${dateWord()}` : Verb;
  if (b.dataset.t === text) return;
  b.dataset.t = text;
  b.innerHTML = `<span class="ls-t">${esc(text)}</span><span class="ls-k" aria-hidden="true">↵</span>`;
  b.setAttribute('aria-label', label);
  if (bounce && animOK()) b.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.04)' }, { transform: 'scale(1)' }], { duration: 260, easing: SPRING });
}

function setRating(v) {
  v = clamp(Math.round(v * 2) / 2, 0, 5);
  if (!D || v === D.rating) return;
  const prev = D.rating;
  D.rating = v;
  const s = $('#lg-stars', sheet);
  $$('.lst', s).forEach((el, i) => {
    el.style.setProperty('--f', clamp(v - i, 0, 1));
    if (v > prev && i === Math.ceil(v) - 1) { el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); }
  });
  s.classList.toggle('five', v === 5);
  s.setAttribute('aria-valuenow', v);
  s.setAttribute('aria-valuetext', valText(v));
  $$('.lg-num', sheet).forEach((n) => {
    n.textContent = numText(v);
    if (animOK()) { bumpSign = -bumpSign; n.animate([{ transform: `scale(1.08) rotate(${2 * bumpSign}deg)` }, { transform: 'none' }], { duration: 220, easing: SPRING }); }
  });
  // first star: the poster takes a print press
  if (!prev && v && animOK()) {
    const p = $('.lg-poster', sheet);
    if (p) p.animate([{ transform: 'scale(.97) rotate(-6deg)' }, { transform: 'rotate(-4deg)' }], { duration: 380, easing: SPRING });
    const lp = $('.lp-img', sheet);
    if (lp) lp.animate([{ transform: 'scale(.97) rotate(-5deg)' }, { transform: 'rotate(-3deg)' }], { duration: 380, easing: SPRING });
    haptic(12);
  } else haptic(v === 5 ? [6, 24, 10] : 5);
  $('#lg-quip', sheet).textContent = RATING_QUIPS[v];
  const cl = $('.lg-clear', sheet);
  if (cl) cl.classList.toggle('on', v > 0);
  syncSave(true);
}
function wireStars() {
  const s = $('#lg-stars', sheet);
  let drag = null;
  const valAt = (x) => {
    const r = s.getBoundingClientRect();
    const rel = clamp((x - r.left) / r.width, 0, 1) * 5;
    return Math.max(0.5, Math.ceil(rel * 2) / 2);
  };
  s.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    try { s.setPointerCapture(e.pointerId); } catch (_) { /* */ }
    const v = valAt(e.clientX);
    drag = { id: e.pointerId, start: D.rating, first: v, moved: false };
    setRating(v);
    s.focus({ preventScroll: true });
  });
  s.addEventListener('pointermove', (e) => { if (drag && e.pointerId === drag.id) { const v = valAt(e.clientX); if (v !== drag.first) drag.moved = true; setRating(v); } });
  const up = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    // tapping the rating you already have clears it
    if (!drag.moved && drag.first === drag.start) setRating(0);
    drag = null;
  };
  s.addEventListener('pointerup', up);
  s.addEventListener('pointercancel', up);
  s.addEventListener('keydown', (e) => {
    const m = { ArrowRight: 0.5, ArrowUp: 0.5, ArrowLeft: -0.5, ArrowDown: -0.5 };
    if (e.key in m) { e.preventDefault(); e.stopPropagation(); setRating(D.rating + m[e.key]); }
    else if (e.key === 'Home') { e.preventDefault(); setRating(0); }
    else if (e.key === 'End') { e.preventDefault(); setRating(5); }
  });
}
function press(el) { if (el && animOK()) el.animate([{ transform: 'scale(.9)' }, { transform: 'none' }], { duration: 300, easing: SPRING }); }
function toggle(f, btn) {
  D[f] = !D[f];
  const t = btn || $(`[data-tog="${f}"]`, sheet);
  if (!t) return;
  t.setAttribute('aria-pressed', String(D[f]));
  t.classList.remove('boing'); void t.offsetWidth; t.classList.add('boing');
  haptic(D[f] ? [6, 20, 6] : 5);
}
function openDatePicker() {
  const inp = $('#lg-date', sheet);
  if (!inp) return;
  try { inp.showPicker(); } catch (_) { inp.focus(); inp.click(); }
}
function wireRate() {
  wireStars();
  const step = $('.lg-rate', sheet);
  step.addEventListener('click', (e) => {
    const t = e.target.closest('[data-tog]');
    if (t) { toggle(t.dataset.tog, t); return; }
    const day = e.target.closest('[data-day]');
    if (day) { setDate(day.dataset.day); press(day); return; }
    if (e.target.closest('[data-other]')) { openDatePicker(); return; }
    const sz = e.target.closest('[data-season]');
    if (sz) { setSeason(sz.dataset.season === '' ? null : +sz.dataset.season); press(sz); return; }
    const sm = e.target.closest('[data-smore]');
    if (sm) {
      const N = seasonsOf(D.key);
      const items = [];
      for (let n = 6; n < N; n++) items.push({ label: `season ${n}`, run: () => setSeason(n) });
      openMenu(items, { at: sm, title: 'which season?' });
      return;
    }
    if (e.target.closest('[data-sadd]')) {
      const b = e.target.closest('[data-sadd]'), inp = $('#lg-sn', sheet);
      b.hidden = true; b.setAttribute('aria-expanded', 'true'); inp.hidden = false; inp.focus();
      return;
    }
    if (e.target.closest('[data-tmore]')) {
      const b = e.target.closest('[data-tmore]');
      $$('[data-more]', step).forEach((c) => { c.hidden = false; });
      b.remove();
      return;
    }
    const at = e.target.closest('[data-addtag]');
    if (at) { addTag(at.dataset.addtag); at.remove(); return; }
    const rt = e.target.closest('[data-rmtag]');
    if (rt) { D.tags = D.tags.filter((x) => x !== rt.dataset.rmtag); rt.parentElement.remove(); return; }
    if (e.target.closest('[data-change]')) { D = null; renderPick(true); return; }
    if (e.target.closest('[data-save]')) { save(); return; }
    if (e.target.closest('[data-del]')) { del(); }
  });
  $('#lg-date', sheet).addEventListener('change', (e) => { if (e.target.value) setDate(e.target.value); });
  const sn = $('#lg-sn', sheet);
  if (sn) sn.addEventListener('input', () => { const n = parseInt(sn.value, 10); D.season = n >= 1 && n <= 99 ? n : null; });
  $('#lg-review', sheet).addEventListener('input', (e) => { D.review = e.target.value; });
  const tag = $('#lg-tag', sheet);
  tag.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ',') && !(e.metaKey || e.ctrlKey) && tag.value.trim()) { e.preventDefault(); addTag(tag.value); tag.value = ''; }
    if (e.key === 'Backspace' && !tag.value && D.tags.length) { D.tags.pop(); const c = $$('.tagc', sheet).pop(); if (c) c.remove(); }
  });
  syncSave(false);
}
function setDate(iso) {
  D.date = iso;
  const custom = !dayChips().some(([d]) => d === iso);
  $$('[data-day]', sheet).forEach((c) => c.setAttribute('aria-checked', String(c.dataset.day === iso)));
  const o = $('[data-other]', sheet);
  if (o) {
    o.setAttribute('aria-checked', String(custom));
    o.setAttribute('aria-label', custom ? `Other date: ${dateWord()}` : 'Other date');
    $('#lg-dlabel', sheet).textContent = custom ? dateWord() : 'other';
    if (custom) press(o);
  }
  const inp = $('#lg-date', sheet);
  if (inp && inp.value !== iso) inp.value = iso;
  haptic(5);
  syncSave(true);
}
function refreshSeasons() {
  const row = $('.lg-seasons', sheet);
  if (!row) return;
  row.outerHTML = seasonRowHTML();
  const sn = $('#lg-sn', sheet);
  if (sn) sn.addEventListener('input', () => { const v = parseInt(sn.value, 10); D.season = v >= 1 && v <= 99 ? v : null; });
}
function setSeason(n) {
  D.season = n;
  refreshSeasons();
  const f = $(`[data-season="${n ?? ''}"]`, sheet) || $('[data-smore]', sheet);
  if (f) f.focus({ preventScroll: true });
  haptic(5);
}
function addTag(t) {
  t = t.trim().toLowerCase().replace(/^#/, '').replace(/,/g, '');
  if (!t || D.tags.includes(t)) return;
  D.tags.push(t);
  const box = $('#lg-tagbox', sheet);
  box.insertBefore(Object.assign(document.createElement('span'), { innerHTML: tagChip(t) }).firstElementChild, $('#lg-tag', box));
  haptic(5);
}

/* ---------------- desktop keys: quiet until you use them ---------------- */
function showHints() {
  if (!desk()) return;
  const h = $('.lg-hints', sheet);
  const first = !hinted || (h && h.hidden);
  hinted = true;
  if (h && h.hidden) { h.hidden = false; if (first && animOK()) h.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200 }); }
}
// listen on the document: right after picking a film the old step is gone and focus sits on <body> for a beat,
// and a digit pressed then must still rate (it used to fall through and be lost)
document.addEventListener('keydown', (e) => {
  if (!(e.target instanceof Node) || !(sheet.contains(e.target) || e.target === document.body)) return;
  if (!D || !isOpen() || !$('.lg-rate', sheet)) return;
  const ae = document.activeElement;
  const typing = ae && ae.matches && ae.matches('input, textarea, select, [contenteditable=""], [contenteditable="true"]');
  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') { e.preventDefault(); if (!$('[data-save]', sheet).disabled) { press($('[data-save]', sheet)); save(); } return; }
  if (typing || e.metaKey || e.ctrlKey || e.altKey) return;
  const c = e.code;
  let used = true;
  if (/^(Digit|Numpad)[1-5]$/.test(c)) { const n = +c.slice(-1); setRating(D.rating === n ? n - 0.5 : n); }
  else if (c === 'Digit0' || c === 'Numpad0') setRating(0);
  else if (c === 'Minus' || c === 'NumpadSubtract') setRating(Math.max(0, D.rating - 0.5));
  else if ((c === 'ArrowRight' || c === 'ArrowLeft') && (!ae || ae === sheet || ae.id === 'lg-h' || ae === document.body)) setRating(D.rating + (c === 'ArrowRight' ? 0.5 : -0.5));
  else if (c === 'KeyT') { const b = $('[data-dk="A"]', sheet); setDate(filmDay()); press(b); }
  else if (c === 'KeyY') { const b = $('[data-dk="B"]', sheet); setDate(filmDayShift(1)); press(b); }
  else if (c === 'KeyH') { toggle('liked'); }
  else if (c === 'KeyR') { toggle('rewatch'); }
  else used = false;
  if (used) { e.preventDefault(); showHints(); }
});

/* ---------------- save: the stamp ---------------- */
function save() {
  const r = T[D.key] || { t: 'that' };
  const editing = D.edit;
  const fields = { rating: D.rating, liked: D.liked, rewatch: D.rewatch, date: D.date, review: D.review.trim(), tags: D.tags, season: D.season ?? null };
  let rec, prev;
  if (editing) { prev = entry(editing); rec = Object.assign({}, prev, fields); } else rec = { no: nextNo() };
  const d = parseD(D.date);
  const stamp = document.createElement('div');
  stamp.className = 'stamp-big';
  stamp.setAttribute('aria-hidden', 'true');
  stamp.innerHTML = `<span class="sb-ring"><span class="sb-l">${editing ? 'amended.' : 'logged.'}</span><b>no. ${pad4(rec.no)}</b><small>${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)} ${d.getFullYear()} ${D.rating ? `· ${starText(D.rating)}` : ''}${D.season ? `<br>admit one · s${D.season}` : ''}</small></span>`;
  ov.append(stamp);
  haptic([12, 50, 30]);
  $('[data-save]', sheet).disabled = true;
  const commit = () => {
    if (editing) {
      updateEntry(editing, fields);
      toast(`${r.t.toLowerCase()} amended.`, {
        undo: () => updateEntry(editing, { rating: prev.rating, liked: prev.liked, rewatch: prev.rewatch, date: prev.date, review: prev.review, tags: prev.tags, season: prev.season ?? null }),
        action: { label: 'see it →', href: `#/diary?uid=${editing}` },
        speak: `saved ${r.t}`,
      });
    } else {
      const saved = addEntry({ key: D.key, ...fields });
      toast(`logged. no. ${pad4(saved.no)}`, {
        undo: () => { undoAdd(saved.uid); announce('unlogged.'); },
        action: { label: 'see it →', href: `#/diary?uid=${saved.uid}` },
        speak: `logged ${r.t}`,
        logged: true,
      });
    }
    api.close();
  };
  if (animOK()) {
    sheet.classList.add('slammed');
    setTimeout(commit, 1050);
  } else commit();
}
function del() {
  const uid = D.edit;
  const r = T[D.key] || { t: 'entry' };
  removeEntry(uid);
  toast(`deleted ${r.t.toLowerCase()}. it never happened.`, { undo: () => restoreEntry(uid) });
  api.close();
}

/* ---------------- render steps ---------------- */
function swapStep(html, dir) {
  const body = $('.lg-body', sheet);
  const old = $('.lg-step', body);
  const flipOK = animOK() && dir && !desk() && old;
  const top0 = flipOK ? sheet.getBoundingClientRect().top : 0;
  body.insertAdjacentHTML('beforeend', html);
  const nw = body.lastElementChild;
  settleImages(nw);
  if (old) {
    if (animOK() && dir) {
      old.style.position = 'absolute'; old.style.inset = '0 6px auto 6px';
      old.animate([{ transform: 'none', opacity: 1 }, { transform: `translateX(${dir * -40}%)`, opacity: 0 }], { duration: 300, easing: 'ease-in', fill: 'forwards' });
      setTimeout(() => old.remove(), 300);
      nw.animate([{ transform: `translateX(${dir * 50}%) rotate(${dir * 2}deg)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 560, easing: SPRING });
    } else old.remove();
  }
  // the sheet's height changes between steps: glide its top edge instead of snapping
  if (flipOK) {
    const top1 = sheet.getBoundingClientRect().top;
    if (Math.abs(top0 - top1) > 2) {
      sheet.animate([{ transform: `translateY(${top0 - top1}px)` }, { transform: 'none' }], { duration: 420, easing: SOFT });
      const h = $('.lg-h', sheet);
      if (h) h.animate([{ transform: `translateY(${(top0 - top1) * 0.25}px)` }, { transform: 'none' }], { duration: 420, delay: 40, easing: SOFT, fill: 'backwards' });
    }
  }
  return nw;
}
function renderPick(anim) {
  $('.lg-h', sheet).textContent = 'log.';
  swapStep(pickHTML(), anim ? -1 : 0);
  renderPrint();
  wirePick();
  setTimeout(() => { const q = $('#lg-q', sheet); if (q) q.focus({ preventScroll: true }); }, anim ? 200 : 40);
}
function renderRate(anim) {
  $('.lg-h', sheet).textContent = D.edit ? 'edit.' : 'log.';
  swapStep(rateHTML(), anim ? 1 : 0);
  renderPrint();
  wireRate();
  setTimeout(() => { const h = $('#lg-h', sheet); if (h && isOpen()) h.focus({ preventScroll: true }); }, anim ? 260 : 40);
}

function shellHTML() {
  return `<div class="lg-print" aria-hidden="true"></div>
    <div class="lg-main">
      <div class="lg-grab" aria-hidden="true"><i></i></div>
      <header class="lg-head"><h2 class="disp lg-h" id="lg-h" tabindex="-1">log.</h2><button class="ibtn" type="button" data-close-log aria-label="Close (esc)">${ICON.x}</button></header>
      <div class="lg-body"></div>
    </div>`;
}

/* follow the finger; flick down to dismiss (the × and esc do the same) */
let grabWired = false;
function wireGrab() {
  if (grabWired) return;
  grabWired = true;
  let g = null;
  const EXCL = '.lg-stars, textarea, input, select, .tagbox, .chips, .lg-quick, .lg-seasons, .lg-wgrid, button, a, label';
  const engage = () => {
    g.eng = true;
    sheet.classList.add('dragging');
    try { sheet.setPointerCapture(g.id); } catch (_) { /* */ }
  };
  sheet.addEventListener('pointerdown', (e) => {
    if (desk() || e.button !== 0 || !isOpen()) return;
    const head = !!e.target.closest('.lg-grab, .lg-head') && !e.target.closest('button');
    const body = !head && sheet.scrollTop <= 0 && !e.target.closest(EXCL);
    if (!head && !body) return;
    g = { id: e.pointerId, x0: e.clientX, y0: e.clientY, y: 0, eng: false, s: [[performance.now(), e.clientY]] };
    if (head) engage();
  });
  sheet.addEventListener('pointermove', (e) => {
    if (!g || e.pointerId !== g.id) return;
    const dy = e.clientY - g.y0, dx = e.clientX - g.x0;
    if (!g.eng) {
      if (Math.hypot(dx, dy) < 6) return;
      if (dy > 0 && Math.abs(dy) > Math.abs(dx) * 1.2 && sheet.scrollTop <= 0) engage();
      else { g = null; return; }
    }
    g.y = dy;
    const now = performance.now();
    g.s.push([now, e.clientY]);
    while (g.s.length > 2 && now - g.s[0][0] > 90) g.s.shift();
    sheet.style.transform = `translateY(${dy >= 0 ? dy : dy * 0.2}px)`;
    scrim.style.opacity = String(clamp(1 - Math.max(0, dy) / 600, 0.3, 1));
  });
  // touch: once we own the gesture, stop the browser scrolling it
  sheet.addEventListener('touchmove', (e) => { if (g && g.eng && e.cancelable) e.preventDefault(); }, { passive: false });
  const end = (e) => {
    if (!g || e.pointerId !== g.id) return;
    const d = g; g = null;
    if (!d.eng) return;
    const a = d.s[0], b = d.s[d.s.length - 1];
    const v = b[0] - a[0] > 8 ? (b[1] - a[1]) / (b[0] - a[0]) : 0;    // px/ms
    const y = d.y;
    const yT = y >= 0 ? y : y * 0.2;
    sheet.style.transform = '';
    if (y > 110 || v > 0.5) {
      dragClosed = true;
      if (animOK()) {
        const H = sheet.offsetHeight;
        const dur = clamp((H - y) / Math.max(v, 0.9), 160, 320);
        sheet.animate([{ transform: `translateY(${yT}px)` }, { transform: 'translateY(105%)' }], { duration: dur, easing: 'cubic-bezier(.3,.7,.4,1)', fill: 'forwards' });
        scrim.animate([{ opacity: scrim.style.opacity || 1 }, { opacity: 0 }], { duration: dur, fill: 'forwards' });
        setTimeout(() => api.close(), dur);
      } else api.close();
    } else {
      const dur = clamp(Math.abs(yT) / Math.max(Math.abs(v), 0.6), 160, 420);
      if (animOK() && yT) {
        sheet.animate([{ transform: `translateY(${yT}px)` }, { transform: 'none' }], { duration: dur, easing: SOFT });
        scrim.animate([{ opacity: scrim.style.opacity || 1 }, { opacity: 1 }], { duration: dur, easing: SOFT });
      }
      scrim.style.opacity = '';
    }
    requestAnimationFrame(() => sheet.classList.remove('dragging'));
  };
  sheet.addEventListener('pointerup', end);
  sheet.addEventListener('pointercancel', end);
}

export function open(params = {}) {
  clearTimeout(closeT);
  const wasOpen = isOpen();
  if (!wasOpen) {
    const ae = document.activeElement;
    // never hand focus back to a card the deck has already thrown away
    opener = ae && ae.closest && (ae.closest('#deck') || ae.closest('.dcard')) ? document.getElementById('deck') : ae;
  }
  sheet.getAnimations().forEach((a) => a.cancel());
  scrim.getAnimations().forEach((a) => a.cancel());
  sheet.style.transform = ''; scrim.style.opacity = '';
  sheet.classList.remove('dragging');
  dragClosed = false;
  sheet.innerHTML = shellHTML();
  sheet.classList.remove('slammed');
  wireGrab();
  $('[data-close-log]', sheet).addEventListener('click', () => api.close());
  ov.hidden = false;
  app.inert = true;
  const ed = params.edit ? entry(params.edit) : null;
  if (ed) { D = freshDraft(null, ed); renderRate(false); }
  else if (params.type) {
    const k = keyOf(params.type, params.id);
    D = freshDraft(k);
    if (!T[k] || !T[k].full) {
      full(params.type, params.id).then(() => {
        if (!isOpen() || !D || D.key !== k || !T[k]) return;
        const t = $('.lg-title', sheet); if (t) t.textContent = `${T[k].t}.`;
        const m = $('.lg-meta', sheet); if (m) m.textContent = metaLine(T[k]);
        if (k.startsWith('tv:') && seasonsOf(k) && $('.lg-seasons [data-sadd]', sheet)) refreshSeasons();
      });
    }
    renderRate(false);
  } else { D = null; renderPick(false); }
  void ov.offsetWidth;
  ov.classList.add('open');
  if (desk()) requestAnimationFrame(() => fitGiants($('.lg-print', sheet) || sheet));
}
export function close(silent) {
  if (ov.hidden) return;
  ov.classList.remove('open');
  app.inert = false;
  const done = () => {
    ov.hidden = true; sheet.innerHTML = ''; D = null;
    $$('.stamp-big', ov).forEach((x) => x.remove());
    sheet.getAnimations().forEach((a) => a.cancel());
    scrim.getAnimations().forEach((a) => a.cancel());
    sheet.style.transform = ''; scrim.style.opacity = '';
    sheet.classList.remove('dragging');
  };
  // a flick already carried the sheet off-screen: don't run the exit a second time
  if (!animOK() || dragClosed) { dragClosed = false; done(); } else closeT = setTimeout(done, 420);
  if (opener && opener.focus && document.contains(opener)) opener.focus({ preventScroll: true });
  else { const d = document.getElementById('deck'); const m = document.getElementById('main'); (d || m).focus({ preventScroll: true }); }
}
scrim.addEventListener('click', () => api.close());
