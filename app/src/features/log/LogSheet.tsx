/**
 * The log sheet (mockup e-app log.js). Mounted once by the Layout:
 *   <LogSheet open mediaKey entryId season episode onClose />
 * URLs: /log (pick a title), /log/movie/603 (rate this title), /log/tv/1399?season=2&episode=3, /entry/:id (edit).
 *
 * pick (watchlist posters, or search-as-you-type) → the rating moment (giant numeral overprinting the printed poster,
 * five punched stars) → when / TV unit / love / rewatch / review + spoilers / tags → one save button that grows with
 * your answers → the stamp slams "logged. no. 0047" → toast with undo (⌘Z) + "see it →".
 * Phone: a bottom sheet that follows your finger (flick down to dismiss). Desktop (≥1000px): a two-column print with
 * quiet keyboard shortcuts (1–5, again for ½, T, Y, H, R, ⌘↵). Esc / × / scrim close; with something unsaved they
 * ask first. Focus is trapped in the sheet while it's up.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { useBlocker, type BlockerFunction } from 'react-router'
import { deleteEntry, logEntry, restoreEntry, updateEntry, useEntriesFor, useEntry } from '../../db/entries'
import { useMedia } from '../../db/media'
import { isOnWatchlist, removeFromWatchlist, restoreWatchlistItem } from '../../db/watchlist'
import { posterUrl } from '../../lib/tmdb'
import { formatFullDate, today } from '../../lib/dates'
import { pad4 } from '../../lib/text'
import { reportStorageError } from '../../lib/storage'
import { useMediaQuery } from '../../lib/useMedia'
import { useSettings } from '../../settings/settings'
import { Icon } from '../../look/Icon'
import { Giant, Img } from '../../look/type'
import { SOFT, SPRING, animOK, announce, clamp, haptic, press } from '../../look/motion'
import { useOverlayEscape, useOverlayPresence } from '../../look/overlay'
import { menuOpen, openMenu } from '../../look/menuStore'
import { toast } from '../../look/toastStore'
import { ratingFromDigit, snapRating, starText } from '../../look/starText'
import { useTonight } from '../../look/filmDay'
import { dayChips, draftFromEntry, entryFields, freshDraft, isDirty, numText, UNDATED_WORD, unitShort, type Draft } from './draft'
import { clearPreset, dropKept, keepDraft, keptDraft, peekPreset } from './keep'
import { defaultUnit, entriesForUnit, unitFrom, WHOLE, type Unit } from './logic'
import { LogPick } from './LogPick'
import { LogRate } from './LogRate'

export interface LogSheetProps {
  open: boolean
  /** "movie:603": open on this title's rating step. */
  mediaKey?: string
  /** Edit this entry. */
  entryId?: string
  season?: number
  episode?: number
  onClose: () => void
}

interface Target {
  mediaKey?: string
  entryId?: string
  season?: number
  episode?: number
}
const sigOf = (t: Target) => `${t.mediaKey ?? ''}|${t.entryId ?? ''}|${t.season ?? ''}|${t.episode ?? ''}`

export function LogSheet({ open, mediaKey, entryId, season, episode, onClose }: LogSheetProps) {
  const { mounted, shown } = useOverlayPresence(open)
  // while the sheet plays its exit the route has already moved on: keep drawing what it was opened for
  const cur: Target = { mediaKey, entryId, season, episode }
  const [held, setHeld] = useState<Target>(cur)
  if (open && sigOf(held) !== sigOf(cur)) setHeld(cur)
  if (!mounted) return null
  const t: Target = open ? cur : held
  const sig = sigOf(t)
  return <LogFlow key={sig} sig={sig} target={t} open={open} shown={shown} onClose={onClose} />
}

/* ---------------------------------------------------------------------------------------------------------------- */

/** You used a keyboard shortcut this session: show the cheat strip. */
let hintedSession = false
let bumpSign = 1

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([tabindex="-1"]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
const visible = (el: HTMLElement) => !el.hidden && el.getClientRects().length > 0

/** Title as up to four short lines for the print column's giant ("the hidden|fortress."). */
function lines(t: string, n = 11) {
  const out: string[] = []
  for (const w of t.replace(/\|/g, ' ').split(/\s+/).filter(Boolean)) {
    const last = out[out.length - 1]
    if (last && `${last} ${w}`.length <= n) out[out.length - 1] = `${last} ${w}`
    else out.push(w)
  }
  return out.slice(0, 4).join('|')
}

interface Stamp {
  l: string
  no: number
  small: string
  small2?: string
}

function LogFlow({ sig, target, open, shown, onClose }: { sig: string; target: Target; open: boolean; shown: boolean; onClose: () => void }) {
  const [settings] = useSettings()
  const mode = settings.rating
  const hidePosters = settings.posters === 'hide'
  const desk = useMediaQuery('(min-width: 1000px)')
  const editing = !!target.entryId
  const entry = useEntry(target.entryId)

  // a draft this same sheet kept before a reload (or the phone dropping the tab) picks up where it was
  const [kept] = useState(() => keptDraft(sig))
  const [draft, setDraft] = useState<Draft | null>(() => {
    if (editing) return null
    if (!target.mediaKey) return kept
    if (kept?.key === target.mediaKey) return kept
    const d = freshDraft(target.mediaKey, target.season != null ? unitFrom(target.season, target.episode) : null)
    const p = peekPreset(target.mediaKey)
    return p ? { ...d, ...p, ...(p.undated ? { date: today() } : null) } : d
  })
  const [base, setBase] = useState<Draft | null>(null)
  const [saving, setSaving] = useState(false)
  const [stamp, setStamp] = useState<Stamp | null>(null)
  const [hinted, setHinted] = useState(hintedSession)

  // edit mode: the draft starts from the entry, once it has loaded (set during render: no extra pass)
  if (editing && entry && !draft) {
    const d = draftFromEntry(entry)
    setDraft(kept?.key === entry.mediaKey ? kept : d)
    setBase(d)
  }
  useEffect(() => clearPreset(), [])
  const told = useRef(false)
  useEffect(() => {
    if (told.current || !kept || draft !== kept) return
    told.current = true
    toast('picked up your draft.')
  }, [draft, kept])

  const step: 'pick' | 'rate' | 'loading' | 'missing' = draft ? 'rate' : editing ? (entry === null ? 'missing' : 'loading') : 'pick'

  const key = draft?.key
  const media = useMedia(key)
  const entries = useEntriesFor(key)
  const isTv = !!key?.startsWith('tv:')
  const unit: Unit = !draft || !isTv ? WHOLE : (draft.unit ?? (media && entries ? defaultUnit(media, entries) : WHOLE))
  const rewatch = draft ? (draft.rewatch ?? (entries ? entriesForUnit(entries, unit).length > 0 : false)) : false
  const dirty = !saving && isDirty(draft, editing ? base : null)

  const tonight = useTonight()
  const tonightMedia = useMedia(!draft && desk ? tonight?.key : undefined)

  const rootRef = useRef<HTMLDivElement>(null)
  const sheetRef = useRef<HTMLDivElement>(null)
  // phones: once the big title has scrolled away, a slim bar keeps it and the close button in reach (E15)
  useEffect(() => {
    const sheet = sheetRef.current
    if (!sheet) return
    let on = false
    const sync = () => {
      const next = sheet.scrollTop > 72
      if (next === on) return
      on = next
      sheet.classList.toggle('scrolled', on)
    }
    sheet.addEventListener('scroll', sync, { passive: true })
    return () => sheet.removeEventListener('scroll', sync)
  }, [])
  const scrimRef = useRef<HTMLDivElement>(null)
  const headRef = useRef<HTMLHeadingElement>(null)
  const closeBtn = useRef<HTMLButtonElement>(null)

  /* ---------------- closing ---------------- */
  const closed = useRef(false)
  useEffect(() => {
    if (!open) closed.current = true
  }, [open])
  useEffect(() => {
    closed.current = !open // StrictMode re-mounts: re-arm
    return () => {
      closed.current = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const close = useCallback(() => {
    if (closed.current) return
    closed.current = true
    dropKept(sig)
    onClose()
  }, [onClose, sig])

  /** "discard this log?" Discard runs `discard` (close the sheet, or let a blocked back go through); keep stays. */
  const confirmDiscard = useCallback((discard: () => void = close, keep?: () => void) => {
    openMenu(
      [
        { label: editing ? 'discard changes' : 'discard it', icon: 'trash', run: discard },
        {
          label: 'keep going',
          icon: 'back',
          run: () => {
            keep?.()
            headRef.current?.focus({ preventScroll: true })
          },
        },
      ],
      // scrolled down, the close button in the slim bar is the one that was tapped (E15)
      { at: (sheetRef.current?.classList.contains('scrolled') ? sheetRef.current.querySelector<HTMLElement>('.lg-mini-bar .ibtn') : null) ?? closeBtn.current, title: editing ? 'discard your changes?' : 'discard this log?' },
    )
  }, [editing, close])

  const dirtyRef = useRef(dirty)
  useLayoutEffect(() => {
    dirtyRef.current = dirty
  })
  const requestClose = useCallback(() => {
    if (dirtyRef.current) confirmDiscard()
    else close()
  }, [confirmDiscard, close])

  // the back button / gesture (and anything else that moves the URL away) asks too, like Esc and ×; close() and a
  // save set closed first, so they go straight through
  const blocker = useBlocker(
    useCallback<BlockerFunction>(
      ({ currentLocation: a, nextLocation: b }) => dirtyRef.current && !closed.current && (a.pathname !== b.pathname || a.search !== b.search),
      [],
    ),
  )
  const blockedAt = blocker.state === 'blocked' ? blocker.location.key : null
  const blockerRef = useRef(blocker)
  const confirmRef = useRef(confirmDiscard)
  useLayoutEffect(() => {
    blockerRef.current = blocker
    confirmRef.current = confirmDiscard
  })
  // once per blocked move (a second back while asking asks again)
  useEffect(() => {
    if (!blockedAt) return
    confirmRef.current(
      () => {
        const b = blockerRef.current
        if (b.state !== 'blocked') return
        closed.current = true
        dropKept(sig)
        b.proceed()
      },
      () => {
        const b = blockerRef.current
        if (b.state === 'blocked') b.reset()
      },
    )
  }, [blockedAt, sig])

  // the half-written draft outlives a reload; nothing to lose, nothing kept
  useEffect(() => {
    if (closed.current) return
    if (!draft) {
      if (!editing) dropKept(sig)
      return
    }
    if (dirty) keepDraft(sig, draft)
    else dropKept(sig)
  }, [draft, dirty, editing, sig])
  useOverlayEscape(
    useCallback(() => {
      if (!dirtyRef.current) return false
      confirmDiscard()
      return true
    }, [confirmDiscard]),
  )

  /* ---------------- draft changes ---------------- */
  const update = useCallback((p: Partial<Draft>) => setDraft((d) => (d ? { ...d, ...p } : d)), [])

  const bumpNum = useCallback(() => {
    if (!animOK()) return
    bumpSign = -bumpSign
    sheetRef.current?.querySelectorAll<HTMLElement>('.lg-num').forEach((n) => n.animate([{ transform: `scale(1.08) rotate(${2 * bumpSign}deg)` }, { transform: 'none' }], { duration: 220, easing: SPRING }))
  }, [])

  const setRating = useCallback(
    (v: number) => {
      const n = snapRating(v)
      const prev = draft?.rating ?? 0
      if (!draft || n === prev) return
      update({ rating: n })
      const sheet = sheetRef.current
      if (!sheet) return
      bumpNum()
      if (animOK() && n > prev) {
        const st = sheet.querySelector<HTMLElement>(`#lg-stars .lst[data-i="${Math.ceil(n) - 1}"]`)
        if (st) {
          st.classList.remove('pop')
          void st.offsetWidth
          st.classList.add('pop')
        }
      }
      // the first star: the poster takes a print press
      if (!prev && n) {
        if (animOK()) {
          sheet.querySelector('.lg-poster')?.animate([{ transform: 'scale(.97) rotate(-6deg)' }, { transform: 'rotate(-4deg)' }], { duration: 380, easing: SPRING })
          sheet.querySelector('.lp-img')?.animate([{ transform: 'scale(.97) rotate(-5deg)' }, { transform: 'rotate(-3deg)' }], { duration: 380, easing: SPRING })
        }
        haptic(12)
      }
    },
    [draft, update, bumpNum],
  )

  const toggle = useCallback(
    (f: 'liked' | 'rewatch') => {
      if (!draft) return
      const on = f === 'liked' ? !draft.liked : !rewatch
      update(f === 'liked' ? { liked: on } : { rewatch: on })
      const b = sheetRef.current?.querySelector<HTMLElement>(`[data-tog="${f}"]`)
      if (b) {
        b.classList.remove('boing')
        void b.offsetWidth
        b.classList.add('boing')
      }
      if (f === 'liked' && mode === 'like') bumpNum()
      haptic(on ? [6, 20, 6] : 5)
    },
    [draft, rewatch, update, mode, bumpNum],
  )

  /* ---------------- save / delete ---------------- */
  const save = useCallback(async () => {
    if (!draft || saving || closed.current) return
    setSaving(true)
    // freeze the automatic choices, so the sheet doesn't flip them under the stamp once the entry exists
    update({ unit, rewatch })
    const fields = entryFields(draft, { unit, rewatch })
    const title = media?.title ?? 'that'
    // the stamp lands (~420ms) and is read; then the sheet leaves and takes the stamp with it (E11)
    const after = (fn: () => void) => (animOK() ? setTimeout(fn, 760) : fn())
    const small = `${draft.undated ? UNDATED_WORD : formatFullDate(fields.watchedOn).toLowerCase()}${draft.rating && mode !== 'like' ? ` · ${mode === 'ten' ? `${Math.round(draft.rating * 2)}/10` : starText(draft.rating)}` : ''}`
    const u = unitShort(isTv ? unit : null)
    haptic([12, 50, 30])
    try {
      if (editing && entry) {
        const id = entry.id
        const prev = {
          watchedOn: entry.watchedOn,
          rating: entry.rating,
          liked: entry.liked,
          rewatch: entry.rewatch,
          review: entry.review,
          spoilers: entry.spoilers,
          tags: entry.tags,
          season: entry.season ?? null,
          episode: entry.episode ?? null,
        }
        await updateEntry(id, fields)
        setStamp({ l: 'amended.', no: entry.accession, small, small2: u ? `admit one · ${u}` : undefined })
        after(() => {
          close()
          toast(`${title.toLowerCase()} amended.`, {
            undo: () => void updateEntry(id, prev).then(() => announce('change undone.')),
            action: { label: 'see it →', href: `/diary?uid=${encodeURIComponent(id)}` },
            speak: `saved ${title}`,
          })
        })
      } else {
        const k = draft.key
        const listed = await isOnWatchlist(k)
        const saved = await logEntry({ mediaKey: k, ...fields })
        // the entry is saved by now: a failure here must not read as "that didn't save" (a retry would log it twice)
        const wl =
          listed &&
          (await removeFromWatchlist(k).then(
            () => true,
            (err) => (reportStorageError(err), false),
          ))
        setStamp({ l: 'logged.', no: saved.accession, small, small2: u ? `admit one · ${u}` : undefined })
        after(() => {
          close()
          toast(`logged. no. ${pad4(saved.accession)}${listed && !wl ? '. still on your watchlist.' : ''}`, {
            undo: () =>
              void Promise.all([deleteEntry(saved.id), wl ? restoreWatchlistItem(k) : undefined]).then(() => announce(wl ? 'unlogged. back on your watchlist.' : 'unlogged.')),
            action: { label: 'see it →', href: `/diary?uid=${encodeURIComponent(saved.id)}` },
            speak: `logged ${title}${wl ? ', off your watchlist' : ''}`,
            logged: true,
          })
        })
      }
    } catch (err) {
      setSaving(false)
      setStamp(null)
      // a full device gets its own toast (storageNotice: frees cached posters)
      if (!reportStorageError(err)) toast('that didn’t save. try again.')
    }
  }, [draft, saving, unit, rewatch, media, mode, isTv, editing, entry, close, update])

  const del = useCallback(async () => {
    if (!entry || saving) return
    const id = entry.id
    const title = media?.title ?? 'entry'
    setSaving(true)
    haptic(10)
    try {
      await deleteEntry(id)
      close()
      toast(`deleted ${title.toLowerCase()}.`, { undo: () => void restoreEntry(id).then(() => announce('entry restored.')), speak: `deleted ${title}` })
    } catch (err) {
      setSaving(false)
      if (!reportStorageError(err)) toast('that didn’t delete. try again.')
    }
  }, [entry, saving, media, close])

  /* ---------------- steps: enter animation, the sheet's top edge glides (no height snap), focus ---------------- */
  const topBefore = useRef<number | null>(null)
  const snapTop = () => {
    topBefore.current = sheetRef.current?.getBoundingClientRect().top ?? null
  }
  const prevStep = useRef<string | null>(null)
  useLayoutEffect(() => {
    const was = prevStep.current
    prevStep.current = step
    if (!was || was === step) return
    const sheet = sheetRef.current
    const nw = sheet?.querySelector<HTMLElement>('.lg-body > .lg-step')
    const top0 = topBefore.current
    topBefore.current = null
    if (!sheet || !nw || !animOK() || (was !== 'pick' && step !== 'pick')) return
    const dir = step === 'pick' ? -1 : 1
    nw.animate([{ transform: `translateX(${dir * 50}%) rotate(${dir * 2}deg)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 560, easing: SPRING })
    if (!desk && top0 != null) {
      const top1 = sheet.getBoundingClientRect().top
      if (Math.abs(top0 - top1) > 2) {
        sheet.animate([{ transform: `translateY(${top0 - top1}px)` }, { transform: 'none' }], { duration: 420, easing: SOFT })
        headRef.current?.animate([{ transform: `translateY(${(top0 - top1) * 0.25}px)` }, { transform: 'none' }], { duration: 420, delay: 40, easing: SOFT, fill: 'backwards' })
      }
    }
  }, [step, desk])

  const firstFocus = useRef(true)
  useEffect(() => {
    if (step === 'loading') return
    const ms = firstFocus.current ? 40 : step === 'pick' ? 200 : 260
    firstFocus.current = false
    const t = setTimeout(() => {
      if (closed.current) return
      if (step === 'pick') document.getElementById('lg-q')?.focus({ preventScroll: true })
      else headRef.current?.focus({ preventScroll: true })
    }, ms)
    return () => clearTimeout(t)
  }, [step])

  /* ---------------- keyboard: quiet shortcuts on the rating step ---------------- */
  const act = useRef({ setRating, toggle, save, update, rating: 0, liked: false })
  useLayoutEffect(() => {
    act.current = { setRating, toggle, save, update, rating: draft?.rating ?? 0, liked: draft?.liked ?? false }
  })
  useEffect(() => {
    if (step !== 'rate') return
    const onKey = (e: KeyboardEvent) => {
      const sheet = sheetRef.current
      if (!sheet || closed.current) return
      if (!(e.target instanceof Node) || !(sheet.contains(e.target) || e.target === document.body)) return
      if (e.defaultPrevented || menuOpen()) return
      const A = act.current
      const ae = document.activeElement as HTMLElement | null
      const typing = !!ae?.matches?.('input, textarea, select, [contenteditable=""], [contenteditable="true"]')
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault()
        const b = sheet.querySelector<HTMLButtonElement>('.lg-save .lg-go')
        if (b && !b.disabled) {
          press(b)
          void A.save()
        }
        return
      }
      if (typing || e.metaKey || e.ctrlKey || e.altKey) return
      const c = e.code
      let used = true
      const digit = /^(Digit|Numpad)([0-9])$/.exec(c)
      if (digit && mode === 'stars' && Number(digit[2]) <= 5) A.setRating(ratingFromDigit(A.rating, Number(digit[2])))
      else if (digit && mode === 'ten') A.setRating(Number(digit[2] === '0' ? 10 : digit[2]) / 2)
      else if ((c === 'Minus' || c === 'NumpadSubtract') && mode !== 'like') A.setRating(A.rating - 0.5)
      else if ((c === 'ArrowRight' || c === 'ArrowLeft') && mode !== 'like' && (!ae || ae === sheet || ae.id === 'lg-h' || ae === document.body)) A.setRating(A.rating + (c === 'ArrowRight' ? 0.5 : -0.5))
      else if (c === 'KeyT' || c === 'KeyY') {
        const [iso] = dayChips()[c === 'KeyT' ? 0 : 1]
        A.update({ date: iso, undated: false })
        press(sheet.querySelector(`[data-dk="${c === 'KeyT' ? 'A' : 'B'}"]`))
        haptic(5)
      } else if (c === 'KeyH') A.toggle('liked')
      else if (c === 'KeyR') A.toggle('rewatch')
      else used = false
      if (used) {
        e.preventDefault()
        if (window.innerWidth >= 1000) {
          hintedSession = true
          setHinted(true)
        }
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [step, mode])

  /* ---------------- focus trap ---------------- */
  const onRootKey = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Tab') return
    const sheet = sheetRef.current
    if (!sheet) return
    const f = [...sheet.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(visible)
    if (!f.length) return
    const first = f[0]
    const last = f[f.length - 1]
    const ae = document.activeElement as HTMLElement | null
    if (e.shiftKey && (ae === first || ae === headRef.current || !sheet.contains(ae))) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && (ae === last || !sheet.contains(ae))) {
      e.preventDefault()
      first.focus()
    }
  }

  /* ---------------- phone: follow the finger; flick down to dismiss ---------------- */
  const gestureRefs = useRef({ requestClose, close, desk })
  useLayoutEffect(() => {
    gestureRefs.current = { requestClose, close, desk }
  })
  useEffect(() => {
    const sheet = sheetRef.current
    const scrim = scrimRef.current
    if (!sheet || !scrim) return
    type G = { id: number; x0: number; y0: number; y: number; eng: boolean; s: [number, number][] }
    let g: G | null = null
    const EXCL = '.lg-stars, textarea, input, select, .tagbox, .chips, .lg-quick, .cal, .lg-seasons, .lg-wgrid, .lg-list, button, a, label'
    const engage = () => {
      if (!g) return
      g.eng = true
      sheet.classList.add('dragging')
      try {
        sheet.setPointerCapture(g.id)
      } catch {
        /* ignore */
      }
    }
    const onDown = (e: PointerEvent) => {
      if (gestureRefs.current.desk || e.button !== 0 || closed.current) return
      const t = e.target as Element
      const head = !!t.closest('.lg-grab, .lg-head') && !t.closest('button')
      const body = !head && sheet.scrollTop <= 0 && !t.closest(EXCL)
      if (!head && !body) return
      g = { id: e.pointerId, x0: e.clientX, y0: e.clientY, y: 0, eng: false, s: [[performance.now(), e.clientY]] }
      if (head) engage()
    }
    const onMove = (e: PointerEvent) => {
      if (!g || e.pointerId !== g.id) return
      const dy = e.clientY - g.y0
      const dx = e.clientX - g.x0
      if (!g.eng) {
        if (Math.hypot(dx, dy) < 6) return
        if (dy > 0 && Math.abs(dy) > Math.abs(dx) * 1.2 && sheet.scrollTop <= 0) engage()
        else {
          g = null
          return
        }
      }
      g.y = dy
      const now = performance.now()
      g.s.push([now, e.clientY])
      while (g.s.length > 2 && now - g.s[0][0] > 90) g.s.shift()
      sheet.style.transform = `translateY(${dy >= 0 ? dy : dy * 0.2}px)`
      scrim.style.opacity = String(clamp(1 - Math.max(0, dy) / 600, 0.3, 1))
    }
    const onTouchMove = (e: TouchEvent) => {
      if (g && g.eng && e.cancelable) e.preventDefault()
    }
    const springBack = (yT: number, v: number) => {
      const dur = clamp(Math.abs(yT) / Math.max(Math.abs(v), 0.6), 160, 420)
      if (animOK() && yT) {
        sheet.animate([{ transform: `translateY(${yT}px)` }, { transform: 'none' }], { duration: dur, easing: SOFT })
        scrim.animate([{ opacity: scrim.style.opacity || '1' }, { opacity: '1' }], { duration: dur, easing: SOFT })
      }
      scrim.style.opacity = ''
    }
    const onEnd = (e: PointerEvent) => {
      if (!g || e.pointerId !== g.id) return
      const d = g
      g = null
      if (!d.eng) return
      const a = d.s[0]
      const b = d.s[d.s.length - 1]
      const v = b[0] - a[0] > 8 ? (b[1] - a[1]) / (b[0] - a[0]) : 0 // px/ms
      const y = d.y
      const yT = y >= 0 ? y : y * 0.2
      sheet.style.transform = ''
      if (y > 110 || v > 0.5) {
        if (dirtyRef.current) {
          springBack(yT, v)
          gestureRefs.current.requestClose()
        } else if (animOK()) {
          const H = sheet.offsetHeight
          const dur = clamp((H - y) / Math.max(v, 0.9), 160, 320)
          sheet.animate([{ transform: `translateY(${yT}px)` }, { transform: 'translateY(105%)' }], { duration: dur, easing: 'cubic-bezier(.3,.7,.4,1)', fill: 'forwards' })
          scrim.animate([{ opacity: scrim.style.opacity || '1' }, { opacity: '0' }], { duration: dur, fill: 'forwards' })
          setTimeout(() => gestureRefs.current.close(), dur)
        } else gestureRefs.current.close()
      } else springBack(yT, v)
      requestAnimationFrame(() => sheet.classList.remove('dragging'))
      setTimeout(() => sheet.classList.remove('dragging'), 60) // hidden tabs run no frames
    }
    sheet.addEventListener('pointerdown', onDown)
    sheet.addEventListener('pointermove', onMove)
    sheet.addEventListener('touchmove', onTouchMove, { passive: false })
    sheet.addEventListener('pointerup', onEnd)
    sheet.addEventListener('pointercancel', onEnd)
    return () => {
      sheet.removeEventListener('pointerdown', onDown)
      sheet.removeEventListener('pointermove', onMove)
      sheet.removeEventListener('touchmove', onTouchMove)
      sheet.removeEventListener('pointerup', onEnd)
      sheet.removeEventListener('pointercancel', onEnd)
    }
  }, [])

  /* ---------------- render ---------------- */
  const onPick = (k: string) => {
    snapTop()
    setDraft(freshDraft(k))
  }
  const onChangeTitle = () => {
    snapTop()
    setDraft(null)
  }

  const title = media?.title ?? '…'
  let print = null
  if (desk) {
    if (draft) {
      const src = hidePosters ? null : posterUrl(media?.posterPath, 'w500')
      print = (
        <>
          {src ? <Img className="fade lp-img" src={src} alt="" /> : null}
          <Giant key={title} text={`${lines(title.toLowerCase())}.`} as="p" fit={0.92} max={72} className="over knock lp-t" />
          <span className="lg-num lp-num disp knock" aria-hidden="true">
            {numText(draft.rating, mode, draft.liked)}
          </span>
        </>
      )
    } else {
      const src = hidePosters ? null : posterUrl(tonightMedia?.posterPath, 'w500')
      print = (
        <>
          {src ? <Img className="fade lp-img" src={src} alt="" /> : null}
          <Giant text="what did|you|watch?" as="p" fit={0.92} max={72} className="over knock lp-t" />
        </>
      )
    }
  }

  let body
  if (step === 'pick') body = <LogPick onPick={onPick} />
  else if (step === 'rate' && draft)
    body = (
      <LogRate
        draft={draft}
        update={update}
        setRating={setRating}
        toggle={toggle}
        mode={mode}
        media={media}
        entries={entries}
        unit={unit}
        rewatch={rewatch}
        editing={editing}
        hinted={hinted}
        saving={saving}
        hidePosters={hidePosters}
        desk={desk}
        onChangeTitle={onChangeTitle}
        onSave={() => void save()}
        onDelete={() => void del()}
      />
    )
  else
    body = (
      <div className="lg-step">
        <p className="cap lg-sub">{step === 'missing' ? 'that entry is gone. nothing to edit.' : 'opening the entry…'}</p>
      </div>
    )

  return (
    <div className={`lg${shown ? ' open' : ''}`} id="log" role="dialog" aria-modal="true" aria-labelledby="lg-h" ref={rootRef} onKeyDown={onRootKey}>
      <div className="lg-scrim" data-close-log="" ref={scrimRef} onClick={requestClose} />
      <div className={`lg-sheet${stamp ? ' slammed' : ''}`} id="lg-sheet" ref={sheetRef}>
        <div className="lg-print" aria-hidden="true">
          {print}
        </div>
        {/* desktop: the column scrolls; a step sliding in must not flash a sideways scrollbar */}
        <div className="lg-main" style={desk ? { overflowX: 'hidden' } : undefined}>
          <div className="lg-mini">
            <div className="lg-mini-bar">
              <b aria-hidden="true">{editing ? 'edit.' : 'log.'}</b>
              <button className="ibtn" type="button" data-close-log="" aria-label="Close (esc)" tabIndex={-1} onClick={requestClose}>
                <Icon name="x" />
              </button>
            </div>
          </div>
          <div className="lg-grab" aria-hidden="true">
            <i />
          </div>
          <header className="lg-head">
            <h2 className="disp lg-h" id="lg-h" tabIndex={-1} ref={headRef}>
              {editing ? 'edit.' : 'log.'}
              {draft ? <span className="sr-only"> {title}</span> : null}
            </h2>
            <button className="ibtn" type="button" data-close-log="" aria-label="Close (esc)" ref={closeBtn} onClick={requestClose}>
              <Icon name="x" />
            </button>
          </header>
          <div className="lg-body">{body}</div>
        </div>
      </div>
      {stamp ? (
        <div className="stamp-big" aria-hidden="true">
          <span className="sb-ring">
            <span className="sb-l">{stamp.l}</span>
            <b>no. {pad4(stamp.no)}</b>
            <small>
              {stamp.small}
              {stamp.small2 ? (
                <>
                  <br />
                  {stamp.small2}
                </>
              ) : null}
            </small>
          </span>
        </div>
      ) : null}
    </div>
  )
}
