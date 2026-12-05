/* TODAY: giant date with tonight's pick printed under it, last night's stub, the "tonight?" deck
   (right = tonight, left = nah, ↑ = seen it), this week's film strip, "because you loved", the year so far. */
import { $, $$, esc, IMG, ICON, giant, badge, starsSVG, starWords, fmtRuntime, fmtDay, MONTHS, DAYS, daysAgo, parseD, wob, animOK, SPRING, SOFT, haptic, announce, toast, settleImages, clamp, plural } from './core.js';
import { T, SNAP, full } from './tmdb.js';
import { entries, entriesFor, watchlist, onWatch, monthCount, stats, tonight, setTonight, restoreTonight, shuffleTonight, loggedSince, filmDay, filmDayShift, filmDayStart, nightWord } from './data.js';
import { posterCard, marksSVG, carButtons, filmHref } from './ui.js';

let queue = null;            // deck order for this session
const gone = [];             // committed cards, newest last: { key, dir: 'l' | 'r' | 'u', prev?, wasOn? }
let live = false;            // you asked to keep swiping after picking tonight
let busy = false;            // a card is mid-flight to the stub
let deckEl = null, rootEl = null, ro = null;
let justSettled = null, justShuffled = false, justUndone = null;

export const title = () => 'today';

const openOv = (p) => { if (window.__intertitle && window.__intertitle.openOverlay) window.__intertitle.openOverlay(p); else location.hash = `#${p}`; };
const tonightKey = () => (tonight() || {}).key;
const pinnedToday = (t) => !!(t && t.pinned && t.date === filmDay());
const doneTonight = (k) => loggedSince(filmDayStart()).some((e) => e.key === k);
function metaFor(r) {
  const len = r.type === 'tv' ? (r.seasons ? plural(r.seasons, 'season') : 'series') : fmtRuntime(r.rt);
  return [r.y, len, r.dir && r.dir[0]].filter(Boolean).join(' · ');
}
function tonightQuip(k) {
  const w = watchlist().find((x) => x.key === k);
  const d = w ? Math.max(1, daysAgo(w.added)) : 0;
  const r = T[k] || {};
  if (!w) return 'fresh off the deck. bold choice. we respect it.';
  const quips = [
    `on your watchlist for ${d} days. it's not getting any younger.`,
    `added ${d} days ago. it has been very patient with you.`,
    `${fmtRuntime(r.rt) || 'a couple of hours'}. you've scrolled for longer than that today.`,
    `you said "next weekend" ${Math.max(2, Math.round(d / 7))} weekends ago.`,
  ];
  return quips[((r.id || 0) + parseD(filmDay()).getDate()) % quips.length];
}
function heroQuip() {
  const es = entries();
  const lo = filmDayShift(6), hi = filmDay(), ln = filmDayShift(1);
  const weekN = es.filter((e) => e.date >= lo && e.date <= hi).length;
  const lastN = es.filter((e) => e.date === ln).length;
  if (loggedSince(filmDayStart()).length) return `${weekN} this week. one fresh off the reel.`;
  if (weekN && lastN) return `${weekN} this week. ${lastN} last night. pacing yourself. respect.`;
  if (weekN) return `${weekN} this week. ${nightWord()}'s looking free.`;
  return 'quiet week. the films can wait. barely.';
}
function buildQueue() {
  const tk = tonightKey();
  const seen = new Set(entries().map((e) => e.key));
  const wl = watchlist().map((w) => w.key).filter((k) => k !== tk);
  const tr = SNAP.trending.filter((k) => !seen.has(k) && T[k] && T[k].p).slice(0, 8);
  const out = [];
  // two from the watchlist, one wildcard from what's trending
  while (wl.length || tr.length) { for (const k of [wl.shift(), wl.shift(), tr.shift()]) if (k && !out.includes(k)) out.push(k); }
  return out.filter((k) => T[k] && !entriesFor(k).length && k !== tk);
}

/* ---------------- hero ---------------- */
function pickCapHTML(t) {
  const k = t.key, r = T[k] || { t: '…' };
  return `<p class="kick">tonight's pick</p>
    <h2 class="disp h3 th-title" id="tn-t">${esc(r.t)}.</h2>
    <p class="meta">${esc(metaFor(r))}</p>
    <p class="cap th-quip">${esc(tonightQuip(k))}</p>
    ${doneTonight(k) ? '<p class="cap th-done">done and dusted. ✶</p>' : `<button class="btn primary sm" type="button" data-open-log="${k}">watched it? log it ${ICON.check}</button>`}`;
}
const archImg = (k) => { const r = T[k] || {}; return `<img class="duo fade" src="${IMG('w780', r.b || r.p)}" alt="Screen-printed poster for ${esc(r.t || 'tonight\'s pick')}" crossorigin="anonymous">`; };
function pickHTML(t) {
  if (!t) {
    return `<div class="th-pick th-none">
      <div class="th-archwrap"><div class="th-arch arch th-empty">
        <p class="disp h3">nothing on the list.</p>
        <p class="cap">add a few and i'll pick one each night.</p>
        <a class="btn sm th-find" href="#/search" data-open-search>find something <span class="arr" aria-hidden="true">→</span></a>
      </div></div>
    </div>`;
  }
  return `<div class="th-pick" data-key="${t.key}">
    <div class="th-archwrap">
      <a class="th-arch shape arch" href="${filmHref(t.key)}">${archImg(t.key)}</a>
      ${badge("tonight's pick ✶ tonight's pick ✶ ", { cls: 'alt th-badge' })}
    </div>
    <button class="ibtn th-shuffle" type="button" id="tn-shuffle" aria-label="Pick something else">${ICON.shuffle}</button>
    <div class="th-cap" id="th-cap">${pickCapHTML(t)}</div>
  </div>`;
}
function stubHTML() {
  const e = loggedSince(filmDayStart())[0];
  if (!e) return '';
  const r = T[e.key] || { t: 'something' };
  const label = e.date === filmDay() ? `${nightWord()}.` : e.date === filmDayShift(1) ? 'last night.' : 'just logged.';
  return `<div class="th-stub">
    <span class="shape ts-img">${r.p ? `<img class="duo fade" src="${IMG('w185', r.p)}" alt="" crossorigin="anonymous">` : ''}</span>
    <a class="ts-main" href="${filmHref(e.key)}"><span class="kick">${label}</span><span class="disp ts-t">${esc(r.t)}.</span><span class="ts-s">${starsSVG(e.rating)}${marksSVG(e.liked, e.rewatch)}</span></a>
    <a class="ibtn ts-edit" href="#/log/edit/${e.uid}" data-edit="${e.uid}" aria-label="Edit this log">${ICON.pencil}</a>
  </div>`;
}

/* ---------------- deck block ---------------- */
function deckStubInner(k) {
  const r = T[k] || {};
  return `<span class="shape ds-img">${r.p ? `<img class="duo fade" src="${IMG('w185', r.p)}" alt="" crossorigin="anonymous">` : ''}</span>
    <a class="ds-txt" href="${filmHref(k)}"><span class="disp ds-t">${esc(r.t)}.</span><span class="meta">${esc(metaFor(r))}</span></a>
    <span class="ds-stk" aria-hidden="true">tonight ✶</span>`;
}
const doneHTML = () => `<div class="deck-done"><p class="disp h3">sorted. enjoy.</p><p class="cap">or keep swiping if you're feeling fickle.</p><button class="btn ghost sm" type="button" data-deck="more">keep swiping</button></div>`;
function deckCard(k, pos) {
  const r = T[k] || {};
  const who = (r.dir && r.dir[0]) || (r.type === 'tv' ? 'series' : '');
  return `<div class="dcard${pos === 1 ? ' pos1' : ''}" data-key="${k}" style="--pos:${pos};--w:${wob(r.id || 1, 4).toFixed(2)}deg" aria-hidden="${pos ? 'true' : 'false'}">
    <div class="dc-art shape"><img class="duo fade" src="${IMG('w500', r.p)}" alt="" crossorigin="anonymous" draggable="false"></div>
    <div class="dc-band"><p class="disp h4">${esc(r.t)}</p><p class="meta">${esc([r.y, who].filter(Boolean).join(' · '))}</p></div>
    <span class="stamp yes" aria-hidden="true">tonight!</span><span class="stamp no" aria-hidden="true">nah</span><span class="stamp seen" aria-hidden="true">seen it</span>
  </div>`;
}
function deckHTML(t) {
  const pinned = pinnedToday(t);
  const settled = pinned && !live;
  return `<section class="blk dark deck-blk" aria-labelledby="deck-h">
    <div class="deck-grid">
      <div class="deck-copy">
        ${giant(pinned ? 'tonight.' : 'tonight?', { tag: 'h2', fit: 0.98, max: 230, id: 'deck-h' })}
        <div class="deck-stub" id="deck-stub"${pinned ? ` data-key="${t.key}"` : ' hidden'}>${pinned ? deckStubInner(t.key) : ''}</div>
        <p class="cap deck-help">swipe right for tonight, left for nah.<br>seen it already? hit ↑.<span class="dk-only"> ← → ↑ work too.</span></p>
      </div>
      <div class="deck-wrap">
        <div class="deck${settled ? ' settled' : ''}" id="deck" tabindex="0" role="group" aria-roledescription="card stack" aria-label="Tonight suggestions">${settled ? doneHTML() : ''}</div>
        <div class="deck-act">
          <button class="ibtn big" type="button" data-deck="skip" aria-label="Not tonight"${settled ? ' disabled' : ''}>${ICON.x}</button>
          <button class="ibtn" type="button" data-deck="undo" aria-label="Undo last swipe">${ICON.undo}</button>
          <button class="btn ghost sm dk-seen" type="button" data-deck="seen" aria-label="Seen it — log it"${settled ? ' disabled' : ''}><span aria-hidden="true">↑</span> seen it</button>
          <button class="ibtn big fill" type="button" data-deck="tonight" aria-label="Tonight"${settled ? ' disabled' : ''}>${ICON.check}</button>
        </div>
      </div>
    </div>
  </section>`;
}

/* ---------------- render ---------------- */
export function render() {
  const now = new Date();
  const m = now.getMonth(), y = now.getFullYear();
  const c = monthCount(y, m);
  const pm = (m + 11) % 12, py = m ? y : y - 1;
  const p = monthCount(py, pm);
  const t = tonight();
  if (!queue) queue = buildQueue();

  const all = entries();
  const recent = all.slice(0, 9);
  const weekN = all.filter((e) => e.date >= filmDayShift(6) && e.date <= filmDay()).length;
  const loved = all.find((e) => e.rating >= 5 && e.liked && T[e.key] && (T[e.key].rec || []).length) || all[0];
  const lovedT = loved ? T[loved.key] : null;
  const st = stats(y);
  const firstFrame = `<div role="listitem" class="fr-firstw"><button type="button" class="frame fr-first" data-open-log><span class="fr-img fr-dash" aria-hidden="true">${ICON.plus}</span><span class="fr-t">your first log lands here.</span></button></div>`;

  return `<div class="today-flow">
  <section class="blk light today-hero">
    <header class="topbar"><span class="wordmark">Intertitle</span><span class="tb-r">
      <button class="ibtn" type="button" data-open-search aria-label="Search (pull down, / or ⌘K)">${ICON.search}</button>
      <a class="ibtn" href="#/settings" aria-label="Make it yours: colours and settings">${ICON.palette}</a></span></header>
    <div class="th-grid">
      <div class="th-type">
        <p class="kick rise th-date" style="--i:0">${now.toLocaleDateString('en-GB', { weekday: 'long' }).toLowerCase()} · ${now.getDate()} ${MONTHS[m]} · week ${weekNo(now)}</p>
        ${giant('today.', { fit: 0.98, max: 300, maxD: 380, cls: 'knock' })}
        <div class="th-rest">
          <p class="disp th-big rise" style="--i:1" id="th-quip">${esc(heroQuip())}</p>
          <p class="cap rise" style="--i:2">${c} so far in ${MONTHS[m]}. ${p} in ${MONTHS[pm]}.</p>
          ${stubHTML()}
        </div>
      </div>
      ${pickHTML(t)}
    </div>
  </section>

  ${deckHTML(t)}

  <section class="blk light week-blk car-host" aria-labelledby="wk-h">
    <div class="sec-head"><h2 class="disp" id="wk-h">this week.</h2>${recent.length ? carButtons('this week') : ''}</div>
    <p class="cap">${weekN ? `${weekN} logged in the last seven days. a healthy habit, medically speaking.` : 'quiet week. the films can wait. (they cannot.)'}</p>
    <div class="car">
      <div class="car-track strip" role="list" aria-label="Recent logs">
        ${!recent.length || !weekN ? firstFrame : ''}
        ${recent.map((e) => {
          const r = T[e.key] || {};
          const d = parseD(e.date);
          return `<a role="listitem" class="frame" href="${filmHref(e.key)}" data-key="${e.key}" aria-label="${esc(r.t)}, ${fmtDay(e.date)}, ${starWords(e.rating)}">
            <span class="fr-img shape"><img class="duo fade" src="${IMG('w780', r.b || r.p)}" alt="" loading="lazy" crossorigin="anonymous"></span>
            <span class="fr-cap"><b>${DAYS[d.getDay()]} ${d.getDate()}</b>${starsSVG(e.rating)}${marksSVG(e.liked, e.rewatch)}</span>
            <span class="fr-t">${esc(r.t)}</span>
          </a>`;
        }).join('')}
      </div>
    </div>
  </section>

  ${lovedT ? `<section class="blk dark loved-blk car-host" aria-labelledby="lv-h">
    <div class="sec-head"><h2 class="disp" id="lv-h"><span class="kick">because you loved</span> <span class="disp">${esc(lovedT.t.toLowerCase())}.</span></h2>${carButtons('recommendations')}</div>
    <div class="car"><div class="car-track" role="list" aria-label="More like ${esc(lovedT.t)}" id="loved-row">
      ${(lovedT.rec || []).slice(0, 10).map((k) => `<div role="listitem">${posterCard(k, { sub: T[k] && T[k].y })}</div>`).join('')}
    </div></div>
  </section>` : ''}

  <section class="blk light yr-blk">
    <a class="yr-link" href="#/stats">
      <span class="disp yr-n"><b>${st.count}</b> logs. <b>${st.hours}</b> hours. <b>0</b> regrets.</span>
      <span class="btn primary sm">your year so far <span class="arr" aria-hidden="true">→</span></span>
    </a>
  </section>
  </div>`;
}
function weekNo(d) { const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); const day = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - day); const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1)); return Math.ceil(((t - y0) / 864e5 + 1) / 7); }

/* ---------------- patch: 'tonight' changes update in place so the deck's flight isn't clobbered ---------------- */
export function patch(root, c) {
  if (!c || c.type !== 'tonight') return false;
  const t = tonight();
  const pick = $('.th-pick', root);
  if (!t || !pick || pick.classList.contains('th-none')) return false;
  const wrap = $('.th-archwrap', pick);
  const wasOut = wrap.getAnimations().length > 0;
  if (wasOut && pick.dataset.key === t.key) {
    wrap.getAnimations().forEach((x) => x.cancel());
    if (animOK()) wrap.animate([{ transform: 'rotate(3deg) scale(.94)', opacity: 0.3 }, { transform: 'rotate(3deg)', opacity: 1 }], { duration: 520, easing: SPRING });
  }
  if (pick.dataset.key !== t.key) {
    pick.dataset.key = t.key;
    const a = $('.th-arch', pick);
    const olds = $$('img', a);
    a.href = filmHref(t.key);
    a.insertAdjacentHTML('beforeend', archImg(t.key));
    const img = a.lastElementChild;
    settleImages(a);
    wrap.getAnimations().forEach((x) => x.cancel());
    // whatever happens to the fade (hidden panes pause animations), the old print never lingers
    setTimeout(() => { img.classList.add('ok'); olds.forEach((o) => o.remove()); }, 900);
    if (animOK()) {
      const show = () => {
        img.classList.add('ok');
        img.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 240, easing: 'ease-out' }).finished.then(() => olds.forEach((o) => o.remove()), () => olds.forEach((o) => o.remove()));
      };
      if (img.decode) img.decode().then(show, show); else show();
      wrap.animate([{ transform: 'rotate(3deg) scale(.94)', opacity: 0.3 }, { transform: 'rotate(3deg)', opacity: 1 }], { duration: 520, easing: SPRING });
    } else olds.forEach((o) => o.remove());
  }
  const cap = $('#th-cap', root);
  if (cap) cap.innerHTML = pickCapHTML(t);
  const q = $('#th-quip', root);
  if (q) q.textContent = heroQuip();
  // the deck's stub follows a pick made elsewhere (the hero's shuffle), unless a card is landing in it right now
  const stub = $('#deck-stub', root);
  if (stub && !busy && !justSettled && !justUndone && pinnedToday(t)) {
    // a pick made elsewhere (the hero's shuffle) settles the deck too, minus the flight
    if (!live && deckEl && !deckEl.classList.contains('settled')) playSettle(root, t.key);
    else if (!stub.hidden && stub.dataset.key !== t.key) fillStub(stub, t.key, true);
  }
  return true;
}

/* ---------------- deck ---------------- */
const topCard = () => (deckEl ? $$('.dcard', deckEl).find((el) => !el.classList.contains('flying') && el.style.getPropertyValue('--pos') === '0') : null);
function renderDeck(incoming) {
  if (!deckEl) return;
  const tk = tonightKey();
  queue = queue.filter((k) => T[k] && !entriesFor(k).length && k !== tk);
  const top = queue.slice(0, 3);
  const existing = new Map($$('.dcard', deckEl).filter((el) => !el.classList.contains('flying')).map((el) => [el.dataset.key, el]));
  if (!top.length) {
    existing.forEach((el) => el.remove());
    if (!$('.deck-empty', deckEl)) {
      const fresh = buildQueue().length;
      deckEl.insertAdjacentHTML('afterbegin', `<div class="deck-empty"><p class="disp h3">that's the lot.</p><p class="cap">you've seen or sorted the lot. go outside? or…</p>${fresh
        ? `<button class="btn primary sm" type="button" data-deck="reshuffle">reshuffle ${ICON.shuffle}</button>`
        : '<a class="btn primary sm" href="#/search" data-open-search>find something <span class="arr" aria-hidden="true">→</span></a>'}</div>`);
    }
    deckEl.setAttribute('aria-label', "Tonight suggestions: that's the lot.");
    return;
  }
  $$('.deck-empty', deckEl).forEach((x) => x.remove());
  const keep = new Set(top);
  existing.forEach((el, k) => { if (!keep.has(k)) el.remove(); });
  top.forEach((k, pos) => {
    let el = existing.get(k);
    if (!el) {
      const tmp = document.createElement('div');
      tmp.innerHTML = deckCard(k, pos);
      el = tmp.firstElementChild;
      const done = $('.deck-done', deckEl);
      if (done) deckEl.insertBefore(el, done); else deckEl.append(el);
      settleImages(el);
      if (incoming && k === incoming.key && animOK()) {
        const from = incoming.dir === 'u' ? 'translate(0, -110%) rotate(-6deg)' : incoming.dir === 'r' ? 'translate(60%, -60%) scale(.4) rotate(-6deg)' : 'translate(-130%, -30px) rotate(-26deg)';
        el.animate([{ transform: from, opacity: 0.4 }, { transform: `translate(0,0) rotate(${el.style.getPropertyValue('--w')})`, opacity: 1 }], { duration: 620, easing: SPRING });
      }
    }
    el.style.setProperty('--pos', pos);
    el.classList.toggle('pos1', pos === 1);
    el.setAttribute('aria-hidden', pos ? 'true' : 'false');
    el.style.zIndex = String(10 - pos);
  });
  const order = top.map((k) => $(`.dcard[data-key="${CSS.escape(k)}"]:not(.flying)`, deckEl)).filter(Boolean);
  const done = $('.deck-done', deckEl);
  order.forEach((el) => deckEl.insertBefore(el, done || null));
  const r0 = T[top[0]] || {};
  deckEl.setAttribute('aria-label', deckEl.classList.contains('settled')
    ? `Tonight is sorted: ${T[tk] ? T[tk].t : ''}.`
    : `Tonight suggestions: ${r0.t || ''}. Right arrow for tonight, left to skip, up if you've seen it.`);
}
function setSettled(on) {
  if (!deckEl) return;
  deckEl.classList.toggle('settled', on);
  let d = $('.deck-done', deckEl);
  if (on && !d) { deckEl.insertAdjacentHTML('beforeend', doneHTML()); d = deckEl.lastElementChild; }
  if (!on && d) d.remove();
  const btns = $$('[data-deck="skip"], [data-deck="tonight"], [data-deck="seen"]', rootEl);
  const lost = btns.includes(document.activeElement) && on;
  btns.forEach((b) => { b.disabled = on; });
  if (lost) { const more = $('[data-deck="more"]', deckEl); if (more) more.focus({ preventScroll: true }); }
  renderDeck();
}
function fillStub(stub, k, fade) {
  const swap = () => { stub.innerHTML = deckStubInner(k); stub.dataset.key = k; settleImages(stub); };
  if (fade && animOK() && !stub.hidden && stub.childElementCount) {
    stub.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 100, easing: 'ease-in' }).finished.then(() => { swap(); stub.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 100, easing: 'ease-out' }); }, swap);
  } else swap();
}
function setHeading(root, mark) {
  const h = $('#deck-h', root);
  if (!h) return null;
  const last = $$('.ch', h).pop();
  if (last && last.textContent !== mark) last.textContent = mark;
  const sr = $('.sr-only', h);
  if (sr) sr.textContent = `tonight${mark}`;
  return last;
}
/* the payoff once tonight is set: sticker stamps the stub, '?' becomes '.', the deck settles */
function playSettle(root, k) {
  const stub = $('#deck-stub', root);
  if (!stub) return;
  if (stub.dataset.key !== k) fillStub(stub, k, true);
  stub.hidden = false;
  stub.classList.remove('landing');
  const last = setHeading(root, '.');
  live = false;
  setSettled(true);
  haptic([10, 30, 16]);
  if (!animOK()) return;
  const stk = $('.ds-stk', stub);
  if (stk) stk.animate([{ transform: 'scale(1.6) rotate(-14deg)', opacity: 0 }, { transform: 'scale(1) rotate(-6deg)', opacity: 1 }], { duration: 380, easing: SPRING });
  if (last) last.animate([{ transform: 'translateY(.5em) rotate(-10deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 520, easing: SPRING });
  const d = $('.deck-done', deckEl);
  if (d) d.animate([{ transform: 'translateY(14px) scale(.96)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 420, delay: 120, easing: SOFT, fill: 'backwards' });
}
function leaveSettled(root) {
  const t = tonight();
  const stub = $('#deck-stub', root);
  if (pinnedToday(t)) { setHeading(root, '.'); if (stub) { if (stub.dataset.key !== t.key) fillStub(stub, t.key, true); stub.hidden = false; } }
  else { setHeading(root, '?'); if (stub) { stub.hidden = true; stub.innerHTML = ''; delete stub.dataset.key; } }
  setSettled(false);
}

/* button / key commits lean first, so you can see which way it's going */
function act(dir, src = {}) {
  if (!deckEl || busy || deckEl.classList.contains('settled')) return;
  const el = topCard();
  if (!el || !queue[0]) return;
  if (src.lean && animOK()) {
    el.classList.add(dir === 'r' ? 'lean-r' : dir === 'l' ? 'lean-l' : 'lean-u');
    const w = el.style.getPropertyValue('--w') || '0deg';
    const to = dir === 'u' ? `translateY(-10px) rotate(${w})` : `translateX(${dir === 'r' ? 12 : -12}px) rotate(calc(${w} + ${dir === 'r' ? 6 : -6}deg))`;
    el.animate([{ transform: `rotate(${w})` }, { transform: to }], { duration: 90, easing: 'ease-out', fill: 'forwards' });
    busy = true;
    setTimeout(() => { busy = false; commit(dir, el, src); }, 90);
  } else commit(dir, el, src);
}
function commit(dir, el, v = {}) {
  const k = queue[0];
  if (!k || !el.isConnected) return;
  const r = T[k] || { t: 'that' };
  const cur = getComputedStyle(el).transform;
  el.style.transform = '';
  el.getAnimations().forEach((a) => a.cancel());
  resetP();
  queue.shift();
  if (dir === 'l') {
    queue.push(k);
    gone.push({ key: k, dir: 'l' });
    haptic(8);
    announce(`not tonight: ${r.t}`);
    throwLeft(el, cur, v);
    renderDeck();
  } else if (dir === 'u') {
    gone.push({ key: k, dir: 'u' });
    haptic(8);
    announce(`seen it: ${r.t}. log it.`);
    const go = () => openOv(`/log/${k.replace(':', '/')}`);
    if (animOK()) {
      el.classList.add('flying');
      el.animate([{ transform: cur, opacity: 1 }, { transform: `translateY(-110%) rotate(${el.style.getPropertyValue('--w') || '0deg'})`, opacity: 0 }], { duration: 300, easing: 'ease-in', fill: 'forwards' });
      setTimeout(() => { el.remove(); go(); }, 300);
    } else { el.remove(); go(); }
    renderDeck();
  } else flyToStub(el, k, cur);
}
function throwLeft(el, cur, v) {
  if (!animOK()) { el.remove(); return; }
  el.classList.add('flying');
  const vx = Math.abs(v.vx || 0), vy = v.vy || 0, dx = v.dx || 0, dy = v.dy || 0;
  const endX = -Math.max(innerWidth, 600) * 1.15;
  const endY = clamp(dy * 0.35 + vy * 200, -240, 240);
  const rot = -clamp(Math.max(vx, 0.8) * 12, 10, 24);
  const dur = clamp(Math.abs(endX - dx) / Math.max(vx, 0.9), 220, 480);
  el.animate([{ transform: cur === 'none' ? 'none' : cur }, { transform: `translate(${endX}px, ${endY}px) rotate(${rot}deg)` }], { duration: dur, easing: 'cubic-bezier(.25,.6,.4,1)', fill: 'forwards' });
  setTimeout(() => el.remove(), dur + 40);
}
/* 'tonight': the card files itself into the ticket stub under the heading (FLIP across the layout) */
function flyToStub(el, k, cur) {
  const root = rootEl;
  const stub = $('#deck-stub', root);
  const wasOn = onWatch(k);
  const g = { key: k, dir: 'r', wasOn, prev: null };
  const land = () => {
    busy = false;
    justSettled = k;
    g.prev = setTonight(k, { add: true });       // with no patch hook the page rebuilds here; mount() replays the payoff
    gone.push(g);
    if (justSettled) { justSettled = null; playSettle(rootEl, k); }
    const t = (T[k] || { t: 'that' }).t.toLowerCase();
    toast(wasOn ? `tonight: ${t}. popcorn's on you.` : `+ want & tonight: ${t}`, { undo: () => undo(g), speak: `tonight: ${t}` });
  };
  if (!animOK() || !stub) {
    el.remove();
    if (stub) { fillStub(stub, k, false); stub.hidden = false; }
    renderDeck();
    land();
    return;
  }
  busy = true;
  const deckR = deckEl.getBoundingClientRect();
  // a fixed-position flyer, so the stub arriving above the deck can't shove it mid-flight
  const fly = el.cloneNode(true);
  fly.classList.add('dc-fly', 'lean-r');
  fly.classList.remove('dragging', 'pos1');
  Object.assign(fly.style, { position: 'fixed', left: `${deckR.left}px`, top: `${deckR.top}px`, width: `${deckR.width}px`, height: `${deckR.height}px`, transform: cur, transition: 'none', zIndex: 70, margin: 0 });
  document.body.append(fly);
  el.remove();
  renderDeck();
  const wrap = $('.deck-wrap', root);
  const w0 = wrap.getBoundingClientRect().top;
  const wasHidden = stub.hidden;
  if (wasHidden) { fillStub(stub, k, false); stub.classList.add('landing'); stub.hidden = false; }
  const w1 = wrap.getBoundingClientRect().top;
  if (Math.abs(w0 - w1) > 1) wrap.animate([{ transform: `translateY(${w0 - w1}px)` }, { transform: 'none' }], { duration: 460, easing: SOFT });
  const tgt = ($('.ds-img', stub) || stub).getBoundingClientRect();
  const s = tgt.height / deckR.height;
  const tx = tgt.left + tgt.width / 2 - (deckR.left + deckR.width / 2);
  const ty = tgt.top + tgt.height / 2 - (deckR.top + deckR.height / 2);
  const a = fly.animate([{ transform: cur === 'none' ? 'none' : cur }, { transform: `translate(${tx}px, ${ty}px) scale(${s.toFixed(3)}) rotate(-6deg)`, opacity: 0.9 }], { duration: 460, easing: SOFT, fill: 'forwards' });
  let landed = false;
  const fin = () => { if (landed) return; landed = true; fly.remove(); if (!wasHidden) fillStub(stub, k, true); land(); };
  a.finished.then(fin, fin);
  setTimeout(fin, 900);       // hidden panes pause animations: always land
}
function undo(g) {
  if (busy) return;
  if (g) { const i = gone.indexOf(g); if (i < 0) return; gone.splice(i, 1); } else g = gone.pop();
  if (!g) { toast('nothing to undo. clean slate.'); return; }
  queue = queue.filter((x) => x !== g.key);
  queue.unshift(g.key);
  if (g.dir === 'r') {
    live = true;
    justUndone = g;
    restoreTonight(g.prev, g.wasOn ? null : g.key);   // may rebuild; mount() deals the card back in
    if (!justUndone) { announce(`brought back ${T[g.key] ? T[g.key].t : ''}`); return; }
    justUndone = null;
    if (rootEl && rootEl.isConnected) leaveSettled(rootEl);
  }
  renderDeck(g);
  announce(`brought back ${T[g.key] ? T[g.key].t : ''}`);
}
function keepSwiping() {
  live = true;
  setSettled(false);
  const el = topCard();
  if (el && animOK()) el.animate([{ transform: 'translate(-130%, -30px) rotate(-26deg)', opacity: 0.4 }, { transform: `translate(0,0) rotate(${el.style.getPropertyValue('--w')})`, opacity: 1 }], { duration: 620, easing: SPRING });
  if (deckEl) deckEl.focus({ preventScroll: true });
}

/* --p: how far the top card has travelled (0..1); the next card grows into place as it goes */
function resetP() {
  if (!deckEl) return;
  deckEl.style.transition = 'none';
  deckEl.style.setProperty('--p', '0');
  deckEl.classList.remove('dragging');
  requestAnimationFrame(() => { if (deckEl) deckEl.style.transition = ''; });
}
function wireDeck() {
  let drag = null;
  let dragged = false;
  deckEl.addEventListener('pointerdown', (e) => {
    dragged = false;
    if (busy || deckEl.classList.contains('settled') || e.button !== 0) return;
    const el = e.target.closest('.dcard');
    if (!el || el !== topCard()) return;
    drag = { el, id: e.pointerId, sx: e.clientX, sy: e.clientY, dx: 0, dy: 0, lock: null, s: [[performance.now(), e.clientX, e.clientY]], full: false };
    deckEl.classList.add('dragging');
  });
  deckEl.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
    if (!drag.lock) {
      if (Math.hypot(dx, dy) < 6) return;
      drag.lock = Math.abs(dx) > Math.abs(dy) * 0.8 ? 'x' : 'y';
      if (drag.lock === 'x') { dragged = true; try { deckEl.setPointerCapture(e.pointerId); } catch (_) { /* */ } drag.el.classList.add('dragging'); }
      else { deckEl.classList.remove('dragging'); drag = null; return; }
    }
    e.preventDefault();
    drag.dx = dx; drag.dy = dy;
    const now = performance.now();
    drag.s.push([now, e.clientX, e.clientY]);
    while (drag.s.length > 2 && now - drag.s[0][0] > 90) drag.s.shift();
    drag.el.style.transform = `translate(${dx}px, ${dy * 0.35}px) rotate(${dx * 0.06}deg)`;
    drag.el.style.setProperty('--yes', clamp(dx / 110, 0, 1).toFixed(3));
    drag.el.style.setProperty('--no', clamp(-dx / 110, 0, 1).toFixed(3));
    const p = Math.min(1, Math.hypot(dx, dy) / 110);
    deckEl.style.setProperty('--p', p.toFixed(3));
    if (p >= 1 && !drag.full) { drag.full = true; haptic(6); }
    if (p < 0.85) drag.full = false;
  });
  const end = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null;
    d.el.classList.remove('dragging');
    if (d.lock !== 'x') { deckEl.classList.remove('dragging'); return; }
    const a = d.s[0], b = d.s[d.s.length - 1];
    const dt = b[0] - a[0];
    const vx = dt > 8 ? (b[1] - a[1]) / dt : 0, vy = dt > 8 ? (b[2] - a[2]) / dt : 0;     // px/ms
    const go = Math.abs(d.dx) > 110 || (Math.abs(vx) > 0.55 && Math.sign(vx) === Math.sign(d.dx) && Math.abs(d.dx) > 30);
    if (go) { commit(d.dx > 0 ? 'r' : 'l', d.el, { vx, vy, dx: d.dx, dy: d.dy }); return; }
    deckEl.classList.remove('dragging');
    deckEl.style.setProperty('--p', '0');
    const from = d.el.style.transform;
    d.el.style.transform = '';
    d.el.style.setProperty('--yes', 0); d.el.style.setProperty('--no', 0);
    if (animOK() && from) d.el.animate([{ transform: from }, { transform: `translate(0,0) rotate(${d.el.style.getPropertyValue('--w')})` }], { duration: 650, easing: SPRING });
  };
  deckEl.addEventListener('pointerup', end);
  deckEl.addEventListener('pointercancel', end);
  deckEl.addEventListener('keydown', (e) => {
    if (e.target !== deckEl) return;
    if ((e.key === 'z' || e.key === 'Z') && (e.metaKey || e.ctrlKey)) { e.preventDefault(); e.stopPropagation(); undo(); return; }
    if (e.key === 'Backspace') { e.preventDefault(); undo(); return; }
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); act('r', { lean: true }); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); act('l', { lean: true }); }
    else if (e.key === 'ArrowUp' || e.key === 's' || e.key === 'S') { e.preventDefault(); act('u', { lean: true }); }
  });
  deckEl.addEventListener('click', (e) => {
    const c = e.target.closest('.dcard');
    if (dragged) { dragged = false; return; }
    if (c && c === topCard() && !deckEl.classList.contains('settled')) location.hash = filmHref(c.dataset.key);
  });
}

/* --gfs: the giant's font size, so the arch can tuck under the 'y' at any width */
function syncGfs(root) {
  const hero = $('.today-hero', root);
  const h = hero && $('.giant', hero);
  if (h && h.style.fontSize) hero.style.setProperty('--gfs', h.style.fontSize);
}
export function resize(root) { syncGfs(root); }

export function mount(root) {
  rootEl = root;
  deckEl = $('#deck', root);
  syncGfs(root);
  if (ro) ro.disconnect();
  const g = $('.today-hero .giant', root);
  if (g && 'ResizeObserver' in window) { ro = new ResizeObserver(() => syncGfs(root)); ro.observe(g); }
  if (justShuffled) {
    justShuffled = false;
    const w = $('.th-archwrap', root);
    if (w && animOK()) w.animate([{ transform: 'rotate(3deg) scale(.94)', opacity: 0.3 }, { transform: 'rotate(3deg)', opacity: 1 }], { duration: 520, easing: SPRING });
  }
  if (justUndone) { const u = justUndone; justUndone = null; renderDeck(u); } else renderDeck();
  if (justSettled) { const k = justSettled; justSettled = null; playSettle(root, k); }
  wireDeck();
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-deck]');
    if (b) {
      const a = b.dataset.deck;
      if (a === 'skip') act('l', { lean: true });
      else if (a === 'tonight') act('r', { lean: true });
      else if (a === 'seen') act('u', { lean: true });
      else if (a === 'undo') undo();
      else if (a === 'more') keepSwiping();
      else if (a === 'reshuffle') { queue = buildQueue(); gone.length = 0; renderDeck(); }
      return;
    }
    const ed = e.target.closest('[data-edit]');
    if (ed) { e.preventDefault(); openOv(`/log/edit/${ed.dataset.edit}`); return; }
    if (e.target.closest('#tn-shuffle')) {
      haptic(8);
      const w = $('.th-archwrap', root);
      // with a patch hook the hero cross-fades in place; without one the page rebuilds and mount() springs the arch in
      const swap = () => { justShuffled = animOK(); shuffleTonight(); justShuffled = false; announce(`tonight's pick: ${(T[tonightKey()] || {}).t || ''}`); };
      if (w && animOK()) {
        w.animate([{ transform: 'rotate(3deg)', opacity: 1 }, { transform: 'rotate(-1deg) scale(.94)', opacity: 0.3 }], { duration: 180, easing: 'ease-in', fill: 'forwards' });
        setTimeout(swap, 180);
      } else swap();
    }
  });
  // live recommendations replace the snapshot quietly if the API is up
  const row = $('#loved-row', root);
  const loved = entries().find((e) => e.rating >= 5 && e.liked && T[e.key] && (T[e.key].rec || []).length);
  if (row && loved && !(T[loved.key].rec || []).length) {
    const [type, id] = loved.key.split(':');
    full(type, +id).then((r) => { if (r && r.rec && row.isConnected) { row.innerHTML = r.rec.map((k) => `<div role="listitem">${posterCard(k, { sub: T[k].y })}</div>`).join(''); settleImages(row); } });
  }
}
export function unmount() { deckEl = null; if (ro) { ro.disconnect(); ro = null; } }
