/**
 * Search screen (F1, PLAN §5): the full-page version of the Log sheet's search.
 * Results open their detail page; each has a quick "+" that opens the Log sheet
 * on that title (long-press / right-click does too). Recent searches are kept in
 * meta `search.recent` (newest first, max 10). The query survives a trip to a
 * detail page and back within the session.
 */
import { useRef } from 'react'
import { Header } from '../components/Header'
import { useLogSheet } from '../components/logSheet'
import { cacheSummary } from '../db/media'
import { MetaKeys, setMeta, useMeta } from '../db/meta'
import { detailPathForKey } from '../lib/routes'
import { Icon } from '../ui/Icon'
import { IconButton } from '../ui/IconButton'
import { MediaRow } from '../ui/MediaRow'
import { Button } from '../ui/Button'
import { createQueryStore, rememberSearch, type QueryStore } from '../features/log/hooks'
import { mediaCaption } from '../features/log/format'
import { SearchBox, SearchResults, type ResultItem } from '../features/log/search'
import '../features/log/log.css'

// Kept for the session so Back from a detail page returns to the same results.
const sessionStore = createQueryStore('')

export function Search() {
  const store = sessionStore
  const input = useRef<HTMLInputElement>(null)
  const log = useLogSheet()

  const remember = () => {
    const q = store.get().trim()
    if (q) void rememberSearch(q)
  }
  const prime = (item: ResultItem) => {
    remember()
    if (item.summary) void cacheSummary(item.summary)
  }
  const openLog = (item: ResultItem) => {
    prime(item)
    const go = () => log.open({ mediaKey: item.key })
    if (item.summary) cacheSummary(item.summary).then(go, go)
    else go()
  }

  const row = (item: ResultItem) => (
    <div key={item.key} onClickCapture={() => prime(item)}>
      <MediaRow
        media={item.media}
        to={detailPathForKey(item.key)}
        watched={item.watched}
        caption={mediaCaption(item.media)}
        onLongPress={() => openLog(item)}
        aside={<IconButton label={`Log ${item.media.title}`} icon="plus" size={20} onClick={() => openLog(item)} />}
      />
    </div>
  )

  return (
    <>
      <Header label="Search" />
      <section className="px-gutter pt-2 pb-12 lg:px-8">
        <div className="max-w-[720px]">
          <SearchBox ref={input} store={store} autoFocus onSubmit={remember} />
        </div>
        <SearchResults store={store} renderRow={row} listClassName="lg-screen-results is-cols" empty={<Recent store={store} focus={() => input.current?.focus()} />} />
      </section>
    </>
  )
}

function Recent({ store, focus }: { store: QueryStore; focus: () => void }) {
  const recent = useMeta<string[]>(MetaKeys.searchRecent, [])
  if (recent === undefined) return null
  if (!recent.length)
    return (
      <div className="lg-intro">
        <p className="type-quote text-ink">Find any film or show.</p>
        <p className="type-body-serif mt-3 text-ink-2">Search by title, original title, director or year. “Ozu”, “cleo”, “蜘蛛巣城” and “kurosawa 1957” all work.</p>
      </div>
    )
  return (
    <section className="lg-section max-w-[720px]" aria-labelledby="recent-searches">
      <div className="flex items-center justify-between gap-3">
        <h2 id="recent-searches" className="type-label text-ink-2">
          Recent searches
        </h2>
        <Button variant="quiet" onClick={() => void setMeta(MetaKeys.searchRecent, [])}>
          Clear
        </Button>
      </div>
      <ul className="mt-1">
        {recent.map((q) => (
          <li key={q}>
            <button
              type="button"
              className="lg-recent"
              onClick={() => {
                store.set(q)
                focus()
              }}
            >
              <Icon name="search" size={16} />
              <span className="lg-recent-q type-body">{q}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
