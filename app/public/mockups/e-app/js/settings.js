/* SETTINGS → "make it yours.": a duotone hero that shows off the reprint, the live palette switcher (squeegee wipe),
   grain, a 3-way motion control, auto-colour film pages, haptics, and a pretend letterboxd import. */
import { $, $$, esc, ICON, IMG, giant, heroArt, PALETTES, prefs, savePrefs, setPalette, syncMotionClass, announce, toast, haptic, animOK, onPalette } from './core.js';
import { resetAll, entries } from './data.js';
import { T } from './tmdb.js';

export const title = () => 'make it yours';

const rmq = matchMedia('(prefers-reduced-motion: reduce)');
const tog = (id, label, sub, on) => `<button class="setrow" type="button" role="switch" aria-checked="${on}" data-pref="${id}"><span class="sr-txt"><b class="disp h4">${label}</b><span class="cap">${sub}</span></span><span class="switch" aria-hidden="true"><i></i></span></button>`;

const MOTION = [['system', 'follow phone'], ['reduce', 'calm'], ['full', 'full show']];
const motionCap = (m) => (m === 'reduce' ? 'no spinning, no swooping. just cuts.'
  : m === 'full' ? 'everything moves. popcorn optional.'
    : `your phone says ${rmq.matches ? 'keep it still' : 'go for it'}`);
const motionRow = () => `<div class="setrow set-motion">
  <span class="sr-txt"><b class="disp h4" id="mo-h">motion</b></span>
  <div class="chips" role="radiogroup" aria-labelledby="mo-h">
    ${MOTION.map(([v, l]) => `<button type="button" class="chip" role="radio" data-motion="${v}" aria-checked="${prefs.motion === v}" tabindex="${prefs.motion === v ? 0 : -1}">${l}</button>`).join('')}
  </div>
  <p class="cap mo-cap" id="mo-cap" aria-live="off">${motionCap(prefs.motion)}</p>
</div>`;

/* the hero poster: your highest-rated entry (ties → most recent), else the first seed poster we have */
function heroPoster() {
  const es = entries();
  let best = null;
  for (const e of es) { if (T[e.key] && T[e.key].p && (!best || (e.rating || 0) > (best.rating || 0))) best = e; }
  if (best) return IMG('w500', T[best.key].p);
  const any = Object.values(T).find((r) => r && r.p);
  return any ? IMG('w500', any.p) : '';
}

export function render() {
  const art = heroPoster();
  return `
  <section class="blk light set-head">
    <header class="topbar"><span class="wordmark">Intertitle</span><span class="tb-r">
      <button class="ibtn" type="button" data-open-search aria-label="Search">${ICON.search}</button></span></header>
    ${art ? heroArt(art, { shape: 'rect', bleed: 'right', tilt: 4 }) : ''}
    ${giant('make it|yours.', { fit: 0.98, max: 230, cls: `over${art ? ' knock' : ''}` })}
    <p class="cap rise" style="--i:1">every screen is printed in two inks. pick the pair. swap it whenever. we won't tell.</p>
  </section>
  <section class="blk dark set-pals" aria-labelledby="pal-h">
    <h2 class="disp sec-t" id="pal-h">colours.</h2>
    <div class="pals" role="radiogroup" aria-label="Colour pairing">
      ${PALETTES.map((p, k) => `<button type="button" class="pal" role="radio" aria-checked="${k === prefs.palette}" data-pal-set="${k}" style="--sp:${p.paper};--si:${p.ink};--so:${p.pop};--sd:${p.deep};--k:${k}">
        <span class="pal-mini" aria-hidden="true"><span class="pm-a"><i>aa.</i></span><span class="pm-b"><i>aa.</i></span><span class="pm-dot"></span></span>
        <span class="pal-txt"><b class="disp">${esc(p.name)}</b><span class="meta">${esc(p.blurb)}</span></span>
        <span class="pal-ck" aria-hidden="true">${ICON.check}</span>
      </button>`).join('')}
    </div>
  </section>
  <section class="blk light set-tog" aria-labelledby="tg-h">
    <h2 class="disp sec-t" id="tg-h">feel.</h2>
    <div class="setrows">
      ${tog('grain', 'paper grain', 'a little tooth on every card, like a real print', prefs.grain)}
      ${motionRow()}
      ${tog('autoColour', 'auto-colour film pages', 'each film picks the pair nearest its poster', prefs.autoColour)}
      ${tog('haptics', 'haptics', 'buzzes on android. iphones keep it to themselves.', prefs.haptics)}
    </div>
  </section>
  <section class="blk dark set-data" aria-labelledby="dt-h">
    <h2 class="disp sec-t" id="dt-h">your history.</h2>
    <p class="cap">bring your letterboxd export: every rating, rewatch and half-star. we don't judge.</p>
    <div class="imp" id="imp">
      <button class="btn popb wide" type="button" data-import>import from letterboxd ↑</button>
      <div class="imp-prog" hidden><div class="imp-bar"><i></i></div><p class="meta imp-l">reading diary.csv…</p></div>
    </div>
    <div class="set-btns">
      <button class="btn ghost" type="button" data-export>export csv ↓</button>
      <button class="btn ghost" type="button" data-reset>reset mockup</button>
    </div>
    <p class="cap set-foot">intertitle · mockup e · ${entries().length} entries in this browser. tmdb data, not endorsed by tmdb.</p>
  </section>`;
}

let offReprint = null;
export function unmount() { if (offReprint) { offReprint(); offReprint = null; } }

function setMotion(root, v, focus) {
  prefs.motion = v;
  savePrefs();
  syncMotionClass();
  $$('[data-motion]', root).forEach((c) => {
    const on = c.dataset.motion === v;
    c.setAttribute('aria-checked', String(on));
    c.tabIndex = on ? 0 : -1;
    if (on && focus) c.focus();
  });
  const cap = $('#mo-cap', root);
  if (cap) cap.textContent = motionCap(v);
  announce(`motion: ${MOTION.find((m) => m[0] === v)[1]}`);
}

export function mount(root) {
  const sync = (n) => root.isConnected && $$('[data-pal-set]', root).forEach((b) => b.setAttribute('aria-checked', String(+b.dataset.palSet === n)));
  onPalette(sync);

  // the hero stamps once when a reprint lands
  unmount();
  const onReprinted = () => {
    const h = $('.hero-art', root);
    if (!h || !root.isConnected || !animOK()) return;
    h.classList.remove('ha-stamp'); void h.offsetWidth; h.classList.add('ha-stamp');
    h.addEventListener('animationend', () => h.classList.remove('ha-stamp'), { once: true });
  };
  document.addEventListener('reprinted', onReprinted);
  offReprint = () => document.removeEventListener('reprinted', onReprinted);

  // motion radiogroup: roving tabindex, arrows move and select, Home/End jump
  const group = $('.set-motion [role="radiogroup"]', root);
  if (group) {
    group.addEventListener('keydown', (e) => {
      const chips = $$('[data-motion]', group);
      const i = chips.indexOf(document.activeElement);
      if (i < 0) return;
      let j = null;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') j = (i + 1) % chips.length;
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') j = (i - 1 + chips.length) % chips.length;
      else if (e.key === 'Home') j = 0;
      else if (e.key === 'End') j = chips.length - 1;
      if (j == null) return;
      e.preventDefault();
      setMotion(root, chips[j].dataset.motion, true);
      haptic(6);
    });
  }

  root.addEventListener('click', (e) => {
    const p = e.target.closest('[data-pal-set]');
    if (p) {
      const n = +p.dataset.palSet;
      if (n === prefs.palette) return;
      const sw = $('.pal-mini', p) || p;
      const r = sw.getBoundingClientRect();
      setPalette(n, { origin: { x: r.left + r.width / 2, y: r.top + r.height / 2, dir: innerWidth >= 1000 ? 'ltr' : 'ttb' } });
      sync(n);
      haptic(10);
      p.classList.remove('picked'); void p.offsetWidth; p.classList.add('picked');
      announce(`${PALETTES[n].name}: ${PALETTES[n].blurb}. everything's reprinted.`);
      return;
    }
    const mo = e.target.closest('[data-motion]');
    if (mo) { if (mo.getAttribute('aria-checked') !== 'true') { setMotion(root, mo.dataset.motion, false); haptic(6); } return; }
    const t = e.target.closest('[data-pref]');
    if (t) {
      const k = t.dataset.pref;
      const on = t.getAttribute('aria-checked') !== 'true';
      t.setAttribute('aria-checked', String(on));
      prefs[k] = on;
      if (k === 'grain') document.documentElement.classList.toggle('grain', on);
      savePrefs();
      haptic(6);
      return;
    }
    if (e.target.closest('[data-import]')) { runImport(root); return; }
    if (e.target.closest('[data-export]')) {
      const rows = [['Date', 'Name', 'Year', 'Rating', 'Rewatch', 'Tags', 'Review']].concat(entries().map((x) => { const r = T[x.key] || {}; return [x.date, r.t || x.key, r.y || '', x.rating, x.rewatch ? 'Yes' : '', (x.tags || []).join(', '), x.review || '']; }));
      const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
      a.download = 'intertitle-diary.csv';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      toast('diary.csv is on its way. letterboxd-shaped, too.');
      return;
    }
    if (e.target.closest('[data-reset]')) { resetAll(); toast('fresh start. the seed diary is back.'); }
  });
}

function runImport(root) {
  const imp = $('#imp', root);
  const btn = $('[data-import]', imp), prog = $('.imp-prog', imp), bar = $('.imp-bar i', imp), lbl = $('.imp-l', imp);
  btn.hidden = true; prog.hidden = false;
  const steps = [['diary.csv', '1,284 entries', 24], ['ratings.csv', '1,097 ratings', 46], ['reviews.csv', '212 reviews', 63], ['watchlist.csv', '96 films', 80], ['likes/films.csv', '340 hearts', 100]];
  const per = animOK() ? 520 : 40;
  steps.forEach(([f, what, pc], k) => setTimeout(() => { bar.style.transform = `scaleX(${pc / 100})`; lbl.textContent = `✓ ${f} · ${what}`; }, per * (k + 1)));
  setTimeout(() => { lbl.textContent = '1,284 films, 212 reviews and 96 maybes. (pretend) all moved in.'; toast('import done. well, mocked. but it felt real, right?'); }, per * (steps.length + 1));
}
