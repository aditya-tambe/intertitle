/**
 * The original-title line (spec §3.8, §12.6): small tracked type, original
 * script in its own `lang`. `muted` in lists; `accent` on the detail hero and
 * the focused carousel item (that screen's one accent use).
 * Follows Settings → original titles: show / hide / only when different.
 */
import { useSettings, type Settings } from '../settings/settings'
import { fold, hasNonLatin } from '../lib/text'

/*
 * Scripts the role faces don't carry (CJK, Hangul, Indic, Thai, Arabic, Hebrew…) get the
 * script stack. Cyrillic and Greek are cased alphabets the role sets like Latin (Jost has
 * Cyrillic), so "Сталкер" reads as СТАЛКЕР in the same tracked caps as its neighbours.
 */
const cased = /^[\p{Script=Latin}\p{Script=Cyrillic}\p{Script=Greek}\p{P}\p{N}\p{Zs}\p{M}\p{S}]*$/u

export interface OriginalMedia {
  title: string
  originalTitle?: string
  originalLanguage?: string
}

/** Should the original title show for this media under this setting? */
// oxlint-disable-next-line react/only-export-components -- the visibility rule lives with its component
export function shouldShowOriginal(m: OriginalMedia, setting: Settings['originals']): boolean {
  if (!m.originalTitle || setting === 'hide') return false
  if (setting === 'show') return true
  return fold(m.originalTitle) !== fold(m.title)
}

export function OriginalTitle({ media, accent = false, className = '' }: { media: OriginalMedia; accent?: boolean; className?: string }) {
  const [settings] = useSettings()
  if (!shouldShowOriginal(media, settings.originals)) return null
  const o = media.originalTitle!
  const script = hasNonLatin(o) && !cased.test(o)
  return (
    <p className={`type-original ${accent ? 'text-accent-text' : 'text-muted'} ${className}`}>
      {script ? (
        <>
          {accent && <span aria-hidden="true">{media.title.toUpperCase()} / </span>}
          <span lang={media.originalLanguage} className="font-script normal-case tracking-[0.06em]">
            {o}
          </span>
        </>
      ) : (
        <span lang={media.originalLanguage}>{o}</span>
      )}
    </p>
  )
}
