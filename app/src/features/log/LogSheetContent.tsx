/**
 * The Log sheet's inner content (F1, spec §12.5): search → rate → stamp.
 * LogSheetHost renders it inside <Sheet> (bottom sheet on phones, a centred
 * dialog ≥1120) and remounts it on every open(); the Sheet supplies the focus
 * trap, Esc, scrim, swipe-down and focus return to the opener.
 *
 *   open()                          → search-first (tall)
 *   open({ mediaKey })              → straight to the rating state
 *   open({ mediaKey, season, … })   → rating state with that TV unit preselected
 *   open({ entryId })               → rating state editing that entry's extras
 */
import { useEffect, useMemo, useState } from 'react'
import type { LogSheetContentProps } from '../../components/logSheet'
import type { Entry } from '../../db/db'
import { getEntry } from '../../db/entries'
import type { MediaSummary } from '../../lib/tmdb'
import { IconButton } from '../../ui/IconButton'
import { LeaderRing } from '../../ui/bits'
import { createQueryStore } from './hooks'
import { unitFrom, type Unit } from './logic'
import { RateStep } from './RateStep'
import { SearchStep, type Pick } from './SearchStep'
import './log.css'

type Step =
  | { kind: 'search'; refocus: boolean }
  | { kind: 'rate'; key: string; summary?: MediaSummary; unit?: Unit; entry?: Entry; fromSearch: boolean }
  | { kind: 'loading' }
  | { kind: 'missing' }

function initialStep(opts: LogSheetContentProps['opts']): Step {
  if (opts.entryId) return { kind: 'loading' }
  if (opts.mediaKey) return { kind: 'rate', key: opts.mediaKey, unit: opts.season != null ? unitFrom(opts.season, opts.episode) : undefined, fromSearch: false }
  return { kind: 'search', refocus: false }
}

export function LogSheetContent({ opts, onClose, titleId, setTall }: LogSheetContentProps) {
  const store = useMemo(() => createQueryStore(''), [])
  const [step, setStep] = useState<Step>(() => initialStep(opts))

  // Edit an existing entry: load it first.
  useEffect(() => {
    if (!opts.entryId) return
    let off = false
    getEntry(opts.entryId).then((e) => {
      if (off) return
      if (!e || e.deletedAt) setStep({ kind: 'missing' })
      else setStep({ kind: 'rate', key: e.mediaKey, entry: e, unit: unitFrom(e.season, e.episode), fromSearch: false })
    })
    return () => {
      off = true
    }
  }, [opts.entryId])

  // The search state keeps the sheet at max height; the rating state sizes to content.
  const tall = step.kind === 'search'
  useEffect(() => setTall(tall), [tall, setTall])

  if (step.kind === 'search')
    return (
      <SearchStep
        store={store}
        titleId={titleId}
        onClose={onClose}
        refocus={step.refocus}
        onPick={(p: Pick) => setStep({ kind: 'rate', key: p.key, summary: p.summary, unit: p.unit, fromSearch: true })}
      />
    )

  if (step.kind === 'rate')
    return (
      <RateStep
        key={step.key}
        mediaKey={step.key}
        summary={step.summary}
        initialUnit={step.unit}
        entry={step.entry}
        fromSearch={step.fromSearch}
        onBack={() => setStep({ kind: 'search', refocus: true })}
        onClose={onClose}
        titleId={titleId}
        setTall={setTall}
      />
    )

  return (
    <div>
      <div className="lg-bar">
        <h2 id={titleId} className="type-sheet-head text-ink">
          {step.kind === 'missing' ? 'Entry not found' : 'Opening…'}
        </h2>
        <IconButton label="Close" icon="close" size={20} onClick={onClose} />
      </div>
      {step.kind === 'loading' ? (
        <div className="lg-status mt-4">
          <LeaderRing label="Loading the entry" />
        </div>
      ) : (
        <p className="type-body-serif mt-4 text-ink-2">That entry was removed. Nothing to edit.</p>
      )}
    </div>
  )
}
