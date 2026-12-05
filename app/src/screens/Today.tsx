/**
 * Today (mockups e-app / f-calm js/today.js): the date and tonight's pick under a giant "today.", last night's log
 * up front, the "tonight?" deck, this week as a film strip, "because you loved", and the year so far.
 * Phone stacks the blocks; ≥1000px home.css reorders them into the desktop spread.
 */
import { Deck } from '../features/today/Deck'
import { Hero } from '../features/today/Hero'
import { Loved, WeekStrip, YearBlock } from '../features/today/Rows'
import { useToday } from '../features/today/useToday'

export function Today() {
  const d = useToday()
  return (
    <div className="page">
      <div className="today-flow">
        <Hero d={d} />
        <Deck d={d} />
        {d.ready ? (
          <>
            <WeekStrip d={d} />
            <Loved d={d} />
            <YearBlock d={d} />
          </>
        ) : null}
      </div>
    </div>
  )
}
