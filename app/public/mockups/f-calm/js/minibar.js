/* calm · the page title hands over to a slim header once it scrolls away (Apple-style large titles).
   Watches #view for new pages, observes the page's first giant inside the .main scroller, and prints the bar
   in whatever pair the page is printed in (a film page keeps its own). Tap the bar to go back to the top. */
const main = document.getElementById('main');
const view = document.getElementById('view');
const bar = document.createElement('div');
bar.className = 'minibar';
bar.setAttribute('aria-hidden', 'true');
bar.innerHTML = '<button type="button" tabindex="-1"></button>';
document.body.appendChild(bar);
const label = bar.firstElementChild;

let io = null;
let watched = null;

const titleOf = (g) => {
  const sr = g.querySelector('.sr-only');
  return ((sr && sr.textContent) || g.getAttribute('aria-label') || g.textContent || '').replace(/\s+/g, ' ').trim();
};

function place() {
  const r = main.getBoundingClientRect();
  bar.style.left = `${Math.round(r.left)}px`;
  bar.style.width = `${Math.round(r.width)}px`;
}

function paint(g) {
  const host = g.closest('.film[data-pal]');
  if (host) {
    const cs = getComputedStyle(host);
    bar.style.setProperty('--paper', cs.getPropertyValue('--paper'));
    bar.style.setProperty('--ink', cs.getPropertyValue('--ink'));
  } else {
    bar.style.removeProperty('--paper');
    bar.style.removeProperty('--ink');
  }
}

function bind() {
  const g = view.querySelector('.page .giant');
  if (g === watched) return;
  watched = g;
  if (io) io.disconnect();
  bar.classList.remove('on');
  if (!g) return;
  label.textContent = titleOf(g);
  paint(g);
  place();
  io = new IntersectionObserver(([e]) => {
    const gone = !e.isIntersecting && e.boundingClientRect.bottom < (e.rootBounds ? e.rootBounds.top + 60 : 60);
    bar.classList.toggle('on', gone);
  }, { root: main, rootMargin: '-56px 0px 0px 0px', threshold: 0 });
  io.observe(g);
}

new MutationObserver(() => requestAnimationFrame(bind)).observe(view, { childList: true, subtree: true });
window.addEventListener('resize', place);
// a film can change pair while you're on it
new MutationObserver(() => { if (watched) paint(watched); }).observe(view, { attributes: true, subtree: true, attributeFilter: ['data-pal'] });
label.addEventListener('click', () => main.scrollTo({ top: 0, behavior: document.documentElement.classList.contains('rm') ? 'auto' : 'smooth' }));
bind();
