/**
 * "up next." (F1): the next episode of each show you're part-way through (discover/logic continueWatching), as ticket
 * stubs: the poster, the show, "s1 e4 · the episode's name". The stub opens the show; "watched" logs that episode in
 * one tap (dated like the log sheet would: a morning tap counts for last night), with undo and "rate it" on the toast.
 * Hidden when nothing is in progress.
 */
import { useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { deleteEntry } from '../../db/entries'
import { posterUrl } from '../../lib/tmdb'
import { detailPathForKey } from '../../lib/routes'
import { Icon } from '../../look/Icon'
import { animOK, announce, haptic, SPRING } from '../../look/motion'
import { useOverlay } from '../../look/overlay'
import { toast } from '../../look/toastStore'
import { Img } from '../../look/type'
import { logEpisode } from '../discover/actions'
import type { ContinueItem } from '../discover/logic'
import { defaultDate } from '../log/draft'
import { epCode } from './logic'
import type { TodayData } from './useToday'

export function UpNext({ d }: { d: TodayData }) {
  if (!d.ready || !d.upNext.length) return null
  return (
    <section className="blk light upnext-blk" aria-labelledby="un-h">
      <div className="sec-head">
        <h2 className="disp" id="un-h">
          up next.
        </h2>
      </div>
      <ul className="un-list">
        {d.upNext.map((u) => (
          <Row key={u.key} u={u} d={d} />
        ))}
      </ul>
    </section>
  )
}

/** "season 1 episode 4, the kingsroad" (what a screen reader hears for "s1 e4 · the kingsroad") */
const spokenEp = (u: Pick<ContinueItem, 'season' | 'episode' | 'episodeName'>) => `season ${u.season} episode ${u.episode}${u.episodeName ? `, ${u.episodeName}` : ''}`

function Row({ u, d }: { u: ContinueItem; d: TodayData }) {
  const o = useOverlay()
  const txt = useRef<HTMLSpanElement>(null)
  const [busy, setBusy] = useState(false)
  const t = d.info(u.key)
  const title = t?.title ?? '…'
  const code = epCode(u.season, u.episode)
  const src = posterUrl(t?.posterPath, 'w185')

  // the next episode takes the logged one's place: its line rises in
  const shown = useRef(code)
  useLayoutEffect(() => {
    if (shown.current === code) return
    shown.current = code
    if (animOK()) txt.current?.animate([{ transform: 'translateY(10px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 460, easing: SPRING })
  }, [code])

  const watched = async () => {
    if (busy) return
    setBusy(true)
    haptic(8)
    try {
      const e = await logEpisode(u.key, u.season, u.episode, defaultDate())
      const what = `${title.toLowerCase()} ${code}`
      toast(`logged: ${what}.`, {
        logged: true,
        speak: `logged ${title}, ${spokenEp(u)}`,
        undo: () => void deleteEntry(e.id).then(() => announce(`took back ${title}, ${code}`)),
        action: { label: 'rate it', onClick: () => o.openLog({ entryId: e.id }) },
      })
    } catch {
      toast("couldn't log that. try again?")
    } finally {
      setBusy(false)
    }
  }

  return (
    <li className="un-row">
      <Link className="un-main" to={detailPathForKey(u.key)} aria-label={`${title}, next: ${spokenEp(u)}`}>
        <span className="shape un-img">{src ? <Img className="fade" src={src} alt="" loading="lazy" /> : null}</span>
        <span className="un-txt" ref={txt}>
          <span className="disp un-t">{title}.</span>
          <span className="meta un-ep">
            <b>{code}</b>
            {u.episodeName ? <> · {u.episodeName.toLowerCase()}</> : null}
          </span>
          {u.seasonEpisodes > 1 ? (
            <span className="un-bar" aria-hidden="true">
              <span style={{ ['--f' as string]: String(Math.min(1, u.watchedInSeason / u.seasonEpisodes)) }} />
            </span>
          ) : null}
        </span>
      </Link>
      {/* like the deck's buttons: a round one-tap button, its word under it */}
      <span className="un-act">
        <button className="ibtn fill un-go" type="button" aria-label={`Watched ${spokenEp(u)} of ${title}`} disabled={busy} onClick={() => void watched()}>
          <Icon name="check" />
        </button>
        <span className="un-l" aria-hidden="true">
          watched
        </span>
      </span>
    </li>
  )
}
