/**
 * The note sheet (editWatchNote in note.ts): a small cousin of the log sheet, built from its parts (.lg scrim, the
 * sheet springing up from the bottom on a phone and a centred print on desktop, the review field). One line, up to
 * 140 characters. Enter or "keep it" saves, Esc / ✕ / the scrim leave it as it was. Saving toasts with undo.
 *
 * It mounts its own small React root beside the app (so any screen, or a toast, can open it without wiring), makes
 * the app inert while it's up, keeps Tab inside, and hands focus back to whatever opened it. Offline is no matter:
 * the note is written locally and syncs with the next push like every other watchlist change.
 */
import { useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { db } from '../../db/db'
import { setWatchNote } from '../../db/watchlist'
import { Icon } from '../../look/Icon'
import { animOK, haptic } from '../../look/motion'
import { toast } from '../../look/toastStore'
import { cleanNote, NOTE_MAX, noteLeft, noteToast } from './note'
import './note.css'

interface Props {
  mediaKey: string
  title: string
  note: string
  onGone: () => void
}

let host: HTMLDivElement | null = null
let root: Root | null = null
let opener: HTMLElement | null = null
let appWasInert = false
let seq = 0

/** Mount (or re-aim) the sheet for one title. */
export async function openNoteSheet(mediaKey: string, from: HTMLElement | null): Promise<void> {
  const [row, media] = await Promise.all([db.watchlist.get(mediaKey), db.media.get(mediaKey)])
  const title = media?.title ?? (mediaKey.startsWith('tv:') ? 'this show' : 'this film')
  if (!host) {
    host = document.createElement('div')
    host.id = 'note-host'
    document.body.appendChild(host)
    root = createRoot(host)
    opener = from
    const app = document.getElementById('app')
    appWasInert = !!app?.inert
    if (app) app.inert = true
  }
  const n = ++seq
  root!.render(<NoteSheet key={n} mediaKey={mediaKey} title={title} note={row && !row.deletedAt ? (row.note ?? '') : ''} onGone={() => unmount(n)} />)
}

function unmount(n: number) {
  if (n !== seq) return // a newer sheet took over during the exit
  const r = root
  const h = host
  root = null
  host = null
  const app = document.getElementById('app')
  if (app && !appWasInert) app.inert = false
  // after the app is interactive again, or focus() lands on an inert element and is dropped
  const back = opener
  opener = null
  if (back && back.isConnected && back.getClientRects().length) back.focus({ preventScroll: true })
  else document.getElementById('main')?.focus({ preventScroll: true })
  // React can't unmount a root from inside its own render pass
  setTimeout(() => {
    r?.unmount()
    h?.remove()
  }, 0)
}

function NoteSheet({ mediaKey, title, note, onGone }: Props) {
  const [text, setText] = useState(note)
  const [shown, setShown] = useState(false)
  const closing = useRef(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const sheetRef = useRef<HTMLFormElement>(null)
  const fieldRef = useRef<HTMLTextAreaElement>(null)
  const hId = useId()
  const dId = useId()
  const cId = useId()

  // spring in a frame after mounting (the log sheet's presence choreography), field focused
  useLayoutEffect(() => {
    const f = fieldRef.current
    if (f) {
      f.focus({ preventScroll: true })
      f.setSelectionRange(f.value.length, f.value.length)
    }
    if (!animOK()) {
      setShown(true)
      return
    }
    let r2 = 0
    const r1 = requestAnimationFrame(() => {
      r2 = requestAnimationFrame(() => setShown(true))
    })
    const t = setTimeout(() => setShown(true), 120)
    return () => {
      cancelAnimationFrame(r1)
      cancelAnimationFrame(r2)
      clearTimeout(t)
    }
  }, [])

  // a phone keyboard covers the bottom of the layout viewport: ride on top of it
  useEffect(() => {
    const vv = window.visualViewport
    const el = sheetRef.current
    if (!vv || !el) return
    const fit = () => {
      const kb = Math.max(0, window.innerHeight - vv.height - vv.offsetTop)
      el.style.setProperty('--nt-kb', `${Math.round(kb)}px`)
    }
    fit()
    vv.addEventListener('resize', fit)
    vv.addEventListener('scroll', fit)
    return () => {
      vv.removeEventListener('resize', fit)
      vv.removeEventListener('scroll', fit)
    }
  }, [])

  const close = () => {
    if (closing.current) return
    closing.current = true
    setShown(false)
    if (animOK()) setTimeout(onGone, 380)
    else onGone()
  }

  // the back gesture or any page move closes it, leaving the note as it was
  useEffect(() => {
    const onPop = () => close()
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  })

  const save = (e?: FormEvent) => {
    e?.preventDefault()
    if (closing.current) return
    const after = cleanNote(text)
    const before = note
    close()
    if (after === before) return
    haptic(8)
    void setWatchNote(mediaKey, after).then(() =>
      toast(noteToast(before, after), {
        undo: () => void setWatchNote(mediaKey, before),
        speak: after ? `note for ${title} kept: ${after}` : `note for ${title} cleared.`,
      }),
    )
  }

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    // the app's own shortcuts (⌘K, /, L, ?) stay out of it while it's up
    e.nativeEvent.stopPropagation()
    if (e.key === 'Escape') {
      e.preventDefault()
      close()
      return
    }
    if (e.key === 'Tab') {
      const els = [...(rootRef.current?.querySelectorAll<HTMLElement>('button:not([disabled]), textarea') ?? [])].filter((el) => el.tabIndex >= 0)
      if (!els.length) return
      const i = els.indexOf(document.activeElement as HTMLElement)
      const next = e.shiftKey ? (i <= 0 ? els.length - 1 : i - 1) : i === els.length - 1 ? 0 : i + 1
      e.preventDefault()
      els[next].focus()
    }
  }

  const left = noteLeft(text)
  return (
    <div className={`lg nt${shown ? ' open' : ''}`} id="note" role="dialog" aria-modal="true" aria-labelledby={hId} aria-describedby={dId} ref={rootRef} onKeyDown={onKey}>
      <div className="lg-scrim" onClick={close} />
      <form className="lg-sheet nt-sheet" ref={sheetRef} onSubmit={save} noValidate>
        <div className="lg-grab" aria-hidden="true">
          <i />
        </div>
        <header className="lg-head">
          <h2 className="disp lg-h" id={hId}>
            note.
            <span className="sr-only"> {title}</span>
          </h2>
          <button className="ibtn" type="button" aria-label="Close (esc)" onClick={close}>
            <Icon name="x" />
          </button>
        </header>
        <p className="kick nt-for" aria-hidden="true">
          {title.toLowerCase()}
        </p>
        <p className="cap nt-cap" id={dId}>
          why it’s on the list: who said so, where you saw it, what mood it’s for.
        </p>
        <label className="lg-rev nt-field">
          <span className="sr-only">
            note for {title}, up to {NOTE_MAX} characters
          </span>
          <textarea
            ref={fieldRef}
            rows={2}
            maxLength={NOTE_MAX}
            value={text}
            placeholder="rahul said: watch it with the lights off."
            enterKeyHint="done"
            autoComplete="off"
            aria-describedby={cId}
            onChange={(e) => setText(e.target.value.replace(/\n/g, ' '))}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                e.preventDefault()
                save()
              }
            }}
          />
        </label>
        <p className="meta nt-left" id={cId} aria-live="polite">
          {left}
        </p>
        <div className="nt-acts">
          {note ? (
            <button
              className="btn ghost"
              type="button"
              disabled={!text}
              onClick={() => {
                setText('')
                fieldRef.current?.focus()
              }}
            >
              clear it
            </button>
          ) : null}
          <button className="btn primary nt-keep" type="submit">
            keep it
          </button>
        </div>
      </form>
    </div>
  )
}
