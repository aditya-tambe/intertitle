/** Watch-provider regions (TMDB / JustWatch coverage) for the Region setting. Pure. */
import { autoRegion } from '../../lib/region'

export const REGIONS = [
  'AE', 'AR', 'AT', 'AU', 'BE', 'BG', 'BR', 'CA', 'CH', 'CL', 'CO', 'CZ', 'DE', 'DK', 'EC', 'EE', 'EG', 'ES', 'FI', 'FR',
  'GB', 'GR', 'HK', 'HR', 'HU', 'ID', 'IE', 'IL', 'IN', 'IS', 'IT', 'JP', 'KR', 'LT', 'LV', 'MX', 'MY', 'NG', 'NL', 'NO',
  'NZ', 'PE', 'PH', 'PK', 'PL', 'PT', 'RO', 'RS', 'SA', 'SE', 'SG', 'SI', 'SK', 'TH', 'TR', 'TW', 'UA', 'US', 'VE', 'VN', 'ZA',
] as const

/** "IN" → "India" in the person's language (falls back to the code). */
export function regionName(code: string, locale?: string): string {
  try {
    return new Intl.DisplayNames(locale ? [locale] : undefined, { type: 'region' }).of(code) ?? code
  } catch {
    return code
  }
}

/** The country 'auto' resolves to on this browser (time zone first, then language; lib/region.ts). */
export function detectedRegion(): string {
  return autoRegion().country
}

/** The settings line under the region picker: what 'automatic' went by. */
export function autoRegionCap(from: 'zone' | 'language' | 'default'): string {
  return from === 'zone' ? 'automatic goes by your time zone.' : from === 'language' ? 'automatic goes by your phone’s language.' : 'automatic starts on india.'
}

/** Options sorted by display name, with the current value kept even if it isn't in the list. */
export function regionOptions(current: string, locale?: string): { value: string; label: string }[] {
  const codes = new Set<string>(REGIONS)
  if (current !== 'auto') codes.add(current)
  return [...codes].map((c) => ({ value: c, label: regionName(c, locale) })).sort((a, b) => a.label.localeCompare(b.label))
}
