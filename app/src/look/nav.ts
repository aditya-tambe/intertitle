/**
 * Page moves with the View Transitions API (mockup app.js show() + motion.css M1/M4):
 *   - phone: push into a film = an opaque card dealt in from the right; pop out of it = the mirror;
 *     tab to tab = a directional print-pull wipe by tab order.
 *   - desktop (≥1000px): print-pull wipes (motion.css).
 *   - reduced motion: no transition at all (the DOM just swaps).
 *   - poster → film morph (the clicked poster becomes the film hero) and the way home (the hero flies back
 *     into the poster it came from, else leaves with its page).
 *
 * How: React Router runs the transition (navigate(..., { viewTransition: true }), set by default for every
 * navigation by installNavTransitions), and its document.startViewTransition call is wrapped here to set
 * html[data-dir], skip transitions that don't change the screen (overlays, same path with a new query),
 * name the morph elements, wait ≤80ms for the new page's visible art, and never hang on a hidden tab.
 */
import type { Location } from 'react-router'
import { animOK } from './motion'
import { isOverlayPath } from './overlay'
import { ownTransition, trackTransition } from './palette'

export type ScreenName = 'today' | 'diary' | 'shelf' | 'stats' | 'settings' | 'film' | 'welcome' | 'other'

export function screenName(pathname: string): ScreenName {
  if (pathname === '/' || pathname === '') return 'today'
  if (pathname.startsWith('/diary')) return 'diary'
  if (pathname.startsWith('/shelf') || pathname.startsWith('/watchlist')) return 'shelf'
  if (pathname.startsWith('/stats') || pathname.startsWith('/year/')) return 'stats'
  if (pathname.startsWith('/settings')) return 'settings'
  // person pages behave like title pages: pushed over the screen, tab bar hidden on phones, open for shared links
  if (pathname.startsWith('/film/') || pathname.startsWith('/show/') || pathname.startsWith('/person/')) return 'film'
  if (pathname.startsWith('/welcome')) return 'welcome'
  return 'other'
}
const ORDER: Record<ScreenName, number> = { today: 0, diary: 1, shelf: 2, stats: 3, settings: 4, film: 5, welcome: -1, other: 6 }

export type NavDir = 'push' | 'pop' | 'right' | 'left'
/** push into film (and film to film), pop out of it, tabs wipe by their order */
export function dirFor(from: ScreenName | null, to: ScreenName): NavDir {
  if (!from || to === 'film') return 'push'
  if (from === 'film') return 'pop'
  return ORDER[to] >= ORDER[from] ? 'right' : 'left'
}

/** "movie:603" ↔ "/film/603", "tv:1399" ↔ "/show/1399" */
export const keyFromFilmPath = (pathname: string): string | null => {
  const m = pathname.match(/^\/(film|show)\/(\d+)/)
  return m ? `${m[1] === 'film' ? 'movie' : 'tv'}:${m[2]}` : null
}
const filmPathFromKey = (key: string) => {
  const [t, id] = key.split(':')
  return `/${t === 'tv' ? 'show' : 'film'}/${id}`
}

/* ---------------- what's on screen (the Layout reports it after every commit) ---------------- */
let shown: { pathname: string; overlay: boolean } | null = null
/** The Layout calls this in a layout effect with the screen path underneath and whether an overlay is up. */
export function noteDisplayed(pathname: string, overlay: boolean) {
  shown = { pathname, overlay }
}

/* ---------------- poster → film morph ---------------- */
let morph: { key: string; src: string | null; from: string | null } | null = null
const pending = new Set<HTMLElement>()
const clearPending = () => {
  pending.forEach((el) => {
    el.style.viewTransitionName = ''
  })
  pending.clear()
}
/**
 * The film page asks, on its first render: did we arrive by a poster morph? If so it renders its hero image with
 * `src` (the exact pixels the poster was showing, swap to the big one once decoded) and
 * `style={{ viewTransitionName: 'poster' }}`. Consumed once.
 */
export function takeMorph(key: string): { src: string | null } | null {
  if (!morph || morph.key !== key) return null
  const m = morph
  morph = null
  return { src: m.src }
}

const filmLink = (t: EventTarget | null) => (t instanceof Element ? t.closest<HTMLAnchorElement>('a[href^="/film/"], a[href^="/show/"]') : null)
const posterImg = (a: Element) => a.querySelector<HTMLImageElement>('img.top') || a.querySelector<HTMLImageElement>('img:not(.base)')

function onClickCapture(e: MouseEvent) {
  const a = filmLink(e.target)
  if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return
  clearPending()
  const url = new URL(a.href, location.href)
  const key = keyFromFilmPath(url.pathname)
  if (!key) return
  const img = posterImg(a)
  morph = { key, src: img ? img.currentSrc || img.src : null, from: shown?.pathname ?? null }
  if (img && 'startViewTransition' in document && animOK()) {
    img.style.viewTransitionName = 'poster'
    pending.add(img)
  }
  // a click that doesn't navigate (prevented, same page) must not leave a stray name behind
  setTimeout(() => {
    if (!inFlight) clearPending()
  }, 1200)
}

/* the way home: the poster this film came from, else any card or link for it that's on screen */
function findReturnTarget(view: Element, key: string): HTMLElement | null {
  const vis = (img: Element) => {
    const b = img.getBoundingClientRect()
    return b.width > 0 && b.bottom > 0 && b.top < innerHeight && b.right > 0 && b.left < innerWidth
  }
  const href = filmPathFromKey(key)
  const cards = [...view.querySelectorAll<HTMLElement>(`.pc[data-key="${key}"] img:not(.base)`)]
  const links = [...view.querySelectorAll<HTMLElement>(`a[href="${href}"] img:not(.base)`)]
  return cards.find(vis) || links.find(vis) || null
}

/* hold the reveal (≤80ms) until the art on screen is decoded, so pages arrive printed, not blank */
async function decodeVisible(view: Element, toFilm: boolean) {
  const H = innerHeight
  let imgs = [...view.querySelectorAll<HTMLImageElement>('img')].filter((i) => {
    if (i.classList.contains('base')) return false
    const b = i.getBoundingClientRect()
    return b.top < H && b.bottom > 0
  })
  const hero = toFilm ? view.querySelector<HTMLImageElement>('.film-hero-img') : null
  if (hero) imgs = [hero, ...imgs.filter((i) => i !== hero)]
  imgs = imgs.slice(0, 6)
  if (!imgs.length) return
  const done = (i: HTMLImageElement) => i.classList.add('ok', 'no-fade')
  if (imgs.every((i) => i.complete && i.naturalWidth)) {
    imgs.forEach(done)
    return
  }
  await Promise.race([
    Promise.all(imgs.map((i) => (i.decode ? i.decode() : Promise.resolve()).then(() => done(i)).catch(() => {}))),
    new Promise((res) => setTimeout(res, 80)),
  ])
}

/* ---------------- install ---------------- */
interface NavRouter {
  state: { location: Location }
  navigate: (...args: never[]) => Promise<void>
}
let inFlight: ViewTransition | null = null
let installed = false

/**
 * Wire page moves for a data router (main.tsx calls it once with the router from createBrowserRouter).
 * Every navigation gets viewTransition: true unless it says otherwise (overlay opens pass false).
 */
export function installNavTransitions(router: NavRouter) {
  if (installed || typeof document === 'undefined') return
  installed = true
  const html = document.documentElement

  // 1. every navigation to another screen asks for a view transition
  type Nav = (to: unknown, opts?: Record<string, unknown>) => Promise<void>
  const origNav = (router.navigate as unknown as Nav).bind(router)
  ;(router as unknown as { navigate: Nav }).navigate = (to, opts) => {
    if (typeof to === 'number' || to === null || to === undefined) return origNav(to, opts)
    if (opts && 'viewTransition' in opts && opts.viewTransition !== undefined) return origNav(to, opts)
    let pathname = router.state.location.pathname
    try {
      pathname = typeof to === 'string' ? new URL(to, location.origin + router.state.location.pathname).pathname : ((to as { pathname?: string }).pathname ?? pathname)
    } catch {
      /* keep current */
    }
    const cur = router.state.location.pathname
    const vt = pathname !== cur && !isOverlayPath(pathname) && (!isOverlayPath(cur) || screenName(pathname) === 'film')
    return origNav(to, { ...opts, viewTransition: vt })
  }

  document.addEventListener('click', onClickCapture, true)

  // 2. wrap the router's startViewTransition calls
  const orig = document.startViewTransition?.bind(document)
  if (!orig) return
  const wrapped = (arg?: ViewTransitionUpdateCallback | StartViewTransitionOptions): ViewTransition => {
    if (ownTransition) return orig(arg as ViewTransitionUpdateCallback)
    const cb = typeof arg === 'function' ? arg : (arg as StartViewTransitionOptions | undefined)?.update
    const from = shown
    const nextLoc = router.state.location
    const nextOverlay = isOverlayPath(nextLoc.pathname)
    const fromName = from ? screenName(from.pathname) : null
    const toName = screenName(nextLoc.pathname)
    // only a real change of screen moves the page: overlays open/close in place, a new query patches in place
    const skip = !from || nextOverlay || from.pathname === nextLoc.pathname || (from.overlay && toName !== 'film')
    if (inFlight) {
      try {
        inFlight.skipTransition()
      } catch {
        /* done */
      }
    }
    const dir = dirFor(fromName, toName)
    const leavingFilm = !skip && fromName === 'film' && toName !== 'film' ? keyFromFilmPath(from!.pathname) : null
    const toFilm = toName === 'film'
    const owned = new Set<HTMLElement>(pending)
    pending.clear()
    if (!skip) {
      html.dataset.dir = dir
      delete html.dataset.morph
      if (leavingFilm) {
        const h = document.querySelector<HTMLElement>('#view .film-hero-img')
        if (h) {
          h.style.viewTransitionName = 'poster'
          owned.add(h)
        }
      }
    } else {
      owned.forEach((el) => {
        el.style.viewTransitionName = ''
      })
      owned.clear()
    }
    let updated = false
    const vt = orig(async () => {
      updated = true
      await cb?.()
      if (skip) return
      const view = document.getElementById('view')
      if (!view) return
      view.querySelectorAll<HTMLElement>('[style*="view-transition-name"]').forEach((el) => owned.add(el))
      if (leavingFilm) {
        const t = findReturnTarget(view, leavingFilm)
        if (t) {
          t.style.viewTransitionName = 'poster'
          owned.add(t)
          html.dataset.morph = 'home'
        } else html.dataset.morph = 'none'
      }
      await decodeVisible(view, toFilm)
    })
    inFlight = vt
    trackTransition(vt)
    if (skip || !animOK()) {
      try {
        vt.skipTransition()
      } catch {
        /* ignore */
      }
    }
    // no rendering frames (hidden or throttled page): never leave the old page up waiting for a capture
    setTimeout(() => {
      if (!updated) {
        try {
          vt.skipTransition()
        } catch {
          /* done */
        }
      }
    }, 250)
    const clean = () => {
      owned.forEach((el) => {
        el.style.viewTransitionName = ''
      })
      if (inFlight === vt) {
        inFlight = null
        delete html.dataset.morph
      }
      if (morph && toFilm) morph = null
    }
    vt.ready.catch(() => {})
    vt.updateCallbackDone.catch((e: unknown) => console.warn(e))
    vt.finished.then(clean, clean)
    return vt
  }
  document.startViewTransition = wrapped as typeof document.startViewTransition
}

/** Skip the page move in flight (a new one is about to start, or a screen wants to act now). */
export function skipNavTransition() {
  if (!inFlight) return
  try {
    inFlight.skipTransition()
  } catch {
    /* done */
  }
}
