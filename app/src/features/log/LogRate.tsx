/**
 * Log sheet, step 2 (mockup log.js rateHTML): the rating moment. The giant numeral overprints the poster;
 * when (smart default, three chips + a calendar); TV: whole show / season / episode; five punched stars (or the
 * 1–10 scale reading of them, or just the heart, per settings.rating); love + rewatch; review + spoilers; tags;
 * one save button that says what will happen. The state lives in LogSheet; this only draws it.
 */
import { useEffect, useRef, useState } from 'react'
import type { Entry, Media } from '../../db/db'
import { useAllTags } from '../../db/entries'
import { posterUrl } from '../../lib/tmdb'
import { today } from '../../lib/dates'
import type { RatingMode } from '../../lib/rating'
import { Icon } from '../../look/Icon'
import { StarsInput } from '../../look/Stars'
import { Img } from '../../look/type'
import { RATING_QUIPS } from '../../look/starText'
import { SPRING, animOK, haptic, press } from '../../look/motion'
import { isMac } from '../../look/toastStore'
import { cleanTag, dateWord, dayChips, numText, saveText, UNDATED_WORD, type Draft } from './draft'
import { UNDATED_TAG } from '../stats/compute'
import { DatePicker } from './DatePicker'
import { TvPicker } from './TvPicker'
import { radioKeys, rove } from './radio'
import type { Unit } from './logic'

export interface LogRateProps {
  draft: Draft
  update: (p: Partial<Draft>) => void
  setRating: (v: number) => void
  toggle: (f: 'liked' | 'rewatch') => void
  mode: RatingMode
  media: Media | undefined
  entries: Entry[] | undefined
  /** Resolved TV unit (films: whole). */
  unit: Unit
  /** Resolved rewatch. */
  rewatch: boolean
  editing: boolean
  hinted: boolean
  saving: boolean
  hidePosters: boolean
  desk: boolean
  onChangeTitle: () => void
  onSave: () => void
  onDelete: () => void
}

const CAL = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <rect x="3.5" y="5" width="17" height="15.5" rx="3" fill="none" stroke="currentColor" strokeWidth="2.2" />
    <path d="M3.5 10h17M8 3v4M16 3v4" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
  </svg>
)

const runtime = (m?: number | null) => {
  if (!m) return ''
  const h = Math.floor(m / 60)
  const r = m % 60
  return h ? `${h}h${r ? ` ${r}m` : ''}` : `${r}m`
}

function metaLine(m: Media | undefined, isTv: boolean): string {
  if (!m) return ''
  if (isTv) {
    const n = m.numberOfSeasons ?? m.seasons?.filter((s) => s.number > 0).length
    return [m.year, n ? `series · ${n} season${n === 1 ? '' : 's'}` : 'series'].filter(Boolean).join(' · ')
  }
  return [m.year, runtime(m.runtime), m.directors?.[0]].filter(Boolean).join(' · ')
}

export function LogRate(p: LogRateProps) {
  const { draft: d, update, mode, media, unit, editing } = p
  const isTv = d.key.startsWith('tv:')
  const allTags = useAllTags()
  const [moreTags, setMoreTags] = useState(false)
  const [tagText, setTagText] = useState('')
  const [cal, setCal] = useState(false)
  const otherRef = useRef<HTMLButtonElement>(null)
  const saveRef = useRef<HTMLButtonElement>(null)

  /* the date row */
  const chips = dayChips()
  const custom = !d.undated && !chips.some(([iso]) => iso === d.date)
  const setDate = (iso: string, el?: Element | null) => {
    if (!iso || iso > today()) return
    update({ date: iso, undated: false })
    press(el ?? null)
    haptic(5)
  }
  const closeCal = () => {
    setCal(false)
    otherRef.current?.focus({ preventScroll: true })
  }

  /* the save button grows with your answers, and bounces when it does */
  const save = saveText({ rating: d.rating, liked: d.liked, date: d.date, undated: d.undated, unit: isTv ? unit : null }, { edit: editing, mode })
  const lastText = useRef(save.text)
  useEffect(() => {
    if (lastText.current === save.text) return
    lastText.current = save.text
    if (animOK()) saveRef.current?.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.04)' }, { transform: 'scale(1)' }], { duration: 260, easing: SPRING })
  }, [save.text])

  /* tags */
  const addTag = (t: string) => {
    const c = cleanTag(t)
    if (!c || d.tags.includes(c)) return
    update({ tags: [...d.tags, c] })
    haptic(5)
  }
  const sugg = allTags.filter((t) => t !== UNDATED_TAG && !d.tags.includes(t)).slice(0, 16)
  const nv = p.desk ? 3 : 4

  const title = media?.title ?? '…'
  const poster = p.hidePosters ? null : posterUrl(media?.posterPath, 'w342')
  const liked = d.liked
  const showStars = mode !== 'like'

  return (
    <div className="lg-step lg-rate">
      <div className="lg-film">
        <div className="lg-pcell">
          <span className="shape lg-poster">{poster ? <Img className="fade" src={poster} alt="" /> : null}</span>
          <span className="lg-num disp knock" aria-hidden="true">
            {numText(d.rating, mode, liked)}
          </span>
        </div>
        <div className="lg-ft">
          <p className="kick">
            {editing ? 'editing' : 'logging'} · {isTv ? 'series' : 'film'}
          </p>
          <p className="disp lg-title">{title}.</p>
          <p className="meta lg-meta">{metaLine(media, isTv)}</p>
          {editing ? null : (
            <button className="lg-change" type="button" onClick={p.onChangeTitle}>
              not this one?
            </button>
          )}
        </div>
      </div>

      <div className="lg-quick" role="radiogroup" aria-label="When did you watch it?" onKeyDown={radioKeys}>
        {chips.map(([iso, label], i) => (
          <button className="chip" type="button" role="radio" data-dk={'ABC'[i]} key={iso} aria-checked={!d.undated && d.date === iso} tabIndex={rove(!d.undated && d.date === iso, i, true)} onClick={(e) => {
              setCal(false)
              setDate(iso, e.currentTarget)
            }}>
            {label}
          </button>
        ))}
        {/* an old film you're filling in: no day to name. Saved as today with the undated tag (Letterboxd's "watched") */}
        <button
          className="chip"
          type="button"
          role="radio"
          data-dk="U"
          aria-checked={d.undated}
          tabIndex={d.undated ? 0 : -1}
          onClick={(e) => {
            setCal(false)
            // a fresh pick stamps today; an entry that was already undated keeps the day it was first marked
            if (!d.undated) update({ undated: true, date: today() })
            press(e.currentTarget)
            haptic(5)
          }}
        >
          {UNDATED_WORD}
        </button>
        <button
          className="chip lg-other"
          type="button"
          role="radio"
          ref={otherRef}
          aria-haspopup="dialog"
          aria-expanded={cal}
          aria-controls={cal ? 'lg-cal' : undefined}
          aria-checked={custom}
          tabIndex={custom ? 0 : -1}
          aria-label={custom ? `Other date: ${dateWord(d.date)}` : 'Other date'}
          onClick={() => setCal((c) => !c)}
        >
          {CAL}
          <span>{custom ? dateWord(d.date) : 'other'}</span>
        </button>
      </div>
      {cal ? (
        <DatePicker
          id="lg-cal"
          value={d.date}
          min="1895-12-28"
          max={today()}
          onPick={(iso) => {
            setDate(iso, otherRef.current)
            closeCal()
          }}
          onClose={closeCal}
        />
      ) : null}

      {isTv ? <TvPicker mediaKey={d.key} media={media} unit={unit} onUnit={(u) => update({ unit: u })} entries={p.entries} /> : null}

      {showStars ? (
        <>
          <div className="lg-rating">
            <StarsInput id="lg-stars" value={d.rating} onChange={p.setRating} digitKeys={mode !== 'ten'} label={mode === 'ten' ? 'Rating out of 10, drag or use arrow keys' : undefined} />
          </div>
          <p className="cap lg-quip" id="lg-quip">
            {RATING_QUIPS[d.rating]}
          </p>
        </>
      ) : null}

      <div className="lg-toggles">
        <button className="tog heart" type="button" data-tog="liked" aria-pressed={liked} onClick={() => p.toggle('liked')}>
          <Icon name="heart" />
          <span>loved it</span>
        </button>
        <button className="tog" type="button" data-tog="rewatch" aria-pressed={p.rewatch} onClick={() => p.toggle('rewatch')}>
          <Icon name="re" />
          <span>rewatch</span>
        </button>
      </div>

      <div className="lg-rev">
        <label className="kick" htmlFor="lg-review">
          review <i>(optional)</i>
        </label>
        <textarea id="lg-review" rows={3} placeholder="say something. or don’t." value={d.review} onChange={(e) => update({ review: e.target.value })} />
        <div className="chips lg-tagsug">
          <button className="chip" type="button" aria-pressed={d.spoilers} onClick={() => update({ spoilers: !d.spoilers })}>
            contains spoilers
          </button>
        </div>
      </div>

      <div className="lg-tags">
        <label className="kick" htmlFor="lg-tag">
          tags
        </label>
        <div className="tagbox" id="lg-tagbox">
          {d.tags.map((t) => (
            <span className="tagc" key={t}>
              #{t}
              <button type="button" aria-label={`Remove tag ${t}`} onClick={() => update({ tags: d.tags.filter((x) => x !== t) })}>
                ×
              </button>
            </span>
          ))}
          <input
            id="lg-tag"
            type="text"
            placeholder="add a tag ↵"
            autoComplete="off"
            aria-label="Add a tag, press enter"
            value={tagText}
            onChange={(e) => {
              const v = e.target.value
              // a pasted or typed comma ends a tag
              if (v.includes(',')) {
                v.split(',').slice(0, -1).forEach(addTag)
                setTagText(v.split(',').pop() ?? '')
              } else setTagText(v)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !(e.metaKey || e.ctrlKey) && tagText.trim()) {
                e.preventDefault()
                addTag(tagText)
                setTagText('')
              } else if (e.key === 'Backspace' && !tagText && d.tags.length) {
                update({ tags: d.tags.slice(0, -1) })
              }
            }}
            onBlur={() => {
              if (tagText.trim()) {
                addTag(tagText)
                setTagText('')
              }
            }}
          />
        </div>
        {sugg.length ? (
          <div className="chips lg-tagsug">
            {sugg.map((t, i) => (
              <button className="chip" type="button" key={t} hidden={!moreTags && i >= nv} onClick={() => addTag(t)}>
                #{t}
              </button>
            ))}
            {!moreTags && sugg.length > nv ? (
              <button className="chip lg-tmore" type="button" aria-expanded="false" onClick={() => setMoreTags(true)}>
                + {sugg.length - nv} more
              </button>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="lg-hints" hidden={!p.hinted} aria-hidden="true">
        {mode === 'like' ? null : (
          <>
            <kbd>{mode === 'ten' ? '1–0' : '1–5'}</kbd> rate · {mode === 'ten' ? null : <><kbd>again</kbd> for ½ · </>}
          </>
        )}
        <kbd>T</kbd> today · <kbd>Y</kbd> last night · <kbd>H</kbd> love · <kbd>R</kbd> rewatch · <kbd>{isMac ? '⌘↵' : 'ctrl ↵'}</kbd> {editing ? 'save' : 'log'}
      </div>

      <div className="lg-save">
        {editing ? (
          <button className="btn ghost" type="button" onClick={p.onDelete} disabled={p.saving}>
            <Icon name="trash" /> delete
          </button>
        ) : null}
        <button className="btn primary wide lg-go" type="button" ref={saveRef} aria-label={save.label} disabled={p.saving} onClick={p.onSave}>
          <span className="ls-t">
            {save.parts.map((p, n) => (
              <span key={p.k} className={`ls-p ls-${p.k}`}>
                {n ? ' · ' : ''}
                {p.t}
              </span>
            ))}
          </span>
          <span className="ls-k" aria-hidden="true">
            {isMac ? '⌘↵' : 'ctrl ↵'}
          </span>
        </button>
      </div>
    </div>
  )
}
