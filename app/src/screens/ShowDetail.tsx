/** /show/:tmdbId: the show page (features/detail/FilmPage, with seasons and episodes). */
import { FilmPage } from '../features/detail/FilmPage'

export function ShowDetail() {
  return <FilmPage type="tv" />
}
