/**
 * Films the matcher couldn't place: search TMDB by hand and pick the right
 * one (its rows are written straight away), or skip it.
 */
import { useEffect, useId, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { searchMovies } from '../../lib/tmdb'
import { plural } from '../../lib/text'
import { useOnline } from '../../lib/useOnline'
import { Button } from '../../ui/Button'
import { Icon } from '../../ui/Icon'
import { MediaRow } from '../../ui/MediaRow'
import { SearchField } from '../../ui/SearchField'
import { LeaderRing } from '../../ui/bits'
import { useToast } from '../../ui/Toast'
import { resolveUnmatched, skipUnmatched, type UnmatchedStatus } from './importState'
import type { PlanFilm } from './letterboxd'

function useDebounced<T>(value: T, ms = 250): T {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}

function ManualSearch({ film, onDone }: { film: PlanFilm; onDone: () => void }) {
  const toast = useToast()
  const online = useOnline()
  const [q, setQ] = useState(film.name)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const query = useDebounced(q.trim())
  const res = useQuery({
    queryKey: ['import-manual', query],
    queryFn: () => searchMovies(query),
    enabled: online && query.length >= 2,
    staleTime: 5 * 60 * 1000,
  })
  const listId = useId()
  const pick = async (m: NonNullable<typeof res.data>[number]) => {
    setBusy(m.key)
    setError(null)
    try {
      await resolveUnmatched(film, m)
      toast.show({ text: `${m.title} added to your archive` })
      onDone()
    } catch {
      setError("Couldn't save that one. Try again.")
      setBusy(null)
    }
  }
  return (
    <div className="um-search">
      <SearchField value={q} onChange={setQ} label={`Search TMDB for ${film.name}`} placeholder="Search films" onClear={() => setQ('')} autoFocus aria-controls={listId} />
      {!online ? (
        <p className="type-caption text-ink-2">You're offline. Searching needs the internet.</p>
      ) : res.isFetching && !res.data ? (
        <div className="py-3">
          <LeaderRing label="Searching" />
        </div>
      ) : res.data && res.data.length === 0 ? (
        <p className="type-caption text-ink-2">No films called that. Try the original title, or fewer words.</p>
      ) : null}
      {error && (
        <p className="field-error" role="alert">
          <Icon name="error" size={16} />
          {error}
        </p>
      )}
      <ul id={listId} className="um-results" aria-label="Results">
        {(res.data ?? []).slice(0, 6).map((m) => (
          <li key={m.key}>
            <MediaRow
              media={m}
              size="sm"
              onLongPress={null}
              onClick={() => !busy && void pick(m)}
              caption={m.year ? String(m.year) : 'Year unknown'}
              aside={busy === m.key ? <LeaderRing label="Saving" /> : <span className="type-label text-ink-2">Pick</span>}
            />
          </li>
        ))}
      </ul>
    </div>
  )
}

export function UnmatchedList({ films, resolved }: { films: PlanFilm[]; resolved: Record<string, UnmatchedStatus> }) {
  const [open, setOpen] = useState<string | null>(null)
  return (
    <ul className="um-list">
      {films.map((f) => {
        const status = resolved[f.key]
        return (
          <li key={f.key} className={`um-row${status ? ' is-done' : ''}`}>
            <div className="um-head">
              <div className="grid min-w-0">
                <span className="um-title type-title-sm clamp-2 text-ink">{f.name}</span>
                <span className="type-caption text-ink-2">
                  {f.year ?? 'No year'} · {plural(f.rows, 'row')}
                  {status === 'added' && ' · Added'}
                  {status === 'skipped' && ' · Skipped'}
                </span>
              </div>
              {!status && (
                <div className="um-actions">
                  <Button small variant="secondary" aria-expanded={open === f.key} onClick={() => setOpen(open === f.key ? null : f.key)}>
                    {open === f.key ? 'Close' : 'Find'}
                  </Button>
                  <button type="button" className="btn-quiet" onClick={() => skipUnmatched(f)}>
                    Skip
                  </button>
                </div>
              )}
              {status && <Icon name={status === 'added' ? 'check' : 'minus'} size={20} label={status === 'added' ? 'Added' : 'Skipped'} />}
            </div>
            {open === f.key && !status && <ManualSearch film={f} onDone={() => setOpen(null)} />}
          </li>
        )
      })}
    </ul>
  )
}
