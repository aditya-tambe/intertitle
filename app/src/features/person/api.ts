/**
 * The person page's one TMDB call: the person and every credit (combined_credits, films and shows), through the
 * proxy and the shared 429 gate (lib/tmdb). Cached by TanStack Query for the session, like a film's extras.
 * Links into a person page pass what they already know (name, photo) as router state, so the head prints at once
 * and an offline visit can still say whose page it is.
 */
import { useQuery } from '@tanstack/react-query'
import { tmdb } from '../../lib/tmdb'
import type { RawPerson } from './logic'

export interface PersonLinkState {
  person?: { name: string; profilePath?: string | null }
}

/** Router state for a link to a person page. */
export const personState = (name: string, profilePath?: string | null): PersonLinkState => ({ person: { name, profilePath: profilePath ?? null } })

/** What a link said about the person (router state), if anything. */
export function linkedPerson(state: unknown): PersonLinkState['person'] | null {
  const p = (state as PersonLinkState | null)?.person
  return p && typeof p.name === 'string' && p.name ? p : null
}

export function usePersonRaw(id: number) {
  return useQuery({
    queryKey: ['person', id],
    queryFn: ({ signal }) => tmdb<RawPerson>(`/person/${id}`, { append_to_response: 'combined_credits' }, { signal }),
    enabled: id > 0,
    staleTime: 6 * 60 * 60 * 1000,
    retry: 1,
  })
}
