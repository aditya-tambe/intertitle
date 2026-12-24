/**
 * The "tonight?" deck (mockup today.js deckHTML + renderDeck + wireDeck): a stack of posters from the watchlist with
 * a suggestion (forYou.ts) every third card. Right = tonight (pins it, adds it to the watchlist, files the card into the
 * ticket stub under the heading), left = not tonight (a watchlist card: gone for this session; a suggestion: "not for
 * me", for good, hidden.ts, with undo), ↑ / "seen it" = open the log sheet for it, already on "some time ago". Drag with velocity, buttons, or ← → ↑ on a focused deck; Backspace / ⌘Z undo. Once tonight is set the deck
 * settles ("sorted. enjoy.") until you ask to keep swiping.
 *
 * Cards are React elements; the flights (throw, file-into-stub, flick up) use a fixed-position clone so React can
 * drop the real card straight away. Every flight has a timer fallback: hidden tabs pause animations.
 */
import { useEffect, useLayoutEffect, useReducer, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { cacheSummary } from '../../db/media'
import { posterUrl } from '../../lib/tmdb'
import { detailPathForKey } from '../../lib/routes'
import { setTonight } from '../../look/filmDay'
import { presetLog } from '../log/keep'
import { hideSuggestion } from './hidden'
import { Icon } from '../../look/Icon'
import { animOK, announce, clamp, haptic, SOFT, SPRING, wob } from '../../look/motion'
import { useOverlay } from '../../look/overlay'
import { toast } from '../../look/toastStore'
import { Giant, Img } from '../../look/type'
import { cardMeta, deckOrder, metaFor, type TitleInfo } from './logic'
import type { TodayData } from './useToday'
import { jumpPending } from '../../components/shortcuts'

type Dir = 'l' | 'r' | 'u'
interface Gone {
  key: string
  dir: Dir
  /**
   * right swipes: restores the previous pin (and takes the film back off the watchlist if we added it);
   * left on a suggestion: takes back "not for me"
   */
  undo?: () => Promise<void>
}

/* session-scoped (survives leaving Today and coming back; a reload starts over) */
const session = {
  removed: new Set<string>(),
  front: [] as string[],
  gone: [] as Gone[],
  /** you asked to keep swiping after tonight was set */
  live: false,
}

const lower = (t: TitleInfo | undefined) => (t?.title ?? 'that').toLowerCase()
/** a suggestion card (forYou.ts), not one from your watchlist */
const isSuggestion = (d: TodayData, k: string) => !d.watchlist.some((w) => w.mediaKey === k)

function flyer(el: HTMLElement, rect: DOMRect, cur: string): HTMLElement {
  const f = el.cloneNode(true) as HTMLElement
  f.classList.add('dc-fly')
  f.classList.remove('dragging', 'pos1', 'lean-l', 'lean-r', 'lean-u')
  f.setAttribute('aria-hidden', 'true')
  Object.assign(f.style, {
    position: 'fixed',
    left: `${rect.left}px`,
    top: `${rect.top}px`,
    width: `${rect.width}px`,
    height: `${rect.height}px`,
    right: 'auto',
    bottom: 'auto',
    transform: cur === 'none' ? 'none' : cur,
    transition: 'none',
    zIndex: '70',
    margin: '0',
    visibility: 'visible',
  })
  document.body.append(f)
  return f
}

export function Deck({ d }: { d: TodayData }) {
  const [, bump] = useReducer((x: number) => x + 1, 0)
  /** a card on its way into the stub */
  const [landing, setLanding] = useState<string | null>(null)
  /** the stub keeps showing a just-landed film until the pin arrives from the database */
  const [hold, setHold] = useState<string | null>(null)
  const deckRef = useRef<HTMLDivElement>(null)
  const rootRef = useRef<HTMLElement>(null)
  const busy = useRef(false)
  const dragged = useRef(false)
  const incoming = useRef<Gone | null>(null)
  const dealIn = useRef(false)
  const flight = useRef<{ fly: HTMLElement; rect: DOMRect; cur: string; key: string; wrapTop: number; wasOn: boolean } | null>(null)
  const o = useOverlay()
  const navigate = useNavigate()

  const pin = d.pin
  const pinned = !!(pin && pin.pinned)
  const settled = d.ready && pinned && !session.live && !landing
  const shown = landing ?? hold ?? (pinned && pin ? pin.key : null)
  // one "tonight" on the screen (AUDIT-PLAN D10): with tonight's pick printed above, the deck is its alternative
  const heading = shown && !landing ? 'tonight.' : d.tonight ? 'something else?' : 'tonight?'

  const order = d.ready
    ? deckOrder({ watchlist: d.watchOrder, suggested: d.suggestedKeys, seen: d.seen, removed: session.removed, front: session.front, tonight: d.tonight?.key }).filter((k) => !!d.info(k)?.title)
    : []
  const top = order.slice(0, 3)
  const fresh = d.ready && deckOrder({ watchlist: d.watchOrder, suggested: d.suggestedKeys, seen: d.seen, removed: new Set(), tonight: d.tonight?.key }).length > 0

  // latest values for the native listeners
  const live = useRef({ top, settled, d, o })
  live.current = { top, settled, d, o }

  useEffect(() => {
    if (hold && pin?.key === hold) setHold(null)
  }, [hold, pin?.key])

  const topCard = () => {
    const k = live.current.top[0]
    return k && deckRef.current ? deckRef.current.querySelector<HTMLElement>(`.dcard[data-key="${CSS.escape(k)}"]`) : null
  }
  const resetP = () => {
    const deck = deckRef.current
    if (!deck) return
    deck.style.transition = 'none'
    deck.style.setProperty('--p', '0')
    deck.classList.remove('dragging')
    requestAnimationFrame(() => {
      if (deckRef.current) deckRef.current.style.transition = ''
    })
  }

  /* ---------------- commits ---------------- */
  const commit = (dir: Dir, el: HTMLElement, v: { vx?: number; vy?: number; dx?: number; dy?: number } = {}) => {
    const { d, o } = live.current
    const k = live.current.top[0]
    const deck = deckRef.current
    if (!k || !deck || !el.isConnected) return
    const t = d.info(k)
    const cur = getComputedStyle(el).transform
    const rect = deck.getBoundingClientRect()
    el.getAnimations().forEach((a) => a.cancel())
    resetP()
    session.removed.add(k)
    session.front = session.front.filter((x) => x !== k)
    const motion = animOK()

    if (dir === 'l') {
      const g: Gone = { key: k, dir: 'l' }
      session.gone.push(g)
      haptic(8)
      if (isSuggestion(d, k)) {
        // a suggestion you turn down stays turned down (a watchlist card is only skipped for tonight)
        const name = lower(t)
        const hid = hideSuggestion(k)
        g.undo = () => hid.then((u) => u())
        hid.then(
          () => {
            toast(`not for me: ${name}.`, { undo: () => void undo(g), speak: `${t?.title ?? ''}: not for you. it won't be suggested again.` })
          },
          () => announce(`not tonight: ${t?.title ?? ''}`),
        )
      } else announce(`not tonight: ${t?.title ?? ''}`)
      if (motion) {
        const f = flyer(el, rect, cur)
        const vx = Math.abs(v.vx || 0)
        const endX = -Math.max(innerWidth, 600) * 1.15
        const endY = clamp((v.dy || 0) * 0.35 + (v.vy || 0) * 200, -240, 240)
        const rot = -clamp(Math.max(vx, 0.8) * 12, 10, 24)
        const dur = clamp(Math.abs(endX - (v.dx || 0)) / Math.max(vx, 0.9), 220, 480)
        f.animate([{ transform: f.style.transform }, { transform: `translate(${endX}px, ${endY}px) rotate(${rot}deg)` }], { duration: dur, easing: 'cubic-bezier(.25,.6,.4,1)', fill: 'forwards' })
        setTimeout(() => f.remove(), dur + 40)
      }
      el.style.visibility = 'hidden'
      bump()
      return
    }

    if (dir === 'u') {
      session.gone.push({ key: k, dir: 'u' })
      haptic(8)
      announce(`seen it: ${t?.title ?? ''}. log it.`)
      const s = d.summary(k)
      if (s) void cacheSummary(s).catch(() => undefined)
      // you've seen it, but not tonight: the sheet starts on "some time ago" (one tap to change)
      const go = () => {
        presetLog(k, { undated: true })
        o.openLog({ mediaKey: k })
      }
      el.style.visibility = 'hidden'
      bump()
      if (motion) {
        const f = flyer(el, rect, cur)
        f.animate([{ transform: f.style.transform, opacity: 1 }, { transform: `translateY(-110%) rotate(${el.style.getPropertyValue('--w') || '0deg'})`, opacity: 0 }], { duration: 300, easing: 'ease-in', fill: 'forwards' })
        setTimeout(() => {
          f.remove()
          go()
        }, 300)
      } else go()
      return
    }

    // right: tonight. The card files itself into the ticket stub under the heading.
    const wasOn = d.watchlist.some((w) => w.mediaKey === k)
    const s = d.summary(k)
    if (s) void cacheSummary(s).catch(() => undefined)
    el.style.visibility = 'hidden'
    if (motion) {
      busy.current = true
      const wrap = rootRef.current?.querySelector('.deck-wrap')
      const fly = flyer(el, rect, cur)
      fly.classList.add('lean-r')
      flight.current = { fly, rect, cur, key: k, wrapTop: wrap ? wrap.getBoundingClientRect().top : 0, wasOn }
      setLanding(k)
    } else {
      setHold(k)
      void land(k, wasOn)
    }
  }

  const land = async (k: string, wasOn: boolean) => {
    const { d } = live.current
    busy.current = false
    session.live = false
    setHold(k)
    setLanding(null)
    const g: Gone = { key: k, dir: 'r' }
    session.gone.push(g)
    try {
      g.undo = await setTonight(k, { add: true })
    } catch {
      /* the pin didn't save: undo just deals the card back */
    }
    const t = lower(d.info(k))
    toast(wasOn ? `tonight: ${t}.` : `on the list, and tonight: ${t}.`, { undo: () => void undo(g), speak: `tonight: ${t}` })
  }

  /* the flight into the stub, once the stub has rendered (landing) */
  useLayoutEffect(() => {
    const f = flight.current
    const root = rootRef.current
    if (!landing || !f || f.key !== landing || !root) return
    flight.current = null
    const stub = root.querySelector<HTMLElement>('#deck-stub')
    const wrap = root.querySelector<HTMLElement>('.deck-wrap')
    // the stub arriving above the deck (phone) would shove it: slide it down instead of jumping
    if (wrap) {
      const w1 = wrap.getBoundingClientRect().top
      if (Math.abs(f.wrapTop - w1) > 1) wrap.animate([{ transform: `translateY(${f.wrapTop - w1}px)` }, { transform: 'none' }], { duration: 460, easing: SOFT })
    }
    const tgt = (stub?.querySelector('.ds-img') ?? stub)?.getBoundingClientRect()
    let done = false
    const fin = () => {
      if (done) return
      done = true
      f.fly.remove()
      void land(f.key, f.wasOn)
    }
    if (!tgt || !tgt.height) {
      fin()
      return
    }
    const s = tgt.height / f.rect.height
    const tx = tgt.left + tgt.width / 2 - (f.rect.left + f.rect.width / 2)
    const ty = tgt.top + tgt.height / 2 - (f.rect.top + f.rect.height / 2)
    const a = f.fly.animate([{ transform: f.fly.style.transform }, { transform: `translate(${tx}px, ${ty}px) scale(${s.toFixed(3)}) rotate(-6deg)`, opacity: 0.9 }], { duration: 460, easing: SOFT, fill: 'forwards' })
    a.finished.then(fin, fin)
    setTimeout(fin, 900) // hidden panes pause animations: always land
  }, [landing]) // eslint-disable-line react-hooks/exhaustive-deps -- runs once per flight

  /* ---------------- the payoff: '?' becomes '.', the sticker stamps, the deck settles ---------------- */
  const prevSettled = useRef<boolean | null>(null)
  useEffect(() => {
    if (!d.ready) return
    const prev = prevSettled.current
    prevSettled.current = settled
    if (prev === null || !settled || prev) return
    const root = rootRef.current
    if (!root) return
    haptic([10, 30, 16])
    const title = d.info(pin?.key ?? '')?.title
    if (title) announce(`tonight: ${title}.`)
    // the buttons just went disabled: keep focus somewhere useful
    const ae = document.activeElement
    if (ae && ae.closest('.deck-act')) root.querySelector<HTMLElement>('[data-deck="more"]')?.focus({ preventScroll: true })
    if (!animOK()) return
    root.querySelector('.ds-stk')?.animate([{ transform: 'scale(1.6) rotate(-14deg)', opacity: 0 }, { transform: 'scale(1) rotate(-6deg)', opacity: 1 }], { duration: 380, easing: SPRING })
    const chs = root.querySelectorAll('#deck-h .ch')
    chs[chs.length - 1]?.animate([{ transform: 'translateY(.5em) rotate(-10deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 520, easing: SPRING })
    root.querySelector('.deck-done')?.animate([{ transform: 'translateY(14px) scale(.96)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 420, delay: 120, easing: SOFT, fill: 'backwards' })
  }, [settled, d.ready]) // eslint-disable-line react-hooks/exhaustive-deps -- on the transition only

  /* ---------------- cards dealt back in (undo, keep swiping) ---------------- */
  useLayoutEffect(() => {
    const deck = deckRef.current
    if (!deck) return
    const g = incoming.current
    if (g) {
      const el = deck.querySelector<HTMLElement>(`.dcard[data-key="${CSS.escape(g.key)}"]`)
      if (!el) {
        // a suggestion coming back from "not for me" turns up once the list has it again
        if (!live.current.top.includes(g.key) && !live.current.d.hidden.has(g.key)) incoming.current = null
        return
      }
      incoming.current = null
      if (!animOK()) return
      const from = g.dir === 'u' ? 'translate(0, -110%) rotate(-6deg)' : g.dir === 'r' ? 'translate(60%, -60%) scale(.4) rotate(-6deg)' : 'translate(-130%, -30px) rotate(-26deg)'
      el.animate([{ transform: from, opacity: 0.4 }, { transform: `translate(0,0) rotate(${el.style.getPropertyValue('--w')})`, opacity: 1 }], { duration: 620, easing: SPRING })
    } else if (dealIn.current) {
      dealIn.current = false
      const el = topCard()
      if (el && animOK()) el.animate([{ transform: 'translate(-130%, -30px) rotate(-26deg)', opacity: 0.4 }, { transform: `translate(0,0) rotate(${el.style.getPropertyValue('--w')})`, opacity: 1 }], { duration: 620, easing: SPRING })
    }
  })

  /* ---------------- actions ---------------- */
  // buttons and keys lean first, so you can see which way it's going
  const act = (dir: Dir) => {
    if (busy.current || live.current.settled) return
    const el = topCard()
    if (!el) return
    if (animOK()) {
      el.classList.add(dir === 'r' ? 'lean-r' : dir === 'l' ? 'lean-l' : 'lean-u')
      const w = el.style.getPropertyValue('--w') || '0deg'
      const to = dir === 'u' ? `translateY(-10px) rotate(${w})` : `translateX(${dir === 'r' ? 12 : -12}px) rotate(calc(${w} + ${dir === 'r' ? 6 : -6}deg))`
      el.animate([{ transform: `rotate(${w})` }, { transform: to }], { duration: 90, easing: 'ease-out', fill: 'forwards' })
      busy.current = true
      setTimeout(() => {
        busy.current = false
        commit(dir, el)
      }, 90)
    } else commit(dir, el)
  }

  const undo = async (target?: Gone) => {
    const { d } = live.current
    if (busy.current) return
    let g = target
    if (g) {
      const i = session.gone.indexOf(g)
      if (i < 0) return
      session.gone.splice(i, 1)
    } else g = session.gone.pop()
    if (!g) {
      toast('nothing to undo.')
      return
    }
    session.removed.delete(g.key)
    session.front = [g.key, ...session.front.filter((x) => x !== g.key)]
    if (g.dir === 'r') {
      session.live = true
      setHold(null)
    }
    await g.undo?.().catch(() => undefined)
    incoming.current = g
    bump()
    announce(`brought back ${d.info(g.key)?.title ?? ''}`)
  }

  const keepSwiping = () => {
    session.live = true
    dealIn.current = true
    bump()
    deckRef.current?.focus({ preventScroll: true })
  }

  const reshuffle = () => {
    session.removed.clear()
    session.front = []
    session.gone = []
    bump()
  }

  /* ---------------- drag ---------------- */
  useEffect(() => {
    const deck = deckRef.current
    if (!deck) return
    let drag: { el: HTMLElement; id: number; sx: number; sy: number; dx: number; dy: number; lock: 'x' | 'y' | null; s: [number, number, number][]; full: boolean } | null = null
    const down = (e: PointerEvent) => {
      dragged.current = false
      if (busy.current || live.current.settled || e.button !== 0) return
      const el = (e.target as Element).closest<HTMLElement>('.dcard')
      if (!el || el !== topCard()) return
      drag = { el, id: e.pointerId, sx: e.clientX, sy: e.clientY, dx: 0, dy: 0, lock: null, s: [[performance.now(), e.clientX, e.clientY]], full: false }
      deck.classList.add('dragging')
    }
    const move = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.id) return
      const dx = e.clientX - drag.sx
      const dy = e.clientY - drag.sy
      if (!drag.lock) {
        if (Math.hypot(dx, dy) < 6) return
        drag.lock = Math.abs(dx) > Math.abs(dy) * 0.8 ? 'x' : 'y'
        if (drag.lock === 'x') {
          dragged.current = true
          try {
            deck.setPointerCapture(e.pointerId)
          } catch {
            /* */
          }
          drag.el.classList.add('dragging')
        } else {
          deck.classList.remove('dragging')
          drag = null
          return
        }
      }
      e.preventDefault()
      drag.dx = dx
      drag.dy = dy
      const now = performance.now()
      drag.s.push([now, e.clientX, e.clientY])
      while (drag.s.length > 2 && now - drag.s[0][0] > 90) drag.s.shift()
      drag.el.style.transform = `translate(${dx}px, ${dy * 0.35}px) rotate(${dx * 0.06}deg)`
      drag.el.style.setProperty('--yes', clamp(dx / 110, 0, 1).toFixed(3))
      drag.el.style.setProperty('--no', clamp(-dx / 110, 0, 1).toFixed(3))
      const p = Math.min(1, Math.hypot(dx, dy) / 110)
      deck.style.setProperty('--p', p.toFixed(3))
      if (p >= 1 && !drag.full) {
        drag.full = true
        haptic(6)
      }
      if (p < 0.85) drag.full = false
    }
    const end = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.id) return
      const g = drag
      drag = null
      g.el.classList.remove('dragging')
      if (g.lock !== 'x') {
        deck.classList.remove('dragging')
        return
      }
      const a = g.s[0]
      const b = g.s[g.s.length - 1]
      const dt = b[0] - a[0]
      const vx = dt > 8 ? (b[1] - a[1]) / dt : 0
      const vy = dt > 8 ? (b[2] - a[2]) / dt : 0 // px/ms
      const go = e.type !== 'pointercancel' && (Math.abs(g.dx) > 110 || (Math.abs(vx) > 0.55 && Math.sign(vx) === Math.sign(g.dx) && Math.abs(g.dx) > 30))
      if (go) {
        commit(g.dx > 0 ? 'r' : 'l', g.el, { vx, vy, dx: g.dx, dy: g.dy })
        return
      }
      deck.classList.remove('dragging')
      deck.style.setProperty('--p', '0')
      const from = g.el.style.transform
      g.el.style.transform = ''
      g.el.style.setProperty('--yes', '0')
      g.el.style.setProperty('--no', '0')
      if (animOK() && from) g.el.animate([{ transform: from }, { transform: `translate(0,0) rotate(${g.el.style.getPropertyValue('--w')})` }], { duration: 650, easing: SPRING })
    }
    deck.addEventListener('pointerdown', down)
    deck.addEventListener('pointermove', move)
    deck.addEventListener('pointerup', end)
    deck.addEventListener('pointercancel', end)
    return () => {
      deck.removeEventListener('pointerdown', down)
      deck.removeEventListener('pointermove', move)
      deck.removeEventListener('pointerup', end)
      deck.removeEventListener('pointercancel', end)
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps -- reads live.current

  const onKey = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return
    if ((e.key === 'z' || e.key === 'Z') && (e.metaKey || e.ctrlKey)) {
      e.preventDefault()
      e.stopPropagation()
      void undo()
      return
    }
    if (e.key === 'Backspace') {
      e.preventDefault()
      void undo()
      return
    }
    if (e.metaKey || e.ctrlKey || e.altKey) return
    if (e.key === 'ArrowRight') {
      e.preventDefault()
      act('r')
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault()
      act('l')
    } else if (e.key === 'ArrowUp' || ((e.key === 's' || e.key === 'S') && !jumpPending())) {
      e.preventDefault()
      act('u')
    }
  }

  const onClick = (e: ReactMouseEvent) => {
    if (dragged.current) {
      dragged.current = false
      return
    }
    const c = (e.target as Element).closest<HTMLElement>('.dcard')
    if (c && c === topCard() && !settled && c.dataset.key) navigate(detailPathForKey(c.dataset.key))
  }

  /* ---------------- render ---------------- */
  const t0 = top[0] ? d.info(top[0]) : undefined
  const tonightTitle = shown ? d.info(shown)?.title : undefined
  const topSug = !!top[0] && isSuggestion(d, top[0])
  const label = settled
    ? `Tonight is sorted: ${tonightTitle ?? ''}.`
    : !top.length
      ? "Tonight suggestions: that's the lot."
      : `Tonight suggestions: ${t0?.title ?? ''}${topSug ? ', a suggestion' : ', from your watchlist'}. Swipe or use the arrow keys: right for tonight, left ${topSug ? "if it's not for you" : 'to skip'}, up if you've seen it.`
  const stubInfo = shown ? d.info(shown) : undefined

  return (
    <section className="blk dark deck-blk" aria-labelledby="deck-h" ref={rootRef}>
      <div className="deck-grid">
        <div className="deck-copy">
          <Giant as="h2" text={heading} fit={0.98} max={230} id="deck-h" />
          <div className={`deck-stub${landing ? ' landing' : ''}`} id="deck-stub" hidden={!shown} data-key={shown ?? undefined}>
            {shown ? <StubInner k={shown} t={stubInfo} /> : null}
          </div>
          {/* the buttons under the cards say what each swipe does (D11); the keys are in the deck's label */}
        </div>
        <div className="deck-wrap">
          <div
            className={`deck${settled ? ' settled' : ''}`}
            id="deck"
            ref={deckRef}
            tabIndex={0}
            role="group"
            aria-roledescription="card stack"
            aria-label={label}
            onKeyDown={onKey}
            onClick={onClick}
          >
            {top.map((k, pos) => {
              const t = d.info(k)
              return <DeckCard key={k} k={k} pos={pos} t={t} />
            })}
            {d.ready && !top.length ? (
              <div className="deck-empty">
                {session.removed.size || fresh ? (
                  <>
                    <p className="disp h3">that&rsquo;s the lot.</p>
                    <p className="cap">you&rsquo;ve seen or sorted the lot. go outside? or…</p>
                  </>
                ) : (
                  <>
                    <p className="disp h3">nothing to deal.</p>
                    <p className="cap">put a few films on your list and they&rsquo;ll turn up here.</p>
                  </>
                )}
                {fresh ? (
                  <button className="btn primary sm" type="button" data-deck="reshuffle" onClick={reshuffle}>
                    reshuffle <Icon name="shuffle" />
                  </button>
                ) : (
                  <button className="btn primary sm" type="button" data-open-search="">
                    find something <span className="arr" aria-hidden="true">→</span>
                  </button>
                )}
              </div>
            ) : null}
            {settled ? (
              <div className="deck-done">
                <p className="disp h3">sorted. enjoy.</p>
                <p className="cap">or keep swiping if you&rsquo;re feeling fickle.</p>
                <button className="btn ghost sm" type="button" data-deck="more" onClick={keepSwiping}>
                  keep swiping
                </button>
              </div>
            ) : null}
          </div>
          <div className="deck-act">
            <span className="dk-a">
              <button className="ibtn big" type="button" data-deck="skip" aria-label={topSug ? 'Not for me' : 'Skip'} disabled={settled || !top.length} onClick={() => act('l')}>
                <Icon name="x" />
              </button>
              <span className="dk-l" aria-hidden="true">{topSug ? 'not for me' : 'skip'}</span>
            </span>
            <span className="dk-a">
              {/* nothing swiped this session: nothing to bring back (session.gone changes always come with a bump()) */}
              <button className="ibtn" type="button" data-deck="undo" aria-label="Undo last swipe" disabled={!session.gone.length} onClick={() => void undo()}>
                <Icon name="undo" />
              </button>
              <span className="dk-l" aria-hidden="true">undo</span>
            </span>
            <span className="dk-a">
              <button className="ibtn" type="button" data-deck="seen" aria-label="Seen it already: log it" disabled={settled || !top.length} onClick={() => act('u')}>
                <Icon name="plus" />
              </button>
              <span className="dk-l" aria-hidden="true">seen it</span>
            </span>
            <span className="dk-a">
              <button className="ibtn big fill" type="button" data-deck="tonight" aria-label="Tonight" disabled={settled || !top.length} onClick={() => act('r')}>
                <Icon name="check" />
              </button>
              <span className="dk-l" aria-hidden="true">tonight</span>
            </span>
          </div>
        </div>
      </div>
    </section>
  )
}

function DeckCard({ k, pos, t }: { k: string; pos: number; t: TitleInfo | undefined }) {
  const id = Number(k.split(':')[1]) || 1
  const src = posterUrl(t?.posterPath, 'w500')
  return (
    <div
      className={`dcard${pos === 1 ? ' pos1' : ''}`}
      data-key={k}
      style={{ ['--pos' as string]: String(pos), ['--w' as string]: `${wob(id, 4).toFixed(2)}deg`, zIndex: 10 - pos }}
      aria-hidden={pos ? 'true' : 'false'}
    >
      <div className="dc-art shape">{src ? <Img className="fade" src={src} alt="" draggable={false} /> : null}</div>
      <div className="dc-band">
        <p className="disp h4">{t?.title}</p>
        <p className="meta">{t ? cardMeta(t) : ''}</p>
      </div>
      <span className="stamp yes" aria-hidden="true">
        tonight!
      </span>
      <span className="stamp no" aria-hidden="true">
        nah
      </span>
      <span className="stamp seen" aria-hidden="true">
        seen it
      </span>
    </div>
  )
}

function StubInner({ k, t }: { k: string; t: TitleInfo | undefined }) {
  const src = posterUrl(t?.posterPath, 'w185')
  return (
    <>
      <span className="shape ds-img">{src ? <Img className="fade" src={src} alt="" /> : null}</span>
      <Link className="ds-txt" to={detailPathForKey(k)}>
        <span className="disp ds-t">{t?.title ?? '…'}.</span>
        <span className="meta">{t ? metaFor(t) : ''}</span>
      </Link>
      <span className="ds-stk" aria-hidden="true">
        tonight ✶
      </span>
    </>
  )
}
