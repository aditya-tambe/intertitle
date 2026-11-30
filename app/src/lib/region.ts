/** The ISO-3166 country used for watch providers. */
import { getSettings } from '../settings/settings'

/** From a BCP-47 tag: "en-IN" → "IN", "pt-BR" → "BR", "ja" → null. */
export function countryFromLocale(tag: string | undefined | null): string | null {
  if (!tag) return null
  try {
    const r = new Intl.Locale(tag).region
    if (r && /^[A-Z]{2}$/.test(r)) return r
  } catch {
    /* fall through to the regex */
  }
  const m = /[-_]([A-Za-z]{2})(?:$|[-_])/.exec(tag)
  return m ? m[1].toUpperCase() : null
}

/** settings.region (unless 'auto') ?? the browser language's country ?? 'IN'. */
export function region(): string {
  const s = getSettings().region
  if (s && s !== 'auto') return s
  const nav = typeof navigator !== 'undefined' ? navigator : undefined
  return countryFromLocale(nav?.language) ?? nav?.languages?.map(countryFromLocale).find(Boolean) ?? 'IN'
}
