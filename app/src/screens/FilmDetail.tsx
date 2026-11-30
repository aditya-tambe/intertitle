/** /film/:tmdbId — the film page (F3, spec §12.7). */
import { DetailPage } from '../features/detail/DetailPage'

export function FilmDetail() {
  return <DetailPage type="movie" />
}
