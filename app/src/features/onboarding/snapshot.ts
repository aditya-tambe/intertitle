/**
 * A tiny TMDB snapshot (taken 2026-12-04, from the d-onboarding mockup's fallback.js) so onboarding never looks
 * empty while the proxy is slow or unreachable: the decorative art on cards 1, 2 and 4, the "classics" mixed into
 * the three-films picker, and their title logos for the closing marquee. Live data replaces the picker's list.
 * Paths only: images still load through the proxy (lib/tmdb imageUrl).
 */
import type { MediaSummary } from '../../lib/tmdb'

/** In the Mood for Love (843) backdrop, Spirited Away (129) backdrop, three 12 Angry Men (389) stills. */
export const ART = {
  arch: '/ffQFnAUm2Uu4RU0nijpjPRf9TBT.jpg',
  circle: '/m4TUa2ciEWSlk37rOsjiSIvZDXE.jpg',
  strip: ['/w4bTBXcqXc2TUyS5Fc4h67uWbPn.jpg', '/p1nBxgrSu9Ex0Uvci1ItWWCWPlk.jpg', '/2ExdVu0AITPediwjpxGEl9e2NuF.jpg'],
} as const

const film = (tmdbId: number, title: string, year: number, posterPath: string): MediaSummary => ({ key: `movie:${tmdbId}`, type: 'movie', tmdbId, title, originalTitle: title, year, posterPath })

export const CLASSICS: MediaSummary[] = [
  film(3777, 'Throne of Blood', 1957, '/zaZFMNxJST0TtPd68yF7fNt1he8.jpg'),
  film(14696, 'Ugetsu', 1953, '/r8RiuKTIYIJBjczBVsfeP5C00CJ.jpg'),
  film(129, 'Spirited Away', 2001, '/jUo8cNmU400WtZiJss45HNXlQ2e.jpg'),
  film(843, 'In the Mood for Love', 2000, '/8BgGbbWiLNhPtkMkN0gGTnbtvBv.jpg'),
  film(496243, 'Parasite', 2019, '/7IiTTgloJzvGI1TAYymCfbfl3vT.jpg'),
  film(670, 'Oldboy', 2003, '/pWDtjs568ZfOTMbURQBYuT4Qxka.jpg'),
  film(238, 'The Godfather', 1972, '/3bhkrj58Vtu7enYsRolD1fZdja1.jpg'),
  film(76, 'Before Sunrise', 1995, '/kf1Jb1c2JAOqjuzA3H4oDM263uB.jpg'),
  film(389, '12 Angry Men', 1957, '/zhG3vKWyDRaZYoaww1UVAi29T9h.jpg'),
  film(37165, 'The Truman Show', 1998, '/vuza0WqY239yBXOadKlGwJsZJFE.jpg'),
]

/** Title logos (TMDB /movie/{id}/images) for the classics. */
export const LOGOS: Record<number, string> = {
  76: '/s0ZtQGTep8vRo0zhRevsxEQJhKY.png',
  129: '/hkUi1Z15Ymj9GNamWQkzUhehLuy.png',
  238: '/kysDTCloxUPJ1BILI4f8gs74fcr.png',
  389: '/4MswIYfPj61xKIIkkAEjk6mjlHL.png',
  670: '/6ipkwcs7iXUGcrCGXgYERduuTtV.png',
  843: '/ta3mZgHYQC394qq3zYXjuj3ASP5.png',
  3777: '/eAyhSCXBDyjqPTQqMtiVJPBsT3Q.png',
  14696: '/kxe9FzQaMXM6feYrv29xmNuHhEQ.png',
  37165: '/dD0oQGYGTm4oJqte5eCuRtjQtV7.png',
  496243: '/eEGZWCv0OYbMLCaNsDl1cgrvnWR.png',
}

/** Two classics, then one trending film, and so on (the mockup's mix); no duplicates, posters only. */
export function interleave(classics: MediaSummary[], trending: MediaSummary[]): MediaSummary[] {
  const c = classics.slice()
  const t = trending.slice()
  const out: MediaSummary[] = []
  const seen = new Set<string>()
  while (c.length || t.length) {
    for (const f of [c.shift(), c.shift(), t.shift()]) {
      if (f && f.posterPath && !seen.has(f.key)) {
        seen.add(f.key)
        out.push(f)
      }
    }
  }
  return out
}
