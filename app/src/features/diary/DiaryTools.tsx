/**
 * The diary toolbar: a year strip (connected boxed cells, `2026 / 14`), the
 * in-diary search and a Filter toggle that expands Type / Rating / Tags.
 * A polite live region announces the result count while anything narrows it.
 */
import { useId, useState } from 'react'
import type { RatingMode } from '../../lib/rating'
import { plural } from '../../lib/text'
import { Button } from '../../ui/Button'
import { Icon } from '../../ui/Icon'
import { SearchField } from '../../ui/SearchField'
import { Segmented } from '../../ui/Segmented'
import { Tag } from '../../ui/Tag'
import { activeFilterCount, ratingOptions, type DiaryFilter, type RatingFilter, type TypeFilter, type YearScope } from './filter'

export interface DiaryToolsProps {
  years: { year: number; count: number }[]
  total: number
  year: YearScope
  onYear: (y: YearScope) => void
  query: string
  onQuery: (q: string) => void
  filter: DiaryFilter
  onFilter: (patch: Partial<DiaryFilter>) => void
  tags: { tag: string; count: number }[]
  ratingMode: RatingMode
  /** Rows after filtering, and in the year before filtering. */
  shown: number
  inYear: number
  onClear: () => void
}

const TYPE_OPTIONS: { value: TypeFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'movie', label: 'Films' },
  { value: 'tv', label: 'Shows' },
]

const TAGS_COLLAPSED = 12

export function DiaryTools(p: DiaryToolsProps) {
  const panelId = useId()
  const active = activeFilterCount(p.filter)
  const [open, setOpen] = useState(active > 0)
  const [allTags, setAllTags] = useState(false)
  const narrowed = active > 0 || p.query.trim() !== ''
  const ratingOpts = ratingOptions(p.ratingMode)
  // A filter value the current rating style doesn't offer (e.g. "liked" after switching to stars) stays clearable.
  const ratingValue: RatingFilter = ratingOpts.some((o) => o.value === p.filter.rating) ? p.filter.rating : 'any'
  const tags = allTags ? p.tags : p.tags.slice(0, TAGS_COLLAPSED)
  // Selected tags that fall outside the collapsed list still show.
  const extra = p.filter.tags.filter((t) => !tags.some((x) => x.tag === t)).map((tag) => ({ tag, count: 0 }))

  const toggleTag = (t: string) => p.onFilter({ tags: p.filter.tags.includes(t) ? p.filter.tags.filter((x) => x !== t) : [...p.filter.tags, t] })

  const yearOptions = [
    ...p.years.map((y) => ({
      value: String(y.year),
      ariaLabel: `${y.year}, ${plural(y.count, 'entry', 'entries')}`,
      label: (
        <>
          <span>{y.year}</span>
          <span className="dy-count">{y.count}</span>
        </>
      ),
    })),
    {
      value: 'all',
      ariaLabel: `All years, ${plural(p.total, 'entry', 'entries')}`,
      label: (
        <>
          <span>All</span>
          <span className="dy-count">{p.total}</span>
        </>
      ),
    },
  ]

  return (
    <div className="diary-tools">
      {p.years.length > 1 && (
        <div className="diary-years-wrap">
          <div className="diary-years">
            <Segmented label="Year" value={String(p.year)} options={yearOptions} onChange={(v) => p.onYear(v === 'all' ? 'all' : Number(v))} />
          </div>
        </div>
      )}

      <div className="diary-searchrow">
        <SearchField value={p.query} onChange={p.onQuery} label="Search the diary" placeholder="Search the diary" />
        <Button
          variant="secondary"
          className="diary-filter-btn"
          aria-expanded={open}
          aria-controls={panelId}
          selected={active > 0}
          icon={<Icon name="filter" size={20} />}
          onClick={() => setOpen((o) => !o)}
        >
          Filter
          {active > 0 && (
            <>
              <span className="dfb-count" aria-hidden="true">
                {' '}· {active}
              </span>
              <span className="vh">, {active} on</span>
            </>
          )}
        </Button>
      </div>

      <div id={panelId} className="diary-panel" hidden={!open}>
        <div className="diary-panel-row">
          <span className="type-label text-ink-2" aria-hidden="true">
            Type
          </span>
          <Segmented label="Type" value={p.filter.type} options={TYPE_OPTIONS} onChange={(type) => p.onFilter({ type })} />
        </div>
        <div className="diary-panel-row">
          <span className="type-label text-ink-2" aria-hidden="true">
            {p.ratingMode === 'like' ? 'Liked' : p.ratingMode === 'ten' ? 'Rating · out of 10' : 'Rating · stars'}
          </span>
          <Segmented label="Rating" value={ratingValue} options={ratingOpts} onChange={(rating) => p.onFilter({ rating })} />
        </div>
        {(p.tags.length > 0 || extra.length > 0) && (
          <div className="diary-panel-row" role="group" aria-label="Tags">
            <span className="type-label text-ink-2" aria-hidden="true">
              Tags
            </span>
            <div className="diary-tags">
              {[...extra, ...tags].map(({ tag, count }) => (
                <Tag key={tag} selected={p.filter.tags.includes(tag)} onClick={() => toggleTag(tag)}>
                  {tag}
                  {count > 0 && <span className="type-caption tnum opacity-80">{count}</span>}
                </Tag>
              ))}
              {p.tags.length > TAGS_COLLAPSED && (
                <Button variant="quiet" onClick={() => setAllTags((a) => !a)} aria-expanded={allTags}>
                  {allTags ? 'Fewer tags' : `All ${p.tags.length} tags`}
                </Button>
              )}
            </div>
          </div>
        )}
      </div>

      <div className={narrowed ? 'diary-summary' : ''}>
        {/* always mounted, so the first change is announced */}
        <p className="type-caption text-ink-2" role="status" aria-live="polite">
          {narrowed ? `${plural(p.shown, 'entry', 'entries')} of ${p.inYear}${p.year === 'all' ? '' : ` in ${p.year}`}` : ''}
        </p>
        {narrowed && (
          <Button variant="quiet" onClick={p.onClear}>
            Clear filters
          </Button>
        )}
      </div>
    </div>
  )
}
