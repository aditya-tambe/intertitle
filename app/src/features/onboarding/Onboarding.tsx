/**
 * /welcome: the five poster cards from mockups/d-onboarding, with real behaviour.
 *   1 "wait."      hello
 *   2 "mood?"      pick the app's ink pair (saved at once, squeegee reprint)
 *   3 "three."     pick three films you'd defend (classics + well-loved films out a while, live search);
 *                  they're saved as loved seeds (logic.ts LOVED_SEEDS_KEY), not as diary or watchlist rows
 *   4 "any exes?"  Letterboxd import with the real importer (progress, rate-limit pauses), or start fresh
 *   5 "whose diary?" the account: Google, username + password (sync), or "keep it on this phone" (a name only,
 *                  sync/localAccount.ts). Required: nothing past this card opens until one is chosen.
 *   6 "roll it."   your three on a fan + marquee; "open my diary" sets meta onboarding.done and goes to /
 * Skip anywhere: the ≡ menu (start over / skip to the end / skip setup) and "skip setup" on the first card; skipping
 * lands on the account card when there is no account yet. Google sign-in leaves the page: the picks wait in
 * sessionStorage and the provider sends the browser back to the account card.
 * Phones get one card per screen. A desktop window (≥1000 × 600) gets the same six steps as full-window slides in two
 * columns (root class "wide", the last block of onboarding.css), with the steps named in the top bar and the export
 * droppable anywhere. Anything in between keeps the phone card, framed on a dark ground.
 * The card track is the mockup's hand-rolled spring with drag + fling (imperative, no re-render per frame);
 * hidden tabs and reduced motion settle instantly.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type DragEvent as RDragEvent, type FormEvent, type MouseEvent as RMouseEvent, type PointerEvent as RPointerEvent } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { paths } from '../../lib/routes'
import { deviceWord } from '../../lib/device'
import { plural } from '../../lib/text'
import { backdropUrl, imageUrl, posterUrl, searchMovies, tmdb, type MediaSummary } from '../../lib/tmdb'
import { useWellLoved } from '../../lib/settledPicks'
import { Badge, Giant } from '../../look/type'
import { fitGiants } from '../../look/fit'
import { announce, haptic, reduce } from '../../look/motion'
import { menuOpen, openMenu } from '../../look/menuStore'
import { PALETTES, setPalette } from '../../look/palette'
import { toast } from '../../look/toastStore'
import { useSettings } from '../../settings/settings'
import { useOnline } from '../../lib/useOnline'
import { getImportState, pickFiles, startImport, useImportState } from '../data/importState'
import { doneLine, IMPORT_ACCEPT, useRatePause } from '../data/importUi'
import {
  FieldError,
  isSyncConfigured,
  LOCAL_NAME_MAX,
  nameError,
  needsHomeScreen,
  setLocalAccount,
  signInWithGoogle,
  signInWithUsername,
  signUpWithUsername,
  useLocalAccount,
  useSyncRuntime,
} from '../sync'
import { PASSWORD_MIN } from '../sync/username'
import { completeOnboarding, MAX_SEEDS, safeReturnPath, saveLovedSeeds, togglePick } from './logic'
import { ART, CLASSICS, interleave, LOGOS } from './snapshot'
import './onboarding.css'

const N = 6
/** The import card. */
const HISTORY = 3
/** The account card: nothing after it opens until an account is chosen. */
const ACCT = 4
/** Card layouts hold from this height up; shorter screens get the card scaled down (layout()). */
const DESIGN_H = 700
/** A framed card (≥600px wide) is never shorter than this on screen: below it the stage scrolls instead. */
const MIN_FRAMED_H = 560
/** From this window size up, each step is a full-window slide laid out for DESK_W × DESK_H and scaled to fit. */
const WIDE_W = 1000
const WIDE_H = 600
const DESK_W = 1280
const DESK_H = 800
/** On a taller window a slide's content keeps to this height, centred. */
const DESK_MAX_H = 900
const STEP_NAMES = ['hello', 'pick your colours', 'three films you love', 'bring your history', 'your account', 'done']
/** The same steps in the desktop top bar. */
const STEP_TABS = ['hello', 'colours', 'three films', 'history', 'account', 'roll it']
type SheetKind = 'import' | 'user' | 'local'
const SHEET_OPENER: Record<SheetKind, string> = { import: 'btn-import', user: 'btn-user', local: 'btn-local' }

/* Google sign-in leaves the page; what was picked so far waits here for the way back (read once per load). */
const RESUME_KEY = 'intertitle-ob-resume'
type Resume = { picks: MediaSummary[]; fresh: boolean; from?: string }
let resumed: Resume | null | undefined
function takeResume(): Resume | null {
  if (resumed !== undefined) return resumed
  resumed = null
  try {
    const raw = sessionStorage.getItem(RESUME_KEY)
    sessionStorage.removeItem(RESUME_KEY)
    const v = raw ? (JSON.parse(raw) as Resume) : null
    if (v && Array.isArray(v.picks)) resumed = { picks: v.picks.slice(0, MAX_SEEDS), fresh: !!v.fresh, from: v.from }
  } catch {
    /* private mode or bad JSON: start clean */
  }
  return resumed
}
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
const rot = (id: number) => ((((id * 9301 + 49297) % 233280) / 233280) - 0.5) * 6
const SLOT_TILT = [-7, 3, 9]
const FAN = [
  ['0px', '18px', '-11deg'],
  ['52px', '0px', '2deg'],
  ['104px', '22px', '12deg'],
]
const quiet = () => reduce() || document.hidden

/* ---------------- small bits ---------------- */

function FadeImg({ src, alt = '', className = 'fade', loading }: { src: string | null; alt?: string; className?: string; loading?: 'lazy' }) {
  const [ok, setOk] = useState(false)
  if (!src) return null
  return <img className={`${className}${ok ? ' ok' : ''}`} src={src} alt={alt} loading={loading} decoding="async" onLoad={() => setOk(true)} ref={(el) => void (el?.complete && el.naturalWidth && !ok && setOk(true))} />
}

type BarProps = { step: number; onMenu: (btn: HTMLButtonElement) => void; onStep: (n: number) => void; last: number }
function Bar({ step, onMenu, onStep, last }: BarProps) {
  return (
    <header className="bar">
      <span className="wordmark">Love, Cinema</span>
      <ol className="ticks" aria-hidden="true">
        {Array.from({ length: N }, (_, j) => (
          <li key={j} className={j === step ? 'on' : j < step ? 'done' : undefined} />
        ))}
      </ol>
      {/* desktop only */}
      <nav className="steps" aria-label="Steps">
        {STEP_TABS.map((name, j) => (
          <button key={name} type="button" className={j < step ? 'done' : undefined} aria-current={j === step ? 'step' : undefined} disabled={j > last} onClick={() => onStep(j)}>
            {name}
          </button>
        ))}
      </nav>
      <button className="menu-btn" type="button" aria-label="Menu" aria-haspopup="menu" onClick={(e) => onMenu(e.currentTarget)}>
        <span />
        <span />
      </button>
    </header>
  )
}

const Next = ({ label, onClick, disabled }: { label: string; onClick?: () => void; disabled?: boolean }) => (
  <button className="btn primary" type="button" data-next="" onClick={onClick} disabled={disabled}>
    <span className="lbl">{label}</span> <span className="arr" aria-hidden="true">→</span>
  </button>
)
const Back = () => (
  <button className="btn ghost" type="button" data-prev="">
    <span className="arr back" aria-hidden="true">←</span> back
  </button>
)

/** A pick's title logo (snapshot first, then TMDB images via the proxy), as a flat paper-coloured image. */
function useLogo(film: MediaSummary, enabled: boolean): string | null {
  const known = LOGOS[film.tmdbId]
  const q = useQuery({
    queryKey: ['ob-logo', film.tmdbId],
    enabled: enabled && !known && film.type === 'movie',
    staleTime: Infinity,
    queryFn: async () => {
      const d = await tmdb<{ logos?: { file_path: string; iso_639_1: string | null }[] }>(`/movie/${film.tmdbId}/images`, { include_image_language: 'en,null' })
      const ls = (d.logos ?? []).filter((l) => !l.file_path.endsWith('.svg'))
      return (ls.find((l) => l.iso_639_1 === 'en') ?? ls[0])?.file_path ?? null
    },
  })
  return imageUrl(known ?? q.data ?? null, 'w500')
}

function MqItem({ film, enabled }: { film: MediaSummary; enabled: boolean }) {
  const src = useLogo(film, enabled)
  const [ready, setReady] = useState<string | null>(null)
  useEffect(() => {
    if (!src) return
    const pre = new Image()
    pre.onload = () => setReady(src)
    pre.src = src
    return () => {
      pre.onload = null
    }
  }, [src])
  return (
    <>
      <span className="mq-item">{ready ? <img alt="" src={ready} /> : <span className="mq-title">{film.title}</span>}</span>
      <span className="mq-star">✶</span>
    </>
  )
}

/* ---------------- the component ---------------- */

export function Onboarding() {
  const navigate = useNavigate()
  const location = useLocation()
  // where the gate interrupted (a deep link, the "log a film" shortcut): finishing goes back there
  const [from] = useState(() => safeReturnPath((location.state as { from?: unknown } | null)?.from ?? takeResume()?.from))
  // a deep link never lands past the account card (it shows who is signed in, or asks)
  const startStep = clamp((parseInt(new URLSearchParams(location.search).get('step') ?? '', 10) || 1) - 1, 0, ACCT)
  const [settings] = useSettings()

  const [i, setI] = useState(startStep)
  const iRef = useRef(startStep)
  const [picks, setPicks] = useState<MediaSummary[]>(() => takeResume()?.picks ?? [])
  const [fresh, setFresh] = useState(() => takeResume()?.fresh ?? false)

  // the account: a signed-in user, or a local (this-phone) one
  const rt = useSyncRuntime()
  const local = useLocalAccount()
  const configured = isSyncConfigured()
  const hasAccount = !!rt.user || !!local
  const hasAcctRef = useRef(hasAccount)
  useEffect(() => {
    hasAcctRef.current = hasAccount
  }, [hasAccount])

  const rootRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLElement>(null)
  const trackRef = useRef<HTMLDivElement>(null)
  const cards = useRef<(HTMLElement | null)[]>([])

  /* ---------- the track: layout, spring, render (imperative) ---------- */
  const m = useRef({ cw: 375, ch: 812, gap: 14, step: 389, offset: 0, x: 0, v: 0, target: 0, running: false, lastT: 0, shrink: 0.05, wide: false, watchdog: 0 as ReturnType<typeof setTimeout> | 0 })
  const [wide, setWide] = useState(false)
  const posFor = (n: number) => m.current.offset - n * m.current.step

  // Per frame, write transform/opacity straight onto the few moving parts of each card. (Setting custom
  // properties on the card instead made the browser restyle every element inside it, every frame.)
  const lastPar = useRef<string[]>([])
  const render = useCallback(() => {
    const s = m.current
    const track = trackRef.current
    if (!track) return
    track.style.transform = `translate3d(${s.x.toFixed(2)}px,0,0)`
    const vc = innerWidth / 2
    const par = reduce() ? 0 : 1
    cards.current.forEach((c, k) => {
      if (!c) return
      const raw = (s.x + k * s.step + s.cw / 2 - vc) / s.step
      const d = +(clamp(raw, -2, 2) * par).toFixed(3)
      const ad = +Math.min(1, Math.abs(raw)).toFixed(3)
      const key = `${d}|${ad}|${s.shrink}`
      if (lastPar.current[k] === key) return
      lastPar.current[k] = key
      c.style.transform = ad ? `scale(${(1 - ad * s.shrink).toFixed(4)})` : ''
      const move = (sel: string, px: number, pre = '') => {
        for (const el of c.querySelectorAll<HTMLElement>(sel)) el.style.transform = d ? `${pre}translate3d(${(d * px).toFixed(2)}px,0,0)` : pre.trim()
      }
      move('.giant', -22)
      move('.art', 78)
      move('.badge', 110)
      move('.marquee', 40, s.wide ? 'rotate(-2.5deg) ' : 'rotate(-4.5deg) ')
      for (const el of c.querySelectorAll<HTMLElement>('.dim')) el.style.opacity = (ad * 0.62).toFixed(3)
    })
  }, [])

  const layout = useCallback(() => {
    const s = m.current
    const W = innerWidth
    const H = innerHeight
    // Every card is laid out for a phone at least DESIGN_H tall. A shorter one draws the card at DESIGN_H and
    // scales it down to fit (.cin), instead of letting the top and bottom halves collide.
    // From 600px wide (tablets, landscape phones, desktop) the card keeps its phone shape on the dark ground;
    // when even that can't fit the height (a landscape phone), the stage scrolls.
    const wide = W >= WIDE_W && H >= WIDE_H
    const framed = !wide && W >= 600
    let z: number
    let iw: number
    let ih: number
    const pad = W >= 900 ? 96 : 48
    if (wide) {
      s.cw = W
      s.ch = H
      z = clamp(Math.min(W / DESK_W, H / DESK_H), 0.8, 1.7)
      iw = W / z
      ih = H / z
      s.gap = 0
    } else if (framed) {
      s.ch = Math.round(Math.min(812, Math.max(MIN_FRAMED_H, H - pad)))
      z = Math.min(1, s.ch / DESIGN_H)
      ih = s.ch / z
      iw = 375
      s.cw = Math.round(iw * z)
      s.gap = W >= 900 ? 44 : 28
    } else {
      s.cw = W
      s.ch = H
      z = Math.min(1, H / DESIGN_H)
      iw = W / z
      ih = H / z
      s.gap = 14
    }
    s.wide = wide
    setWide(wide)
    lastPar.current = [] // the same position can need a different transform now
    s.step = s.cw + s.gap
    s.offset = (W - s.cw) / 2
    const root = rootRef.current
    if (root) {
      root.classList.toggle('framed', framed)
      root.classList.toggle('wide', wide)
      root.style.setProperty('--ty', `${Math.max(0, (ih - DESK_MAX_H) / 2).toFixed(2)}px`)
      root.classList.toggle('tall', framed && s.ch + pad > H)
      root.style.setProperty('--ocw', `${s.cw}px`)
      root.style.setProperty('--och', `${s.ch}px`)
      root.style.setProperty('--cw', `${iw.toFixed(2)}px`)
      root.style.setProperty('--ch', `${ih.toFixed(2)}px`)
      root.style.setProperty('--z', z.toFixed(4))
      root.style.setProperty('--gap', `${s.gap}px`)
      s.shrink = parseFloat(getComputedStyle(root).getPropertyValue('--shrink')) || 0.05
      fitGiants(root)
    }
    s.x = s.target = posFor(iRef.current)
    s.v = 0
    s.running = false
    render()
  }, [render])

  const loop = useCallback(
    (now: number) => {
      const s = m.current
      if (!s.running) return
      const K = 230
      const C = 2 * Math.sqrt(K) * 0.8
      let dt = Math.min(0.05, (now - s.lastT) / 1000 || 0.016)
      s.lastT = now
      dt /= 4
      for (let k = 0; k < 4; k++) {
        const a = -K * (s.x - s.target) - C * s.v
        s.v += a * dt
        s.x += s.v * dt
      }
      if (Math.abs(s.v) < 4 && Math.abs(s.x - s.target) < 0.4) {
        s.x = s.target
        s.v = 0
        s.running = false
      }
      render()
      if (s.running) requestAnimationFrame((t) => loopRef.current(t))
    },
    [render],
  )
  const loopRef = useRef(loop)
  useEffect(() => {
    loopRef.current = loop
  }, [loop])

  const springTo = useCallback(
    (t: number) => {
      const s = m.current
      s.target = t
      if (quiet()) {
        s.x = t
        s.v = 0
        s.running = false
        render()
        return
      }
      if (!s.running) {
        s.running = true
        s.lastT = performance.now()
        requestAnimationFrame(loop)
      }
      // watchdog: frames stopped arriving (hidden / throttled): settle rather than freeze half-way
      clearTimeout(s.watchdog)
      const chk = () => {
        if (!s.running) return
        if (performance.now() - s.lastT > 160) {
          s.running = false
          s.x = s.target
          s.v = 0
          render()
          return
        }
        s.watchdog = setTimeout(chk, 160)
      }
      s.watchdog = setTimeout(chk, 160)
    },
    [loop, render],
  )

  const focusNext = useRef(false)
  const dirRef = useRef(0)
  const go = useCallback(
    (n: number, opts: { focus?: boolean } = {}) => {
      n = clamp(n, 0, N - 1)
      if (n > ACCT && !hasAcctRef.current) n = ACCT // the account comes first
      const cur = iRef.current
      if (n !== cur) {
        dirRef.current = Math.sign(n - cur)
        iRef.current = n
        setI(n)
        focusNext.current = opts.focus !== false
        announce(`step ${n + 1} of ${N}: ${STEP_NAMES[n]}`)
      }
      springTo(posFor(n))
    },
    [springTo],
  )

  // first layout, resize, fonts
  useLayoutEffect(() => {
    layout()
    const onResize = () => layout()
    addEventListener('resize', onResize)
    document.fonts?.addEventListener?.('loadingdone', onResize)
    const onHide = () => {
      const s = m.current
      if (document.hidden && s.running) {
        s.running = false
        s.x = s.target
        s.v = 0
        render()
      }
    }
    document.addEventListener('visibilitychange', onHide)
    const s = m.current
    return () => {
      removeEventListener('resize', onResize)
      document.fonts?.removeEventListener?.('loadingdone', onResize)
      document.removeEventListener('visibilitychange', onHide)
      clearTimeout(s.watchdog)
      s.running = false
    }
  }, [layout, render])

  useEffect(() => {
    document.title = 'welcome · Love, Cinema'
  }, [])

  // entrance choreography on the active card (a bonus: content is complete without .enter, which always comes off)
  const firstEnter = useRef(true)
  useEffect(() => {
    const card = cards.current[i]
    if (!card) return
    let t = 0 as ReturnType<typeof setTimeout> | 0
    const run = () => {
      card.classList.remove('enter')
      if (quiet()) return
      const dir = dirRef.current || 1
      card.style.setProperty('--from', `${dir * 90}px`)
      card.style.setProperty('--fromdeg', `${dir * 3}deg`)
      void card.offsetWidth
      card.classList.add('enter')
      t = setTimeout(() => card.classList.remove('enter'), 2400)
    }
    if (firstEnter.current) {
      firstEnter.current = false
      let off = false
      void Promise.race([document.fonts?.ready, new Promise((r) => setTimeout(r, 1500))]).then(() => {
        if (off) return
        fitGiants(rootRef.current ?? document)
        run()
      })
      return () => {
        off = true
        clearTimeout(t)
        card.classList.remove('enter')
      }
    }
    run()
    if (focusNext.current) {
      focusNext.current = false
      card.querySelector<HTMLElement>('.giant')?.focus({ preventScroll: true })
    }
    return () => {
      clearTimeout(t)
      card.classList.remove('enter')
    }
  }, [i])

  /* ---------- drag + fling ---------- */
  const drag = useRef<{ id: number; sx: number; sy: number; x0: number; lock: 'x' | 'y' | null; samples: [number, number][] } | null>(null)
  const suppressClick = useRef(false)
  const downOnActive = useRef(false)
  const [sheet, setSheet] = useState<null | 'open' | 'out'>(null)

  const onPointerDown = (e: RPointerEvent) => {
    const t = e.target as HTMLElement
    downOnActive.current = !!t.closest('.card.is-active')
    if (e.button !== 0 || t.closest('input, .sheet, .sheet-scrim')) return
    drag.current = { id: e.pointerId, sx: e.clientX, sy: e.clientY, x0: m.current.x, lock: null, samples: [[performance.now(), e.clientX]] }
  }
  const onPointerMove = (e: RPointerEvent) => {
    const d = drag.current
    const s = m.current
    if (!d || e.pointerId !== d.id) return
    const dx = e.clientX - d.sx
    const dy = e.clientY - d.sy
    if (!d.lock) {
      if (Math.hypot(dx, dy) < 8) return
      d.lock = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'
      if (d.lock === 'x') {
        try {
          stageRef.current?.setPointerCapture(e.pointerId)
        } catch {
          /* ignore */
        }
        stageRef.current?.classList.add('dragging')
        s.running = false
        d.x0 = s.x
        d.sx = e.clientX
      }
    }
    if (d.lock !== 'x') return
    e.preventDefault()
    let nx = d.x0 + (e.clientX - d.sx)
    const max = posFor(0)
    const min = posFor(hasAcctRef.current ? N - 1 : ACCT) // no account yet: the account card is the end
    if (nx > max) nx = max + (nx - max) * 0.32 // rubber band
    if (nx < min) nx = min + (nx - min) * 0.32
    s.x = nx
    const now = performance.now()
    d.samples.push([now, e.clientX])
    while (d.samples.length > 2 && now - d.samples[0][0] > 90) d.samples.shift()
    render()
  }
  const endDrag = (e: RPointerEvent) => {
    const d = drag.current
    const s = m.current
    if (!d || e.pointerId !== d.id) return
    drag.current = null
    if (d.lock !== 'x') return
    stageRef.current?.classList.remove('dragging')
    suppressClick.current = true
    setTimeout(() => (suppressClick.current = false), 0)
    const s0 = d.samples[0]
    const s1 = d.samples[d.samples.length - 1]
    const dt = (s1[0] - s0[0]) / 1000
    s.v = dt > 0.008 ? (s1[1] - s0[1]) / dt : 0
    if (performance.now() - s1[0] > 80) s.v = 0 // finger paused before release
    const projected = s.x + s.v * 0.2
    let n = Math.round((s.offset - projected) / s.step)
    n = clamp(n, iRef.current - 1, iRef.current + 1)
    go(n, { focus: false })
  }
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (!suppressClick.current) return
      e.stopPropagation()
      e.preventDefault()
      suppressClick.current = false
    }
    window.addEventListener('click', onClick, true)
    return () => window.removeEventListener('click', onClick, true)
  }, [])

  // next / back buttons (delegated, as the mockup), and the desktop "click a dimmed neighbour"
  const onStageClick = (e: RMouseEvent) => {
    const t = e.target as HTMLElement
    const nav = t.closest('[data-next],[data-prev]')
    if (nav) {
      go(iRef.current + (nav.hasAttribute('data-next') ? 1 : -1))
      return
    }
    if (e.detail === 0 || downOnActive.current || t.closest('.card.is-active')) return
    const s = m.current
    const rel = e.clientX - s.x
    const k = Math.floor(rel / s.step)
    if (k >= 0 && k < N && rel - k * s.step <= s.cw && k !== iRef.current) go(k)
  }

  /* ---------- keyboard ---------- */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (sheetRef.current) {
          e.preventDefault()
          closeSheetRef.current()
        }
        return
      }
      if ((e.target as HTMLElement | null)?.closest?.('input, textarea, select')) return
      if (sheetRef.current || menuOpen()) return
      if (e.key === 'ArrowRight') {
        e.preventDefault()
        go(iRef.current + 1)
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault()
        go(iRef.current - 1)
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [go])

  /* ---------- finish / skip ---------- */
  const finishing = useRef(false)
  const finish = useCallback(
    async (to: string) => {
      if (finishing.current) return
      if (!hasAcctRef.current) {
        go(ACCT)
        return
      }
      finishing.current = true
      try {
        if (picks.length) await saveLovedSeeds(picks).catch(() => undefined)
        await completeOnboarding()
      } finally {
        finishing.current = false
      }
      if (getImportState().s === 'running') toast('the import keeps going in the background.', { action: { label: 'see it →', href: `${paths.data}#import` } })
      navigate(to, { replace: true })
    },
    [picks, navigate, go],
  )
  // skipping still needs an account: with none, it skips to the account card
  const skip = () => void finish(from)

  const onMenu = (btn: HTMLButtonElement) =>
    openMenu(
      [
        { label: 'start over', run: () => go(0) },
        { label: 'skip to the end', run: () => go(N - 1) },
        { label: 'skip setup', run: skip },
      ],
      { at: btn, title: 'setup' },
    )

  /* ---------- 2 · colours ---------- */
  const pickPair = (k: number, el: HTMLElement) => {
    if (k === settings.palette) return
    const r = el.getBoundingClientRect()
    setPalette(k, { origin: { x: r.left + 30, y: r.top + r.height / 2, dir: 'ttb' } })
    haptic(10)
    announce(`${PALETTES[k].name}: ${PALETTES[k].blurb}. the whole stack is recoloured.`)
  }

  /* ---------- 3 · three films ---------- */
  // not this week's trending: that's films still in cinemas or not out yet, which nobody can defend
  const loved = useWellLoved()
  const touched = useRef(false)
  const [base, setBase] = useState<MediaSummary[]>(() => interleave(CLASSICS, []))
  useEffect(() => {
    if (loved.data?.length && !touched.current) setBase(interleave(CLASSICS, loved.data))
  }, [loved.data])
  const [q, setQ] = useState('')
  const [dq, setDq] = useState('')
  useEffect(() => {
    const t = setTimeout(() => setDq(q.trim()), 220)
    return () => clearTimeout(t)
  }, [q])
  const search = useQuery({ queryKey: ['ob-search', dq], queryFn: () => searchMovies(dq), enabled: dq.length > 0, staleTime: 5 * 60 * 1000, retry: 0 })
  const searching = q.trim().length > 0
  const offlineHits = useMemo(() => {
    if (!search.isError || !dq) return []
    const needle = dq.toLowerCase()
    return [...CLASSICS, ...(loved.data ?? [])].filter((f, k, all) => f.posterPath && f.title.toLowerCase().includes(needle) && all.findIndex((g) => g.key === f.key) === k)
  }, [search.isError, dq, loved.data])
  const list: MediaSummary[] = useMemo(() => (!searching ? base : search.isError ? offlineHits : (search.data ?? []).filter((f) => f.posterPath).slice(0, 24)), [searching, base, search.isError, offlineHits, search.data])
  const loading = searching && (q.trim() !== dq || search.isFetching)
  // drop the deal-in once it's done (never leave posters stuck at frame 0 in a throttled tab)
  const [settledList, setSettledList] = useState<MediaSummary[] | null>(null)
  const settled = settledList === list || quiet()
  useEffect(() => {
    const t = setTimeout(() => setSettledList(list), 1400)
    return () => clearTimeout(t)
  }, [list])
  const searchStatus = searching && !loading ? `${plural(list.length, 'film')} for ${dq}${search.isError ? ', offline' : ''}` : ''

  const slotRefs = useRef<(HTMLButtonElement | null)[]>([])
  const counterRef = useRef<HTMLSpanElement>(null)
  const pendingFly = useRef<{ img: HTMLImageElement; k: number } | null>(null)
  const onPoster = (f: MediaSummary, btn: HTMLButtonElement) => {
    const next = togglePick(picks, f)
    if (!next) {
      const c = counterRef.current
      if (c) {
        c.classList.remove('shake')
        void c.offsetWidth
        c.classList.add('shake')
      }
      announce("that's three already. tap one of them to swap it out.")
      return
    }
    const added = next.length > picks.length
    setPicks(next)
    haptic(8)
    if (!added) {
      announce(`removed ${f.title}. ${next.length} of 3 picked.`)
      return
    }
    btn.classList.remove('pick-pop')
    void btn.offsetWidth
    btn.classList.add('pick-pop')
    const img = btn.querySelector('img')
    if (img) pendingFly.current = { img, k: next.length - 1 }
    announce(`picked ${f.title}. ${next.length} of 3.`)
    if (next.length === MAX_SEEDS) setTimeout(() => announce('three. a fine trio. lock them in when ready.'), 700)
  }
  // the picked poster flies into its slot
  useLayoutEffect(() => {
    const p = pendingFly.current
    pendingFly.current = null
    if (!p || quiet()) return
    const slot = slotRefs.current[p.k]
    if (!slot) return
    const r1 = p.img.getBoundingClientRect()
    const r2 = slot.getBoundingClientRect()
    const c = p.img.cloneNode() as HTMLImageElement
    c.className = 'ob-flyer'
    c.removeAttribute('loading')
    Object.assign(c.style, { left: `${r1.left}px`, top: `${r1.top}px`, width: `${r1.width}px`, height: `${r1.height}px` })
    document.body.append(c)
    slot.classList.add('incoming')
    const dx = r2.left - r1.left
    const dy = r2.top - r1.top
    const sx = r2.width / r1.width
    const sy = r2.height / r1.height
    const a = c.animate(
      [
        { transform: 'translate(0,0) rotate(0deg) scale(1,1)' },
        { transform: `translate(${dx * 0.45}px, ${dy * 0.45 - 70}px) rotate(-12deg) scale(${(1 + sx) / 1.7}, ${(1 + sy) / 1.7})`, offset: 0.5 },
        { transform: `translate(${dx}px, ${dy}px) rotate(${SLOT_TILT[p.k]}deg) scale(${sx}, ${sy})` },
      ],
      { duration: 640, easing: 'cubic-bezier(.35,.6,.2,1)' },
    )
    const done = () => {
      c.remove()
      slot.classList.remove('incoming', 'land')
      void slot.offsetWidth
      slot.classList.add('land')
    }
    a.onfinish = done
    a.oncancel = done
    const watchdog = setTimeout(done, 1200)
    a.finished.then(() => clearTimeout(watchdog)).catch(() => undefined)
  }, [picks])

  /* ---------- 4 · import ---------- */
  const st = useImportState()
  const [asked, setAsked] = useState(false)
  const [found, setFound] = useState<{ kind: string; path: string; rows: number }[]>([])
  const fileRef = useRef<HTMLInputElement>(null)
  const sheetRef = useRef(sheet)
  useEffect(() => {
    sheetRef.current = sheet
  }, [sheet])
  const closeSheet = useCallback((after?: () => void) => {
    if (!sheetRef.current) return
    const end = () => {
      setSheet(null)
      after?.()
    }
    if (quiet()) return end()
    setSheet('out')
    setTimeout(end, 260)
  }, [])
  const [sheetKind, setSheetKind] = useState<SheetKind>('import')
  const sheetKindRef = useRef(sheetKind)
  useEffect(() => {
    sheetKindRef.current = sheetKind
  }, [sheetKind])
  const openSheet = (k: SheetKind) => {
    sheetKindRef.current = k
    setSheetKind(k)
    setSheet('open')
  }
  const closeSheetRef = useRef(() => closeSheet(() => document.getElementById(SHEET_OPENER[sheetKindRef.current])?.focus({ preventScroll: true })))
  const onFiles = async (files: File[]) => {
    closeSheet()
    setAsked(true)
    setFound([])
    await pickFiles(files)
    const now = getImportState()
    if (now.s !== 'ready') return
    setFound(now.read.found)
    void startImport()
  }
  // desktop: drop the export anywhere. Any file dropped here is caught, or the browser would leave for it.
  const [dropping, setDropping] = useState(false)
  const hasFiles = (e: RDragEvent) => [...e.dataTransfer.types].includes('Files')
  const onDragOver = (e: RDragEvent) => {
    if (!hasFiles(e)) return
    e.preventDefault()
    setDropping(true)
  }
  const onDragLeave = (e: RDragEvent) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropping(false)
  }
  const onDrop = (e: RDragEvent) => {
    if (!hasFiles(e)) return
    e.preventDefault()
    setDropping(false)
    const files = [...e.dataTransfer.files]
    const s = getImportState().s
    if (!files.length || s === 'reading' || s === 'running' || s === 'done') return
    go(HISTORY)
    void onFiles(files)
  }
  const paused = useRatePause(st.s === 'running')
  const importing = st.s === 'reading' || st.s === 'running' || st.s === 'done' || (asked && st.s === 'error')
  const showChoice = !importing || st.s === 'error'
  let pct = 0.04
  let label = 'reading your export…'
  if (st.s === 'running') {
    const p = st.progress
    const r = p.total ? p.done / p.total : 1
    pct = p.phase === 'matching' ? 0.04 + r * 0.76 : 0.8 + r * 0.2
    label = paused ? 'tmdb asked for a breather…' : p.phase === 'matching' ? `matching · ${p.done.toLocaleString('en-GB')} of ${p.total.toLocaleString('en-GB')}` : 'saving to your diary…'
  } else if (st.s === 'done') {
    pct = 1
    label = 'all home.'
  }
  const imported = st.s === 'done'
  useEffect(() => {
    if (st.s === 'done' && asked) announce(`import finished. ${doneLine(st)}`)
  }, [st, asked])

  /* ---------- 5 · account ---------- */
  const online = useOnline()
  const [busy, setBusy] = useState<null | 'google' | 'user' | 'local'>(null)
  const [acctErr, setAcctErr] = useState<string | null>(null)
  const [choosing, setChoosing] = useState(false) // "sign in instead" after picking this phone
  const [uMode, setUMode] = useState<'signup' | 'signin'>('signup')
  const [uName, setUName] = useState('')
  const [uPass, setUPass] = useState('')
  const [uErr, setUErr] = useState<{ username?: string; password?: string; form?: string }>({})
  const [lName, setLName] = useState('')
  const [lErr, setLErr] = useState<string | null>(null)
  const importBusy = st.s === 'reading' || st.s === 'running'
  const shownErr = acctErr ?? rt.authError
  const toNext = () => {
    hasAcctRef.current = true
    setChoosing(false)
    closeSheet(() => go(ACCT + 1))
  }
  const google = async () => {
    setAcctErr(null)
    setBusy('google')
    try {
      sessionStorage.setItem(RESUME_KEY, JSON.stringify({ picks, fresh, from } satisfies Resume))
    } catch {
      /* the picks are also saved below */
    }
    try {
      if (picks.length) await saveLovedSeeds(picks).catch(() => undefined)
      await signInWithGoogle(`${paths.welcome}?step=${ACCT + 1}`)
      // the browser now leaves for Google and comes back to this card
    } catch (e) {
      setAcctErr(e instanceof Error ? e.message : String(e))
      setBusy(null)
    }
  }
  const submitUser = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    setUErr({})
    setBusy('user')
    try {
      if (uMode === 'signup') await signUpWithUsername(uName, uPass)
      else await signInWithUsername(uName, uPass)
      setBusy(null)
      setUPass('')
      toast(uMode === 'signup' ? 'account made. your diary syncs from here.' : 'signed in. syncing your diary.')
      toNext()
    } catch (err) {
      if (err instanceof FieldError) setUErr({ [err.field]: err.message })
      else setUErr({ form: err instanceof Error ? err.message : String(err) })
      setBusy(null)
    }
  }
  const submitLocal = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    const er = nameError(lName)
    if (er) {
      setLErr(er)
      return
    }
    setBusy('local')
    try {
      await setLocalAccount(lName)
      setBusy(null)
      toNext()
    } catch {
      setLErr("couldn't save that. try again?")
      setBusy(null)
    }
  }
  const device = deviceWord()
  const who = rt.user ? (rt.user.username ?? rt.user.email ?? 'you') : (local?.name ?? '')
  const showChoices = configured && !rt.user && (!local || choosing)

  /* ---------- 6 · done ---------- */
  const shown = picks.length ? picks : base.slice(0, 3)
  const stat = imported ? `${plural(st.summary.created, 'entry', 'entries')} already on your shelf.` : fresh ? 'a blank page. very auteur of you.' : ''

  const card = (k: number) => ({
    ref: (el: HTMLElement | null) => void (cards.current[k] = el),
    'aria-roledescription': 'step',
    inert: k !== i,
    'data-k': k,
  })

  return (
    <div className="ob" ref={rootRef} onDragOver={onDragOver} onDragLeave={onDragLeave} onDrop={onDrop}>
      <p className="desk-hint" aria-hidden="true">
        <b>Love, Cinema</b> · setting up <span>drag, fling, or use ← →</span>
      </p>
      <main
        className="stage"
        id="stage"
        aria-roledescription="carousel"
        aria-label="Set up Love, Cinema"
        ref={stageRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onClick={onStageClick}
      >
        <div className="track" id="track" ref={trackRef}>
          {/* 1 · HELLO */}
          <section className={`card light c1${i === 0 ? ' is-active' : ''}`} aria-label="Step 1 of 6: hello" {...card(0)}>
            <div className="cin">
            <Bar step={0} onMenu={onMenu} onStep={go} last={hasAccount ? N - 1 : ACCT} />
            <Giant as="h1" text="wait." fit={0.98} max={300} maxD={420} />
            <div className="art art-arch">
              <div className="art-in">
                <div className="arch-shadow" />
                <div className="arch">
                  <FadeImg src={backdropUrl(ART.arch, 'w1280')} alt="Still from In the Mood for Love" />
                </div>
              </div>
            </div>
            <Badge text="a diary for films & tv ✶ a diary for films & tv ✶ " />
            <p className="caption">
              you've been watching films and not writing them&nbsp;down?
              <br />
              <br />
              like, none of them? not even the good ones?
            </p>
            <nav className="nav" aria-label="Step navigation">
              <button className="btn ghost" type="button" onClick={skip}>
                skip setup
              </button>
              <Next label="let's go" />
            </nav>
            </div>
            <div className="dim" aria-hidden="true" />
          </section>

          {/* 2 · COLOURS */}
          <section className={`card dark c2${i === 1 ? ' is-active' : ''}`} aria-label="Step 2 of 6: pick your colours" {...card(1)}>
            <div className="cin">
            <Bar step={1} onMenu={onMenu} onStep={go} last={hasAccount ? N - 1 : ACCT} />
            <Giant as="h2" text="mood?" fit={0.86} max={300} />
            <div className="art art-circle">
              <div className="art-in">
                <div className="circle-ring" />
                <div className="circle">
                  <FadeImg src={backdropUrl(ART.circle, 'w1280')} alt="Still from Spirited Away, tinted in your two colours" />
                </div>
              </div>
            </div>
            <p className="caption">
              every film has a look.
              <br />
              your diary should too.
              <br />
              <br />
              pick a pairing. swap it whenever.
            </p>
            <div className="swatches" role="group" aria-label="Colour pairings">
              {PALETTES.map((p, k) => (
                <button
                  type="button"
                  className="swatch"
                  key={p.name}
                  style={{ ['--sp' as string]: p.paper, ['--si' as string]: p.ink, ['--so' as string]: p.pop, ['--k' as string]: k }}
                  aria-pressed={k === settings.palette}
                  aria-label={`${p.name}: ${p.blurb}`}
                  onClick={(e) => pickPair(k, e.currentTarget)}
                >
                  <span className="chips" aria-hidden="true">
                    <i />
                    <i />
                  </span>
                  <span className="nm" aria-hidden="true">
                    {p.name}
                  </span>
                  <span className="bl" aria-hidden="true">
                    {p.blurb}
                  </span>
                  <span className="ck" aria-hidden="true">
                    ✓
                  </span>
                </button>
              ))}
            </div>
            <nav className="nav" aria-label="Step navigation">
              <Back />
              <Next label="this one" />
            </nav>
            </div>
            <div className="dim" aria-hidden="true" />
          </section>

          {/* 3 · THREE FILMS */}
          <section className={`card light c3${i === 2 ? ' is-active' : ''}`} aria-label="Step 3 of 6: three films you love" {...card(2)}>
            <div className="cin">
            <Bar step={2} onMenu={onMenu} onStep={go} last={hasAccount ? N - 1 : ACCT} />
            <Giant as="h2" text="three." fit={0.94} max={300} maxD={184} />
            <p className="caption">three films you'd defend in a car park at 2am. no pressure.</p>
            <div className="slots">
              {[0, 1, 2].map((k) => {
                const f = picks[k]
                return (
                  <button
                    type="button"
                    key={k}
                    ref={(el) => void (slotRefs.current[k] = el)}
                    className={`slot${f ? ' filled' : ''}`}
                    style={{ ['--sr' as string]: `${SLOT_TILT[k]}deg` }}
                    tabIndex={-1}
                    aria-hidden="true"
                    onClick={() => f && setPicks(picks.filter((p) => p.key !== f.key))}
                  >
                    {f ? <img alt="" src={posterUrl(f.posterPath, 'w185') ?? undefined} /> : null}
                  </button>
                )
              })}
            </div>
            <div className="search">
              <label className="sr-only" htmlFor="ob-q">
                Search films
              </label>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="10.5" cy="10.5" r="6.2" fill="none" stroke="currentColor" strokeWidth="2.4" />
                <path d="M15.3 15.3 20 20" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
              </svg>
              <input id="ob-q" type="search" placeholder="search any film…" autoComplete="off" spellCheck={false} value={q} onChange={(e) => setQ(e.target.value)} />
              <button
                className="clear"
                type="button"
                aria-label="Clear search"
                hidden={!q}
                onClick={() => {
                  setQ('')
                  document.getElementById('ob-q')?.focus()
                }}
              >
                ×
              </button>
            </div>
            <p className="sr-only" aria-live="polite">
              {searchStatus}
            </p>
            <div
              className={`grid-wrap${loading ? ' loading' : ''}`}
              onScroll={() => {
                touched.current = true
              }}
            >
              <div className={`grid${settled ? ' settled' : ''}`} role="group" aria-label="Films to pick from">
                {searching && search.isError ? (
                  <p className="empty">{list.length ? "can't reach the film archive right now, so these are from the shelf we already had." : "can't reach the film archive right now. try again in a sec?"}</p>
                ) : null}
                {list.length === 0 && searching && !loading && !search.isError ? <p className="empty">nothing by that name. try another spelling?</p> : null}
                {list.map((f, k) => {
                  const at = picks.findIndex((p) => p.key === f.key)
                  return (
                    <button
                      type="button"
                      className="poster"
                      key={f.key}
                      style={{ ['--r' as string]: `${rot(f.tmdbId).toFixed(2)}deg`, ['--k' as string]: k }}
                      aria-pressed={at >= 0}
                      aria-label={`${f.title}${f.year ? ` (${f.year})` : ''}`}
                      onClick={(e) => {
                        touched.current = true
                        onPoster(f, e.currentTarget)
                      }}
                    >
                      <span className="pimg">
                        <img alt="" loading="lazy" src={posterUrl(f.posterPath, 'w342') ?? undefined} />
                      </span>
                      <span className="pt" aria-hidden="true">
                        {f.title}
                      </span>
                      <span className="pn" aria-hidden="true">
                        {at >= 0 ? at + 1 : ''}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
            <nav className="nav" aria-label="Step navigation">
              <Back />
              <span className="counter" ref={counterRef} aria-live="polite">
                <b>{picks.length}</b> of 3
              </span>
              <Next label={picks.length === MAX_SEEDS ? 'lock in' : 'skip'} />
            </nav>
            </div>
            <div className="dim" aria-hidden="true" />
          </section>

          {/* 4 · HISTORY */}
          <section className={`card dark c4${i === 3 ? ' is-active' : ''}`} aria-label="Step 4 of 6: bring your history" {...card(3)}>
            <div className="cin">
            <Bar step={3} onMenu={onMenu} onStep={go} last={hasAccount ? N - 1 : ACCT} />
            <Giant as="h2" text="any|exes?" fit={0.8} max={300} maxD={180} />
            <div className="art art-strip">
              <div className="art-in">
                <div className="strip">
                  {ART.strip.map((p, k) => (
                    <div className="frame" key={p}>
                      <FadeImg src={backdropUrl(p, 'w780')} alt={`Still from 12 Angry Men, frame ${k + 1}`} />
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <p className="caption">
              other film diaries, we mean.
              <br />
              <br />
              bring your letterboxd history: every rating, rewatch and half-star.
            </p>
            <div className={`import${dropping ? ' over' : ''}`}>
              {showChoice ? (
                <div className="import-choice">
                  {/* desktop only */}
                  <div className="drop">
                    <p className="drop-t">{dropping ? 'let go.' : 'drop it here.'}</p>
                    <p className="drop-s">the .zip from letterboxd → settings → data → export your data.</p>
                  </div>
                  {st.s === 'error' && (
                    <p className="ob-err" role="alert">
                      {st.message}
                    </p>
                  )}
                  <button className="btn primary wide" type="button" id="btn-import" onClick={() => openSheet('import')}>
                    import from letterboxd <span className="arr" aria-hidden="true">↑</span>
                  </button>
                  <button
                    className="btn ghost wide"
                    type="button"
                    onClick={() => {
                      setFresh(true)
                      go(N - 1)
                    }}
                  >
                    start fresh
                  </button>
                </div>
              ) : (
                <div className="import-progress">
                  <div className="ip-head">
                    <span aria-live="polite">{label}</span>
                    <span>{Math.round(pct * 100)}%</span>
                  </div>
                  <div className="ip-bar" role="progressbar" aria-label="Import progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct * 100)}>
                    <i style={{ transform: `scaleX(${pct})` }} />
                  </div>
                  <ul className="ip-log">
                    {st.s === 'done' ? (
                      <>
                        <li className="big">{doneLine(st)}</li>
                        {st.summary.unmatched.length > 0 && (
                          <li className="note">
                            {plural(st.summary.unmatched.length, 'film')} couldn't be matched. sort {st.summary.unmatched.length === 1 ? 'it' : 'them'} out later in settings → your data.
                          </li>
                        )}
                      </>
                    ) : (
                      found.map((f) => (
                        <li key={f.kind}>
                          <span>✓ {f.path.replace(/^.*[\\/]/, '')}</span>
                          <b>{plural(f.rows, 'row')}</b>
                        </li>
                      ))
                    )}
                  </ul>
                </div>
              )}
            </div>
            {sheet && sheetKind === 'import' ? (
              <>
                <div className="sheet-scrim" onClick={() => closeSheet()} />
                <div className={`sheet${sheet === 'out' ? ' out' : ''}`} role="dialog" aria-modal="true" aria-labelledby="sheet-title">
                  <p className="sheet-k">letterboxd → settings → data → export your data</p>
                  <h3 id="sheet-title">pick your export</h3>
                  <button className="file" type="button" autoFocus onClick={() => fileRef.current?.click()}>
                    <span className="file-ico" aria-hidden="true">
                      zip
                    </span>
                    <span className="file-name">
                      the letterboxd .zip, or its csvs
                      <small>usually in downloads</small>
                    </span>
                  </button>
                  <button className="btn ghost wide sheet-cancel" type="button" onClick={() => closeSheetRef.current()}>
                    cancel
                  </button>
                </div>
              </>
            ) : null}
            <input
              ref={fileRef}
              type="file"
              multiple
              hidden
              accept={IMPORT_ACCEPT}
              onChange={(e) => {
                const files = [...(e.target.files ?? [])]
                e.target.value = ''
                if (files.length) void onFiles(files)
              }}
            />
            <nav className="nav" aria-label="Step navigation">
              <Back />
              <Next label={importing && st.s !== 'error' ? 'next' : 'skip'} />
            </nav>
            </div>
            <div className="dim" aria-hidden="true" />
          </section>

          {/* 5 · ACCOUNT */}
          <section className={`card light c6${i === ACCT ? ' is-active' : ''}`} aria-label="Step 5 of 6: your account" {...card(ACCT)}>
            <div className="cin">
            <Bar step={ACCT} onMenu={onMenu} onStep={go} last={hasAccount ? N - 1 : ACCT} />
            <Giant as="h2" text="whose|diary?" fit={0.9} max={300} maxD={166} />
            <div className="art art-ticket" aria-hidden="true">
              <div className="art-in">
                <div className="ticket">
                  <span className="tk-k">admit one</span>
                  <span className="tk-name">{who || 'you'}</span>
                  <span className="tk-row">
                    <span>row a</span>
                    <span>seat 1</span>
                  </span>
                </div>
              </div>
            </div>
            <div className="acct">
              {configured && !rt.authReady ? (
                <p className="acct-cap">checking your sign-in…</p>
              ) : rt.user ? (
                <div className="acct-done" role="status">
                  <p className="acct-who">
                    <span className="acct-ck" aria-hidden="true">✓</span> {who}
                  </p>
                  <p className="acct-cap">signed in with {rt.user.method}. your diary syncs to every device you sign in on.</p>
                </div>
              ) : local && !choosing ? (
                <div className="acct-done" role="status">
                  <p className="acct-who">
                    <span className="acct-ck" aria-hidden="true">✓</span> {local.name}
                  </p>
                  <p className="acct-cap">kept on this {device} only. back it up any time in settings → account.</p>
                  {configured && (
                    <button className="btn ghost wide" type="button" onClick={() => setChoosing(true)}>
                      sign in instead
                    </button>
                  )}
                </div>
              ) : (
                <>
                  <p className="acct-cap" hidden={choosing}>
                    {configured
                      ? `sign in and your diary follows you to every device. or keep it on this ${device}: just a name, nothing leaves.`
                      : "sync isn't set up on this copy, so your diary stays on this device. what should we call you?"}
                  </p>
                  {shownErr && (
                    <p className="ob-err" role="alert">
                      {shownErr}
                    </p>
                  )}
                  {!online && configured && <p className="ob-err">you're offline. signing in needs a connection; this {device} works now.</p>}
                  {showChoices && (
                    <>
                      <button className="btn primary wide" type="button" onClick={() => void google()} disabled={!online || busy != null || importBusy}>
                        <svg className="g-ico" viewBox="0 0 24 24" aria-hidden="true">
                          <path d="M21.6 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.4a4.6 4.6 0 0 1-2 3v2.5h3.2c1.9-1.7 3-4.3 3-7.3Z" />
                          <path d="M12 22c2.7 0 5-.9 6.6-2.4l-3.2-2.5c-.9.6-2 1-3.4 1-2.6 0-4.8-1.8-5.6-4.1H3.1v2.6A10 10 0 0 0 12 22Z" />
                          <path d="M6.4 14c-.2-.6-.3-1.3-.3-2s.1-1.4.3-2V7.4H3.1a10 10 0 0 0 0 9.2L6.4 14Z" />
                          <path d="M12 5.9c1.5 0 2.8.5 3.8 1.5l2.9-2.9A10 10 0 0 0 3.1 7.4L6.4 10c.8-2.3 3-4.1 5.6-4.1Z" />
                        </svg>
                        {busy === 'google' ? 'opening google…' : 'continue with google'}
                      </button>
                      <button className="btn ghost wide" type="button" id="btn-user" onClick={() => openSheet('user')} disabled={!online || busy != null}>
                        username + password
                      </button>
                      {importBusy && <p className="acct-note">google opens once the import finishes.</p>}
                      <p className="acct-or" aria-hidden="true">
                        <span>or</span>
                      </p>
                    </>
                  )}
                  <button
                    className={`btn wide ${showChoices ? 'dashed' : 'primary'}`}
                    type="button"
                    id="btn-local"
                    onClick={() => {
                      setLName(local?.name ?? '')
                      setLErr(null)
                      openSheet('local')
                    }}
                    disabled={busy != null}
                  >
                    keep it on this {device}
                  </button>
                  {choosing && (
                    <button className="btn ghost wide" type="button" onClick={() => setChoosing(false)}>
                      cancel
                    </button>
                  )}
                </>
              )}
            </div>
            {sheet && sheetKind === 'user' ? (
              <>
                <div className="sheet-scrim" onClick={() => closeSheet()} />
                <form className={`sheet${sheet === 'out' ? ' out' : ''}`} role="dialog" aria-modal="true" aria-labelledby="user-title" onSubmit={(e) => void submitUser(e)} noValidate>
                  <p className="sheet-k">syncs to every device · no email needed</p>
                  <h3 id="user-title">{uMode === 'signup' ? 'make an account' : 'welcome back'}</h3>
                  <div className="tabs" role="group" aria-label="Username account">
                    <button type="button" aria-pressed={uMode === 'signup'} onClick={() => {
                        setUMode('signup')
                        setUErr({})
                      }}>
                      new here
                    </button>
                    <button type="button" aria-pressed={uMode === 'signin'} onClick={() => {
                        setUMode('signin')
                        setUErr({})
                      }}>
                      i have one
                    </button>
                  </div>
                  <label className="ob-field">
                    <span>username</span>
                    <input
                      autoFocus
                      value={uName}
                      onChange={(e) => setUName(e.target.value.toLowerCase())}
                      autoComplete="username"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      maxLength={20}
                      name="username"
                      aria-invalid={!!uErr.username}
                      aria-describedby="user-u-msg"
                    />
                    <small id="user-u-msg">{uErr.username ?? (uMode === 'signup' ? '3–20 characters: a–z, 0–9 and _' : '')}</small>
                  </label>
                  <label className="ob-field">
                    <span>password</span>
                    <input
                      type="password"
                      value={uPass}
                      onChange={(e) => setUPass(e.target.value)}
                      autoComplete={uMode === 'signup' ? 'new-password' : 'current-password'}
                      name="password"
                      aria-invalid={!!uErr.password}
                      aria-describedby="user-p-msg"
                    />
                    <small id="user-p-msg">{uErr.password ?? (uMode === 'signup' ? `at least ${PASSWORD_MIN} characters. there's no reset, so keep it safe.` : '')}</small>
                  </label>
                  {uErr.form && (
                    <p className="ob-err" role="alert">
                      {uErr.form}
                    </p>
                  )}
                  <button className="btn primary wide inv" type="submit" disabled={busy != null || !online}>
                    {busy === 'user' ? (uMode === 'signup' ? 'making it…' : 'signing in…') : uMode === 'signup' ? 'make my account' : 'sign in'}
                  </button>
                  <button className="btn ghost wide sheet-cancel" type="button" onClick={() => closeSheetRef.current()}>
                    cancel
                  </button>
                </form>
              </>
            ) : null}
            {sheet && sheetKind === 'local' ? (
              <>
                <div className="sheet-scrim" onClick={() => closeSheet()} />
                <form className={`sheet${sheet === 'out' ? ' out' : ''}`} role="dialog" aria-modal="true" aria-labelledby="local-title" onSubmit={(e) => void submitLocal(e)} noValidate>
                  <p className="sheet-k">only on this {device} · no sign-up</p>
                  <h3 id="local-title">what do we call you?</h3>
                  <label className="ob-field">
                    <span>your name</span>
                    <input
                      autoFocus
                      value={lName}
                      onChange={(e) => {
                        setLName(e.target.value)
                        setLErr(null)
                      }}
                      autoComplete="given-name"
                      maxLength={LOCAL_NAME_MAX}
                      name="name"
                      aria-invalid={!!lErr}
                      aria-describedby="local-msg"
                    />
                    <small id="local-msg">{lErr ?? 'it stays on this device. nothing is sent anywhere.'}</small>
                  </label>
                  <p className="sheet-note">
                    one copy means one risk: a lost {device} or cleared browser takes the diary with it. sign in later from settings → account and it's backed up.
                    {needsHomeScreen() ? ' on iphone, add love, cinema to your home screen (share → add to home screen) so safari keeps it.' : ''}
                  </p>
                  <button className="btn primary wide inv" type="submit" disabled={busy != null}>
                    {busy === 'local' ? 'saving…' : "that's me"}
                  </button>
                  <button className="btn ghost wide sheet-cancel" type="button" onClick={() => closeSheetRef.current()}>
                    cancel
                  </button>
                </form>
              </>
            ) : null}
            <nav className="nav" aria-label="Step navigation">
              <Back />
              {hasAccount ? <Next label="next" /> : <span className="acct-hint">pick one to carry on</span>}
            </nav>
            </div>
            <div className="dim" aria-hidden="true" />
          </section>

          {/* 6 · DONE */}
          <section className={`card dark c5${i === N - 1 ? ' is-active' : ''}`} aria-label="Step 6 of 6: done" {...card(N - 1)}>
            <div className="cin">
            <Bar step={N - 1} onMenu={onMenu} onStep={go} last={hasAccount ? N - 1 : ACCT} />
            <Giant as="h2" text="roll|it." fit={0.9} max={300} maxD={230} />
            <div className="art art-fan">
              <div className="art-in">
                {shown.slice(0, 3).map((p, k) => (
                  <div className="fan-p" key={p.key} style={{ ['--fx' as string]: FAN[k][0], ['--fy' as string]: FAN[k][1], ['--fr' as string]: FAN[k][2], ['--k' as string]: k }}>
                    <FadeImg src={posterUrl(p.posterPath, 'w342')} alt={`Poster for ${p.title}`} />
                  </div>
                ))}
              </div>
            </div>
            <div className="marquee" aria-hidden="true">
              <div className="mq-track">
                {Array.from({ length: wide ? 2 * Math.ceil(9 / shown.length) : 4 }, (_, r) => r).flatMap((r) => shown.map((p) => <MqItem key={`${r}-${p.key}`} film={p} enabled={i >= 3} />))}
              </div>
            </div>
            <p className="sr-only">{picks.length ? `your three: ${picks.map((p) => p.title).join(', ')}.` : ''}</p>
            <p className="caption">
              you're in{who ? `, ${who.split(/[ @]/)[0]}` : ''}. lights are down.
              <br />
              your first entry is whatever you watch tonight.
              {stat ? <span className="stat">{stat}</span> : null}
            </p>
            <nav className="nav" aria-label="Step navigation">
              <Back />
              <button className="btn primary" type="button" onClick={() => void finish(from)}>
                open my diary <span className="arr" aria-hidden="true">→</span>
              </button>
            </nav>
            </div>
            <div className="dim" aria-hidden="true" />
          </section>
        </div>
      </main>
    </div>
  )
}
