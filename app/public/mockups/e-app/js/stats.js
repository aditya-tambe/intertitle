/* STATS / YOUR YEAR: giant numerals, directors as type (sized by rank), decades as a film strip, ratings as
   stacks of punched ticket stubs, genres as stickers, and a year card that reprints in the next pair. */
import { $, $$, esc, IMG, ICON, giant, badge, countUp, fitGiants, PALETTES, paletteVars, prefs, wob, toast, haptic, MONTHS, DAYS, plural, starWords } from './core.js';
import { T } from './tmdb.js';
import { stats, entries } from './data.js';
import { heroArt, dotGiant, twoLines, duoFor, boing, still, IMPORT_HREF, FULL_DAYS } from './lib.js';

export const title = () => 'your year';
const SEEN = 'intertitle.e.seen.stats';
let cardPal = null;
let first = false;

const DIR_SIZES = [52, 40, 32, 28, 24];
const DIR_SIZES_D = [88, 64, 48, 36, 30];
const RATE_LABELS = ['½', '1', '1½', '2', '2½', '3', '3½', '4', '4½', '5'];
const isWide = () => innerWidth > 600;

function numLine(n, word, i) {
  return `<p class="giant numl" data-fit="0.98" data-max="260" style="--i:${i}"><span class="sr-only">${n} ${word}</span><span class="gi" aria-hidden="true"><span class="gl"><span class="ch nl" style="--ci:${i * 3}" data-count="${n}">${n.toLocaleString('en-GB')}</span>&nbsp;<span class="ch nw" style="--ci:${i * 3 + 1}">${word}</span></span></span></p>`;
}
/* best of a list: highest rating, ties to the most recent */
const best = (list) => list.slice().sort((a, b) => b.rating - a.rating || (a.date < b.date ? 1 : -1));
const uniqKeys = (list) => list.filter((e, i, a) => a.findIndex((x) => x.key === e.key) === i);
const decOf = (k) => { const y = +(T[k] || {}).y; return y ? Math.floor(y / 10) * 10 : 0; };

function directorsHTML(s, es) {
  if (!s.dirs.length) {
    return `<div class="st-empty">${giant('auteur theory|pending.', { tag: 'p', fit: 0.96, max: 90 })}
      <p class="st-empty-act"><a class="btn primary" href="${IMPORT_HREF}">bring your letterboxd ↑</a></p></div>`;
  }
  const counts = [...new Set(s.dirs.map((d) => d[1]))].sort((a, b) => b - a);
  return `<ol class="dirs" role="list">${s.dirs.map(([n, c]) => {
    const rk = Math.min(4, counts.indexOf(c));
    const mine = best(es.filter((e) => e.key.startsWith('movie') && ((T[e.key] || {}).dir || [])[0] === n && T[e.key].p));
    const coin = mine[0] ? `<img src="${IMG('w185', T[mine[0].key].p)}" alt="" loading="lazy" decoding="async" crossorigin="anonymous" style="filter:url(#duo)">` : `<span class="coin-i">${esc(n[0].toLowerCase())}</span>`;
    return `<li class="dir r${rk}">
      <span class="shape circ dir-coin" aria-hidden="true">${coin}</span>
      ${giant(twoLines(n.toLowerCase(), 13), { tag: 'span', fit: 0.9, max: DIR_SIZES[rk], maxD: DIR_SIZES_D[rk], cls: 'dir-n' })}
      <span class="kick dir-c"><span class="sr-only">, </span>${plural(c, 'film')}</span>
    </li>`;
  }).join('')}</ol>`;
}

function decadesHTML(s, es) {
  if (!s.decades.length) return '<p class="cap">no decades yet. the archive awaits.</p>';
  const map = new Map(s.decades.map(([d, c]) => [+d, c]));
  const lo = Math.min(...map.keys()), hi = Math.max(...map.keys());
  const max = Math.max(1, ...map.values());
  const frames = [];
  for (let d = lo; d <= hi; d += 10) {
    const c = map.get(d) || 0;
    if (!c) { frames.push(`<div class="dec-f gap" role="listitem" aria-label="${d}s: no films"><span class="dec-img" aria-hidden="true"></span><span class="kick dec-c" aria-hidden="true">nothing. yet.</span></div>`); continue; }
    const top = best(es.filter((e) => decOf(e.key) === d && T[e.key] && T[e.key].p))[0];
    frames.push(`<div class="dec-f" role="listitem" aria-label="${d}s: ${plural(c, 'film')}" style="--r:${(c / max).toFixed(3)}">
      <span class="shape dec-img" aria-hidden="true">${top ? `<img class="duo fade" src="${IMG('w342', T[top.key].p)}" alt="" loading="lazy" decoding="async" crossorigin="anonymous">` : ''}</span>
      <span class="kick dec-c" aria-hidden="true">${d}s · ${c}</span>
    </div>`);
  }
  return `<div class="dec-strip" tabindex="0" aria-label="Decades, scroll sideways"><div class="dec-track" role="list">${frames.join('')}</div></div>`;
}

function ratingsHTML(s) {
  const max = Math.max(1, ...s.ratings);
  let j = 0;
  return `<div class="rh${first ? ' first' : ''}">
    <div class="rh-cols">${s.ratings.map((c, i) => {
      const n = c ? Math.max(1, Math.round((c / max) * 12)) : 0;
      const stubs = Array.from({ length: n }, (_, k) => `<i style="--j:${k};--c:${i}"${k === n - 1 ? ' class="top"' : ''}></i>`).join('');
      j += n;
      return `<div class="rh-col" role="img" aria-label="${starWords((i + 1) / 2)}: ${c ? `${c} ${c === 1 ? 'film' : 'films'}` : 'none'}">
        ${c ? `<span class="kick rh-n">${c}</span>` : ''}
        <span class="rh-stack">${n ? stubs : '<span class="rh-zero"></span>'}</span>
        <span class="rh-l">${RATE_LABELS[i]}</span>
      </div>`;
    }).join('')}</div>
    <span class="rh-unit" aria-hidden="true">★</span>
  </div>`;
}

/* the year card face: everything that reprints */
function cardFace(s, es, n) {
  const four = uniqKeys(best(es.filter((e) => e.rating && T[e.key] && T[e.key].p))).slice(0, 4);
  const duo = duoFor(n);
  const [d0, d1] = s.dirs;
  const dirLine = d0 && d0[1] >= 3 && d0[1] > (d1 ? d1[1] : 0) ? `mostly ${d0[0].toLowerCase()}.` : 'all over the map.';
  const wmax = Math.max(...s.wd);
  const wi = s.wd.indexOf(wmax);
  const dayLine = wmax >= 3 && s.count && wmax / s.count >= 0.3 ? ` mostly ${FULL_DAYS[wi]}s.` : '';
  return `<span class="yc-mark">Intertitle</span>
    <span class="disp yc-y">${s.year}.</span>
    <div class="yc-art" aria-hidden="true"><span class="yc-fan">${four.map((e, i) => `<span class="shape yc-p" style="--k:${i}"><img src="${IMG('w342', T[e.key].p)}" alt="" decoding="async" crossorigin="anonymous" style="filter:url(#${duo})"></span>`).join('')}</span></div>
    <p class="disp yc-n">${s.count} <i class="yc-logs">${s.count === 1 ? 'log.' : 'logs.'}</i></p>
    <p class="disp yc-line">${esc(dirLine + dayLine)}</p>
    <p class="yc-l meta">${s.hours} hours · ${s.likes} loved · 0 regrets</p>`;
}

export function render(p, ctx = {}) {
  try { first = ctx && ctx.firstVisit != null ? !!ctx.firstVisit : !sessionStorage.getItem(SEEN); } catch (_) { first = false; }
  if (still()) first = false;
  const now = new Date();
  const s = stats(now.getFullYear());
  const es = entries().filter((e) => e.date.startsWith(String(s.year)));
  const maxG = Math.max(1, ...s.genres.map((g) => g[1]));
  const bestDay = s.wd.indexOf(Math.max(...s.wd));
  const avgQuip = s.avg >= 4 ? 'generous. we love that for you.' : s.avg >= 3 ? 'a fair and balanced critic.' : s.avg ? 'harsh. the films are scared of you.' : 'no ratings yet. keeping your cards close.';
  const cp = cardPal ?? prefs.palette;
  const busiest = s.months.indexOf(Math.max(...s.months));
  const topFilm = best(es.filter((e) => e.key.startsWith('movie') && e.rating && T[e.key] && T[e.key].p))[0];
  const art = topFilm ? heroArt([IMG('w342', T[topFilm.key].p)], { shape: 'circle', w: '260px', wD: '260px', cls: 'st-art' }) : '';
  const yearBadge = badge(`${s.year} ✶ a very good year ✶ `, { cls: 'alt st-badge' });
  const old = s.decades.filter(([d]) => +d < 1980).reduce((a, [, c]) => a + c, 0);

  return `
  <section class="blk dark stats-hero${art ? ' has-art' : ''}">
    <header class="topbar"><span class="wordmark">Intertitle</span><span class="tb-r">
      <button class="ibtn" type="button" data-open-search aria-label="Search">${ICON.search}</button>
      <a class="ibtn" href="#/settings" aria-label="Make it yours">${ICON.palette}</a></span></header>
    <p class="kick rise" style="--i:0">${s.year} so far · up to ${now.getDate()} ${MONTHS[now.getMonth()]}</p>
    ${dotGiant('your year.', { fit: isWide() ? 0.8 : 0.74, max: 260, cls: 'st-yr' }, yearBadge)}
    <div class="nums">
      ${numLine(s.count, s.count === 1 ? 'log.' : 'logs.', 0)}
      ${numLine(s.hours, 'hours.', 1)}
      ${numLine(0, 'regrets.', 2)}
    </div>
    <p class="cap rise st-cap" style="--i:3">${s.count ? `${plural(s.films, 'film')} and ${plural(s.shows, 'show')}. ${s.likes} loved. ${s.fives} five-stars, which is a lot of five-stars.<br>busiest month: ${MONTHS[busiest]}. you mostly watch on ${['sun', 'mon', 'tues', 'wednes', 'thurs', 'fri', 'satur'][bestDay]}days.` : 'a blank year. the best kind of potential.'}</p>
    ${art}
  </section>

  <div class="st-pair">
    <section class="blk light st-dirs" aria-labelledby="sd-h">
      <h2 class="disp sec-t" id="sd-h">top directors.</h2>
      ${directorsHTML(s, es)}
      ${s.dirs[0] ? `<p class="cap">${esc(s.dirs[0][0].toLowerCase())} is basically your roommate now.</p>` : ''}
    </section>
    <section class="blk dark st-dec" aria-labelledby="sdc-h">
      <h2 class="disp sec-t" id="sdc-h">decades.</h2>
      ${decadesHTML(s, es)}
      <p class="cap">${s.decades.length ? (old ? `${old} from before 1980. your film-school phase is going great.` : 'all recent stuff. the classics are waiting.') : ''}</p>
    </section>
  </div>

  <section class="blk light st-genres" aria-labelledby="sg-h">
    <h2 class="disp sec-t" id="sg-h">genres.</h2>
    ${s.genres.length ? `<div class="stickers" role="list">${s.genres.map(([g, c], i) => `<span class="sticker sk-${i % 4}" role="listitem" aria-label="${esc(g)}, ${plural(c, 'film')}" style="--s:${(0.55 + 0.45 * (c / maxG)).toFixed(3)};--r:${wob(i * 13 + 5, 9).toFixed(1)}deg;--i:${i}"><b class="disp" aria-hidden="true">${esc(g)}</b><span class="meta" aria-hidden="true">${c}</span></span>`).join('')}</div>` : '<p class="cap">no genres yet. everything is possible.</p>'}
  </section>

  <div class="st-pair">
    <section class="blk dark st-rate" aria-labelledby="sr-h">
      <h2 class="disp sec-t" id="sr-h">how you rate.</h2>
      ${ratingsHTML(s)}
      <p class="cap">${s.avg ? `average ${s.avg.toFixed(1)}. ` : ''}${avgQuip}</p>
    </section>
    <section class="blk light st-card-blk" aria-labelledby="sc-h">
      <h2 class="disp sec-t" id="sc-h">your year card.</h2>
      <div class="yc-wrap">
        <figure class="yearcard dark" id="yearcard" data-pal="${cp}" style="${paletteVars(cp)}" aria-label="Year card: ${s.count} logs in ${s.year}">
          <div class="yc-inner grainy">${cardFace(s, es, cp)}</div>
          ${badge('my year in film ✶ my year in film ✶ ', { cls: 'alt yc-badge' })}
        </figure>
      </div>
      <div class="yc-act">
        <button class="btn primary" type="button" data-share>share it ${ICON.arrow}</button>
        <button class="sticker stk yc-re" type="button" data-reprint aria-label="reprint the card. now ${esc(PALETTES[cp].name)}, next ${esc(PALETTES[(cp + 1) % PALETTES.length].name)}">reprint ↻</button>
      </div>
    </section>
  </div>`;
}

function reprint(root, btn) {
  const card = $('#yearcard', root);
  const inner = card && $('.yc-inner', card);
  if (!inner) return;
  const cur = cardPal ?? prefs.palette;
  const n = (cur + 1) % PALETTES.length;
  cardPal = n;
  const s = stats(new Date().getFullYear());
  const es = entries().filter((e) => e.date.startsWith(String(s.year)));
  const land = () => {
    card.dataset.pal = String(n);
    card.setAttribute('style', paletteVars(n));
    inner.innerHTML = cardFace(s, es, n);
    btn.setAttribute('aria-label', `reprint the card. now ${PALETTES[n].name}, next ${PALETTES[(n + 1) % PALETTES.length].name}`);
  };
  $$('.yc-clone', card).forEach((c) => c.remove());
  if (still()) { land(); return; }
  const clone = inner.cloneNode(false);
  clone.className = 'yc-inner grainy yc-clone dark';
  clone.setAttribute('style', paletteVars(n));
  clone.innerHTML = cardFace(s, es, n);
  card.insertBefore(clone, inner.nextSibling);
  const cb = card.getBoundingClientRect(), bb = btn.getBoundingClientRect();
  // the card is tilted a touch; the wipe origin is close enough in its own box
  const bx = Math.round(bb.left + bb.width / 2 - cb.left), by = Math.round(bb.top + bb.height / 2 - cb.top);
  const a = clone.animate([{ clipPath: `circle(0px at ${bx}px ${by}px)` }, { clipPath: `circle(150% at ${bx}px ${by}px)` }], { duration: 520, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'forwards' });
  let done = false;
  const fin = () => { if (done) return; done = true; land(); clone.remove(); };
  a.finished.then(fin, fin);
  setTimeout(fin, 900);
}

export function mount(root) {
  if (first) {
    countUp(root);
    try { sessionStorage.setItem(SEEN, '1'); } catch (_) { /* private mode */ }
  }
  root.addEventListener('click', async (e) => {
    const rb = e.target.closest('[data-reprint]');
    if (rb) { reprint(root, rb); boing(rb); haptic(8); return; }
    if (e.target.closest('[data-share]')) {
      const s = stats();
      const text = `${s.year} in film: ${s.count} logs, ${s.hours} hours, 0 regrets. (intertitle)`;
      try {
        if (navigator.share) { await navigator.share({ title: 'my year in film', text }); return; }
        await navigator.clipboard.writeText(text);
        toast('copied. paste it somewhere smug.');
      } catch (_) { toast('sharing is shy right now. screenshot it, like the old days.'); }
    }
  });
}
export function resize(root) {
  const g = $('.st-yr', root);
  if (g) g.dataset.fit = isWide() ? '0.8' : '0.74';
  fitGiants(root);
}
