/**
 * Today (mockups e-app / f-calm js/today.js): what to watch, and what you just watched (AUDIT-PLAN D10). The date,
 * "today." and last night's log (and on this day, years back); tonight's pick; up next, the next episode of each
 * show in progress; the deck as its alternative ("something else?"); this week as a film strip; "because you loved".
 * The year teaser is gone: your year has its own tab.
 * Phone stacks the blocks; ≥1000px home.css reorders them into the desktop spread.
 */
import { Deck } from '../features/today/Deck'
import { Hero } from '../features/today/Hero'
import { Loved, WeekStrip } from '../features/today/Rows'
import { UpNext } from '../features/today/UpNext'
import { useToday } from '../features/today/useToday'

export function Today() {
  const d = useToday()
  return (
    <div className="page">
      <div className="today-flow">
        <Hero d={d} />
        <UpNext d={d} />
        <Deck d={d} />
        {d.ready ? (
          <>
            <WeekStrip d={d} />
            <Loved d={d} />
          </>
        ) : null}
      </div>
    </div>
  )
}
