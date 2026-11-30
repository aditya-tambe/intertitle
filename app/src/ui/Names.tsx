/**
 * Personal names with a macron (spec §5.1). The served Jost and Newsreader
 * builds place the combining macron beside Ō, Ū, Ā instead of over it
 * ("Yasujiro¯ Ozu"), so such names are set from the precomposed lowercase in
 * Cormorant Garamond 600 small caps (--font-names, class .nm-names). Names
 * without a macron stay in the surrounding face.
 */
import { Fragment, type ReactNode } from 'react'
import { hasMacron } from '../lib/text'

/** One full name ("Yasujirō Ozu"). */
export function PersonName({ name }: { name: string }) {
  if (!hasMacron(name)) return <>{name}</>
  return <span className="nm-names">{name.normalize('NFC').toLowerCase()}</span>
}

/** Several names joined by `sep` ("Yasujirō Ozu & Kōgo Noda"). */
export function PersonNames({ names, sep = ', ' }: { names: string[]; sep?: string }) {
  return (
    <>
      {names.map((n, i) => (
        <Fragment key={`${n}-${i}`}>
          {i > 0 && sep}
          <PersonName name={n} />
        </Fragment>
      ))}
    </>
  )
}

/**
 * A caption string ("1953 · 136 min · Yasujirō Ozu") with every segment that
 * carries a macron (segments split at " · " and ", ", so a whole name stays in
 * one face) set in the names face. Returns the string unchanged when it has none.
 */
// oxlint-disable-next-line react/only-export-components -- a render helper for caption strings, kept beside the names components
export function macronSafe(text: string): ReactNode {
  if (!hasMacron(text)) return text
  return text.split(/( · |, )/).map((w, i) =>
    hasMacron(w) ? (
      <span key={i} className="nm-names">
        {w.normalize('NFC').toLowerCase()}
      </span>
    ) : (
      w
    ),
  )
}
