/**
 * Username accounts (PLAN §3.3): a username + password maps to a synthetic
 * email `${username}@users.intertitle.app`, so Supabase's email/password
 * auth does the work. Pure helpers, unit-tested.
 *
 * Security: anyone with the anon key can request a password reset for such
 * an address. A deployer who adds custom SMTP must use a domain they control
 * (VITE_USERNAME_EMAIL_DOMAIN, set before the first username account exists)
 * or keep recovery mail off; see supabase/README.md §3a.
 */

export const USERNAME_RE = /^[a-z0-9_]{3,20}$/
export const PASSWORD_MIN = 8
const DOMAIN_RE = /^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/
const configuredDomain = (import.meta.env.VITE_USERNAME_EMAIL_DOMAIN ?? '').trim().toLowerCase()
/** The synthetic email domain: VITE_USERNAME_EMAIL_DOMAIN when it is a valid host name, else the default. */
export const SYNTHETIC_EMAIL_DOMAIN = DOMAIN_RE.test(configuredDomain) ? configuredDomain : 'users.intertitle.app'

/** Lower-case and trim what the person typed (usernames are case-insensitive). */
export function normaliseUsername(raw: string): string {
  return raw.trim().toLowerCase()
}

/** null when valid, else the message shown under the field. */
export function usernameError(raw: string): string | null {
  const u = normaliseUsername(raw)
  if (!u) return 'Choose a username.'
  if (u.length < 3) return 'At least 3 characters.'
  if (u.length > 20) return 'At most 20 characters.'
  if (!USERNAME_RE.test(u)) return 'Use only a–z, 0–9 and _.'
  return null
}

export function passwordError(pw: string): string | null {
  if (!pw) return 'Enter a password.'
  if (pw.length < PASSWORD_MIN) return `At least ${PASSWORD_MIN} characters.`
  return null
}

export function usernameToEmail(raw: string): string {
  return `${normaliseUsername(raw)}@${SYNTHETIC_EMAIL_DOMAIN}`
}

/** The username behind a synthetic email, or null for a real email. */
export function emailToUsername(email: string | null | undefined): string | null {
  if (!email) return null
  const suffix = `@${SYNTHETIC_EMAIL_DOMAIN}`
  return email.toLowerCase().endsWith(suffix) ? email.slice(0, -suffix.length).toLowerCase() : null
}
