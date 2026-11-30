/**
 * One library-shelf row (spec §12.3): face-out covers with spines between them
 * on a 1px rule-strong ledge with a 6px shadow. Lay rows out with
 * layoutShelf() from lib/covers; this renders one of them.
 * Items link to detail and long-press / right-click opens the Log sheet.
 */
import { Link } from 'react-router'
import type { CoverMedia, ShelfItem } from '../lib/covers'
import { detailPathForKey } from '../lib/routes'
import { useLongPress } from '../lib/useLongPress'
import { useLogSheet } from '../components/logSheet'
import { Cover } from './Cover'
import { Spine } from './Spine'

export interface ShelfRowProps<M extends CoverMedia & { key: string }> {
  items: ShelfItem<M>[]
  /** Cover height (132 comfortable / 112 compact). */
  height: number
  /** A single unbroken row inside a horizontal scroller. */
  single?: boolean
  /** Accession number per media key, printed on Binding covers. */
  accessions?: Map<string, number>
  className?: string
}

function Item<M extends CoverMedia & { key: string }>({ item, height, accession }: { item: ShelfItem<M>; height: number; accession?: number }) {
  const log = useLogSheet()
  const media = item.kind === 'cover' || item.kind === 'spine' ? item.media : null
  const lp = useLongPress(media ? () => log.open({ mediaKey: media.key }) : undefined)
  if (item.kind === 'gap') return <div className="gap" style={{ width: item.width }} aria-hidden="true" />
  if (item.kind === 'sliver') return <Spine media={{ title: '' }} spec={item.spec} titled={false} />
  const m = item.media
  const name = `${m.title}${m.year ? `, ${m.year}` : ''}`
  if (item.kind === 'spine')
    return (
      <Link to={detailPathForKey(m.key)} className="sp" aria-label={name} {...lp}>
        <Spine media={m} spec={item.spec} titled={item.titled} height={height} label={false} />
      </Link>
    )
  return (
    <Link to={detailPathForKey(m.key)} className={`sc${item.lean ? ' is-lean' : ''}`} aria-label={name} {...lp}>
      <Cover media={m} spec={item.spec} accession={accession} label={false} width={Math.round((height * 2) / 3)} />
    </Link>
  )
}

export function ShelfRow<M extends CoverMedia & { key: string }>({ items, height, single, accessions, className = '' }: ShelfRowProps<M>) {
  return (
    <div className={`shelf-row${single ? ' is-single' : ''} ${className}`} style={{ ['--shelf-cover-h' as string]: `${height}px` }}>
      {items.map((it, i) => (
        <Item key={it.kind === 'cover' || it.kind === 'spine' ? it.media.key : `${it.kind}-${i}`} item={it} height={height} accession={it.kind === 'cover' ? accessions?.get(it.media.key) : undefined} />
      ))}
    </div>
  )
}
