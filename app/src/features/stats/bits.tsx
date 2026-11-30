/** Small Stats pieces shared by the Stats screen and the Year card. */

import { Link } from 'react-router'
import { paths } from '../../lib/routes'
import { LineArrow } from '../../ui/LineArrow'
import { Plate } from '../../ui/Plate'
import './stats.css'

/**
 * "Year in film" card on Stats (spec §12.8 item 8): a full-width arch with
 * Plate VIII and the year as numeral-xl (at 96 here), "Your year in film" and
 * a small line-arrow "Open". The whole card is one link to /year/:year. No
 * marker here: Stats already spends it.
 */
export function YearInFilmLink({ year, count }: { year: number; count: number }) {
  return (
    <div className="st-yearlink arch-wrap">
      <div className="arch">
        <Plate index={7} width={150} caption={false} label="Plate VIII, The Seat: an empty cinema seat facing a lit screen" />
        <div className="type-numeral-xl st-year-num tnum text-ink" aria-hidden="true">
          {year}
        </div>
        <span className="type-label text-ink-2">Your year in film</span>
        <span className="cta is-sm text-ink" aria-hidden="true">
          Open <LineArrow length={40} />
        </span>
        <Link to={paths.year(year)} aria-label={`Open your year in film, ${year}: ${count} logged`} />
      </div>
    </div>
  )
}
