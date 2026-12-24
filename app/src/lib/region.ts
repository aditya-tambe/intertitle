/**
 * The ISO-3166 country used for watch providers. 'automatic' goes by the time zone first, then the language:
 * plenty of Indian phones run English (US) or English (UK), but they all sit in Asia/Kolkata.
 */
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

/**
 * Common IANA zones → country. Zones that span countries (UTC, Etc/*, Europe/Brussels is still one) are left out,
 * so those fall through to the language. Sri Lanka, Nepal, Bangladesh, Bhutan and the Maldives share India's time
 * offset (a PC set to Sri Jayawardenepura is a common slip in India) and India's services stream there, so they start
 * on India's listings; settings → region changes it.
 * Old names (Asia/Calcutta, Asia/Saigon…) are here too; some phones still report them.
 */
const ZONES: Record<string, string> = {
  'Asia/Kolkata': 'IN', 'Asia/Calcutta': 'IN', 'Asia/Colombo': 'IN', 'Asia/Kathmandu': 'IN', 'Asia/Katmandu': 'IN',
  'Asia/Dhaka': 'IN', 'Asia/Dacca': 'IN', 'Asia/Thimphu': 'IN', 'Asia/Thimbu': 'IN', 'Indian/Maldives': 'IN',
  'Asia/Karachi': 'PK', 'Asia/Dubai': 'AE', 'Asia/Muscat': 'AE', 'Asia/Riyadh': 'SA', 'Asia/Qatar': 'SA', 'Asia/Bahrain': 'SA', 'Asia/Kuwait': 'SA',
  'Asia/Jerusalem': 'IL', 'Asia/Tel_Aviv': 'IL', 'Europe/Istanbul': 'TR', 'Asia/Istanbul': 'TR',
  'Asia/Singapore': 'SG', 'Asia/Kuala_Lumpur': 'MY', 'Asia/Kuching': 'MY', 'Asia/Jakarta': 'ID', 'Asia/Makassar': 'ID', 'Asia/Jayapura': 'ID',
  'Asia/Manila': 'PH', 'Asia/Bangkok': 'TH', 'Asia/Ho_Chi_Minh': 'VN', 'Asia/Saigon': 'VN', 'Asia/Hong_Kong': 'HK',
  'Asia/Taipei': 'TW', 'Asia/Tokyo': 'JP', 'Asia/Seoul': 'KR',
  'Europe/London': 'GB', 'Europe/Belfast': 'GB', 'Europe/Dublin': 'IE', 'Europe/Lisbon': 'PT', 'Europe/Madrid': 'ES', 'Europe/Paris': 'FR',
  'Europe/Brussels': 'BE', 'Europe/Amsterdam': 'NL', 'Europe/Berlin': 'DE', 'Europe/Zurich': 'CH', 'Europe/Vienna': 'AT', 'Europe/Rome': 'IT',
  'Europe/Copenhagen': 'DK', 'Europe/Oslo': 'NO', 'Europe/Stockholm': 'SE', 'Europe/Helsinki': 'FI', 'Atlantic/Reykjavik': 'IS',
  'Europe/Warsaw': 'PL', 'Europe/Prague': 'CZ', 'Europe/Bratislava': 'SK', 'Europe/Budapest': 'HU', 'Europe/Ljubljana': 'SI', 'Europe/Zagreb': 'HR',
  'Europe/Belgrade': 'RS', 'Europe/Bucharest': 'RO', 'Europe/Sofia': 'BG', 'Europe/Athens': 'GR', 'Europe/Kiev': 'UA', 'Europe/Kyiv': 'UA',
  'Europe/Tallinn': 'EE', 'Europe/Riga': 'LV', 'Europe/Vilnius': 'LT',
  'Africa/Lagos': 'NG', 'Africa/Johannesburg': 'ZA', 'Africa/Cairo': 'EG', 'Africa/Nairobi': 'KE',
  'Australia/Sydney': 'AU', 'Australia/Melbourne': 'AU', 'Australia/Brisbane': 'AU', 'Australia/Perth': 'AU', 'Australia/Adelaide': 'AU',
  'Australia/Hobart': 'AU', 'Australia/Darwin': 'AU', 'Australia/Canberra': 'AU', 'Pacific/Auckland': 'NZ',
  'America/New_York': 'US', 'America/Chicago': 'US', 'America/Denver': 'US', 'America/Los_Angeles': 'US', 'America/Phoenix': 'US',
  'America/Anchorage': 'US', 'America/Detroit': 'US', 'America/Boise': 'US', 'America/Indiana/Indianapolis': 'US', 'Pacific/Honolulu': 'US',
  'America/Toronto': 'CA', 'America/Vancouver': 'CA', 'America/Edmonton': 'CA', 'America/Winnipeg': 'CA', 'America/Halifax': 'CA',
  'America/Montreal': 'CA', 'America/Regina': 'CA', 'America/St_Johns': 'CA',
  'America/Mexico_City': 'MX', 'America/Monterrey': 'MX', 'America/Tijuana': 'MX', 'America/Cancun': 'MX',
  'America/Sao_Paulo': 'BR', 'America/Fortaleza': 'BR', 'America/Manaus': 'BR', 'America/Recife': 'BR',
  'America/Argentina/Buenos_Aires': 'AR', 'America/Buenos_Aires': 'AR', 'America/Santiago': 'CL', 'America/Bogota': 'CO',
  'America/Lima': 'PE', 'America/Caracas': 'VE', 'America/Guayaquil': 'EC',
}

/** "Asia/Kolkata" → "IN"; null for zones that don't say (UTC, Etc/GMT+5) or aren't in the map. */
export function countryFromTimeZone(tz: string | undefined | null): string | null {
  if (!tz) return null
  if (ZONES[tz]) return ZONES[tz]
  if (tz.startsWith('Australia/')) return 'AU'
  return null
}

/** This browser's time zone, or null. */
export function deviceTimeZone(): string | null {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || null
  } catch {
    return null
  }
}

/** What 'automatic' resolves to, and from what: the time zone, else the language, else India. */
export function autoRegion(env: { timeZone?: string | null; languages?: readonly (string | undefined)[] } = {}): { country: string; from: 'zone' | 'language' | 'default' } {
  const nav = typeof navigator !== 'undefined' ? navigator : undefined
  const tz = 'timeZone' in env ? env.timeZone : deviceTimeZone()
  const byZone = countryFromTimeZone(tz)
  if (byZone) return { country: byZone, from: 'zone' }
  const langs = env.languages ?? [nav?.language, ...(nav?.languages ?? [])]
  const byLang = langs.map(countryFromLocale).find(Boolean)
  if (byLang) return { country: byLang, from: 'language' }
  return { country: 'IN', from: 'default' }
}

/** settings.region (unless 'auto') ?? the time zone's country ?? the browser language's country ?? 'IN'. */
export function region(): string {
  const s = getSettings().region
  if (s && s !== 'auto') return s
  return autoRegion().country
}
