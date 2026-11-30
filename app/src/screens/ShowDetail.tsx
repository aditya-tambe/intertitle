/** /show/:tmdbId — the show page with seasons and episodes (F3, spec §12.7). */
import { DetailPage } from '../features/detail/DetailPage'

export function ShowDetail() {
  return <DetailPage type="tv" />
}
