/**
 * /welcome: the five poster cards from mockups/d-onboarding, with real behaviour.
 *   1 "wait."      hello
 *   2 "mood?"      pick the app's ink pair (saved at once, squeegee reprint)
 *   3 "three."     pick three films you'd defend (classics + this week's trending via the proxy, live search);
 *                  they're saved as loved seeds (logic.ts LOVED_SEEDS_KEY), not as diary or watchlist rows
 *   4 "any exes?"  Letterboxd import with the real importer (progress, rate-limit pauses), or start fresh
 *   5 "roll it."   your three on a fan + marquee; "open my diary" sets meta onboarding.done and goes to /
 * Skip anywhere: the ≡ menu (start over / skip to the end / skip setup) and "skip setup" on the first card.
 * The card track is the mockup's hand-rolled spring with drag + fling (imperative, no re-render per frame);
 * hidden tabs and reduced motion settle instantly.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent as RMouseEvent, type PointerEvent as RPointerEvent } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { paths } from '../../lib/routes'
import { plural } from '../../lib/text'
import { backdropUrl, imageUrl, posterUrl, searchMovies, tmdb, useTrending, type MediaSummary } from '../../lib/tmdb'
import { Badge, Giant } from '../../look/type'
import { fitGiants } from '../../look/fit'
import { announce, haptic, reduce } from '../../look/motion'
import { menuOpen, openMenu } from '../../look/menuStore'
import { PALETTES, setPalette } from '../../look/palette'
import { toast } from '../../look/toastStore'
import { useSettings } from '../../settings/settings'
import { getImportState, pickFiles, startImport, useImportState } from '../data/importState'
import { doneLine, IMPORT_ACCEPT, useRatePause } from '../data/importUi'
import { completeOnboarding, MAX_SEEDS, safeReturnPath, saveLovedSeeds, togglePick } from './logic'
import { ART, CLASSICS, interleave, LOGOS } from './snapshot'
import './onboarding.css'

const N = 5
const STEP_NAMES = ['hello', 'pick your colours', 'three films you love', 'bring your history', 'done']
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

function FadeImg({ src, alt = '', className = 'duo fade', loading }: { src: string | null; alt?: string; className?: string; loading?: 'lazy' }) {
  const [ok, setOk] = useState(false)
  if (!src) return null
  return <img className={`${className}${ok ? ' ok' : ''}`} src={src} alt={alt} loading={loading} decoding="async" onLoad={() => setOk(true)} ref={(el) => void (el?.complete && el.naturalWidth && !ok && setOk(true))} />
}

function Bar({ step, onMenu }: { step: number; onMenu: (btn: HTMLButtonElement) => void }) {
  return (
    <header className="bar">
      <span className="wordmark">Intertitle</span>
      <ol className="ticks" aria-hidden="true">
        {Array.from({ length: N }, (_, j) => (
          <li key={j} className={j === step ? 'on' : j < step ? 'done' : undefined} />
        ))}
      </ol>
      <button className="menu-btn" type="button" aria-label="Menu" aria-haspopup="menu" onClick={(e) => onMenu(e.currentTarget)}>
        <span />
        <span />
      </button>
    </header>
  )
}

const Next = ({ label, onClick }: { label: string; onClick?: () => void }) => (
  <button className="btn primary" type="button" data-next="" onClick={onClick}>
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
  const from = (location.state as { from?: unknown } | null)?.from
  const startStep = clamp((parseInt(new URLSearchParams(location.search).get('step') ?? '', 10) || 1) - 1, 0, N - 1)
  const [settings] = useSettings()

  const [i, setI] = useState(startStep)
  const iRef = useRef(startStep)
  const [picks, setPicks] = useState<MediaSummary[]>([])
  const [fresh, setFresh] = useState(false)

  const rootRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLElement>(null)
  const trackRef = useRef<HTMLDivElement>(null)
  const cards = useRef<(HTMLElement | null)[]>([])

  /* ---------- the track: layout, spring, render (imperative) ---------- */
  const m = useRef({ cw: 375, ch: 812, gap: 14, step: 389, offset: 0, x: 0, v: 0, target: 0, running: false, lastT: 0, watchdog: 0 as ReturnType<typeof setTimeout> | 0 })
  const posFor = (n: number) => m.current.offset - n * m.current.step

  const render = useCallback(() => {
    const s = m.current
    const track = trackRef.current
    if (!track) return
    track.style.transform = `translate3d(${s.x.toFixed(2)}px,0,0)`
    const vc = innerWidth / 2
    const par = reduce() ? 0 : 1
    cards.current.forEach((c, k) => {
      if (!c) return
      const d = (s.x + k * s.step + s.cw / 2 - vc) / s.step
      c.style.setProperty('--d', (clamp(d, -2, 2) * par).toFixed(4))
      c.style.setProperty('--ad', Math.min(1, Math.abs(d)).toFixed(4))
    })
  }, [])

  const layout = useCallback(() => {
    const s = m.current
    const W = innerWidth
    const H = innerHeight
    if (W >= 900) {
      s.ch = Math.round(Math.min(812, H - 96))
      s.cw = Math.round((s.ch * 375) / 812)
      s.gap = 44
    } else {
      s.cw = W
      s.ch = H
      s.gap = 14
    }
    s.step = s.cw + s.gap
    s.offset = (W - s.cw) / 2
    const root = rootRef.current
    if (root) {
      root.style.setProperty('--cw', `${s.cw}px`)
      root.style.setProperty('--ch', `${s.ch}px`)
      root.style.setProperty('--gap', `${s.gap}px`)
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
    document.title = 'welcome · Intertitle'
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
    const min = posFor(N - 1)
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
    [picks, navigate],
  )
  const skip = () => void finish(safeReturnPath(from))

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
  const trending = useTrending('movie', 'week')
  const touched = useRef(false)
  const [base, setBase] = useState<MediaSummary[]>(() => interleave(CLASSICS, []))
  useEffect(() => {
    if (trending.data?.length && !touched.current) setBase(interleave(CLASSICS, trending.data))
  }, [trending.data])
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
    return [...CLASSICS, ...(trending.data ?? [])].filter((f, k, all) => f.posterPath && f.title.toLowerCase().includes(needle) && all.findIndex((g) => g.key === f.key) === k)
  }, [search.isError, dq, trending.data])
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
    c.className = 'ob-flyer duo'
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
  const closeSheetRef = useRef(() => closeSheet(() => document.getElementById('btn-import')?.focus({ preventScroll: true })))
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

  /* ---------- 5 · done ---------- */
  const shown = picks.length ? picks : base.slice(0, 3)
  const stat = imported ? `${plural(st.summary.created, 'entry', 'entries')} already on your shelf.` : fresh ? 'a blank page. very auteur of you.' : ''

  const card = (k: number) => ({
    ref: (el: HTMLElement | null) => void (cards.current[k] = el),
    'aria-roledescription': 'step',
    inert: k !== i,
    'data-k': k,
  })

  return (
    <div className="ob" ref={rootRef}>
      <p className="desk-hint" aria-hidden="true">
        <b>Intertitle</b> · setting up <span>drag, fling, or use ← →</span>
      </p>
      <main
        className="stage"
        id="stage"
        aria-roledescription="carousel"
        aria-label="Set up Intertitle"
        ref={stageRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onClick={onStageClick}
      >
        <div className="track" id="track" ref={trackRef}>
          {/* 1 · HELLO */}
          <section className={`card light c1${i === 0 ? ' is-active' : ''}`} aria-label="Step 1 of 5: hello" {...card(0)}>
            <Bar step={0} onMenu={onMenu} />
            <Giant as="h1" text="wait." fit={0.98} max={300} />
            <div className="art art-arch">
              <div className="art-in">
                <div className="arch-shadow" />
                <div className="arch">
                  <FadeImg src={backdropUrl(ART.arch, 'w1280')} alt="Screen-printed still from In the Mood for Love" />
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
            <div className="dim" aria-hidden="true" />
          </section>

          {/* 2 · COLOURS */}
          <section className={`card dark c2${i === 1 ? ' is-active' : ''}`} aria-label="Step 2 of 5: pick your colours" {...card(1)}>
            <Bar step={1} onMenu={onMenu} />
            <Giant as="h2" text="mood?" fit={0.86} max={300} />
            <div className="art art-circle">
              <div className="art-in">
                <div className="circle-ring" />
                <div className="circle">
                  <FadeImg src={backdropUrl(ART.circle, 'w1280')} alt="Screen-printed still from Spirited Away" />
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
            <div className="dim" aria-hidden="true" />
          </section>

          {/* 3 · THREE FILMS */}
          <section className={`card light c3${i === 2 ? ' is-active' : ''}`} aria-label="Step 3 of 5: three films you love" {...card(2)}>
            <Bar step={2} onMenu={onMenu} />
            <Giant as="h2" text="three." fit={0.94} max={300} />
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
                        <img className="duo" alt="" loading="lazy" src={posterUrl(f.posterPath, 'w342') ?? undefined} />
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
            <div className="dim" aria-hidden="true" />
          </section>

          {/* 4 · HISTORY */}
          <section className={`card dark c4${i === 3 ? ' is-active' : ''}`} aria-label="Step 4 of 5: bring your history" {...card(3)}>
            <Bar step={3} onMenu={onMenu} />
            <Giant as="h2" text="any|exes?" fit={0.8} max={300} />
            <div className="art art-strip">
              <div className="art-in">
                <div className="strip">
                  {ART.strip.map((p, k) => (
                    <div className="frame" key={p}>
                      <FadeImg src={backdropUrl(p, 'w780')} alt={`Screen-printed still from 12 Angry Men, frame ${k + 1}`} />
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
            <div className="import">
              {showChoice ? (
                <div className="import-choice">
                  {st.s === 'error' && (
                    <p className="ob-err" role="alert">
                      {st.message}
                    </p>
                  )}
                  <button className="btn primary wide" type="button" id="btn-import" onClick={() => setSheet('open')}>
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
            {sheet ? (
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
            <div className="dim" aria-hidden="true" />
          </section>

          {/* 5 · DONE */}
          <section className={`card light c5${i === 4 ? ' is-active' : ''}`} aria-label="Step 5 of 5: done" {...card(4)}>
            <Bar step={4} onMenu={onMenu} />
            <Giant as="h2" text="roll|it." fit={0.9} max={300} />
            <div className="art art-fan">
              <div className="art-in">
                {shown.slice(0, 3).map((p, k) => (
                  <div className="fan-p" key={p.key} style={{ ['--fx' as string]: FAN[k][0], ['--fy' as string]: FAN[k][1], ['--fr' as string]: FAN[k][2], ['--k' as string]: k }}>
                    <FadeImg src={posterUrl(p.posterPath, 'w342')} alt={`Screen-printed poster for ${p.title}`} />
                  </div>
                ))}
              </div>
            </div>
            <div className="marquee" aria-hidden="true">
              <div className="mq-track">
                {[0, 1, 2, 3].flatMap((r) => shown.map((p) => <MqItem key={`${r}-${p.key}`} film={p} enabled={i >= 3} />))}
              </div>
            </div>
            <p className="sr-only">{picks.length ? `your three: ${picks.map((p) => p.title).join(', ')}.` : ''}</p>
            <p className="caption">
              you're in. lights are down.
              <br />
              your first entry is whatever you watch tonight.
              {stat ? <span className="stat">{stat}</span> : null}
            </p>
            <nav className="nav" aria-label="Step navigation">
              <Back />
              <button className="btn primary" type="button" onClick={() => void finish(paths.today)}>
                open my diary <span className="arr" aria-hidden="true">→</span>
              </button>
            </nav>
            <div className="dim" aria-hidden="true" />
          </section>
        </div>
      </main>
    </div>
  )
}
