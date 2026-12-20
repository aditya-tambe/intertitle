/**
 * The "keep it on this phone" account: a name, stored only on this device (meta, never synced). Onboarding asks
 * everyone to pick an account; this is the no-sign-up choice. The `onboarding.` prefix keeps it through an erase
 * (db/backup.ts PREFERENCE_META), like the other first-run answers.
 *
 * A local diary has one copy, so this module also nudges toward a backup: after 10 logged films, then at most
 * once a week. A nudge is a toast that opens settings → account (sign in, and the diary uploads), or the
 * backup file on settings → data when this copy has no sync.
 */
import { alive, db } from '../../db/db'
import { getMeta, setMeta, useMeta } from '../../db/meta'
import { paths } from '../../lib/routes'
import { requestPersistence } from '../../lib/storage'
import { deviceWord, isIOS } from '../../lib/device'
import { plural } from '../../lib/text'
import { toast } from '../../look/toastStore'
import { isSyncConfigured } from './auth'
import { getRuntime, subscribeRuntime } from './store'

export const META_LOCAL_ACCOUNT = 'onboarding.account'
export const LOCAL_NAME_MAX = 24

export interface LocalAccount {
  name: string
  /** ms: when it was made. */
  at: number
  /** ms: the last backup nudge. */
  nudgedAt?: number
  /** true once the "10 films" nudge has been shown. */
  nudged10?: boolean
}

/** Trim and collapse spaces. */
export const cleanName = (raw: string) => raw.replace(/\s+/g, ' ').trim()

/** null when valid, else the message shown under the field. */
export function nameError(raw: string): string | null {
  const n = cleanName(raw)
  if (!n) return 'What should we call you?'
  if (n.length > LOCAL_NAME_MAX) return `At most ${LOCAL_NAME_MAX} characters.`
  return null
}

export const getLocalAccount = () => getMeta<LocalAccount>(META_LOCAL_ACCOUNT)

/** Live: undefined while loading, null when there is none. */
export function useLocalAccount(): LocalAccount | null | undefined {
  return useMeta<LocalAccount | null>(META_LOCAL_ACCOUNT, null)
}

/** Make (or rename) the local account, and ask the browser to keep this device's data. */
export async function setLocalAccount(raw: string): Promise<LocalAccount> {
  const prev = await getLocalAccount()
  const acct: LocalAccount = { ...prev, name: cleanName(raw), at: prev?.at ?? Date.now() }
  await setMeta(META_LOCAL_ACCOUNT, acct)
  void requestPersistence()
  return acct
}

/** iPhone / iPad Safari, not opened from the home screen: the only place a 7-day purge still applies. */
export function needsHomeScreen(): boolean {
  if (typeof navigator === 'undefined') return false
  const standalone = (navigator as Navigator & { standalone?: boolean }).standalone === true || matchMedia('(display-mode: standalone)').matches
  return isIOS() && !standalone
}

const DAY = 24 * 60 * 60 * 1000
const WEEK = 7 * DAY

/** Which nudge is due now, if any (pure, for tests). */
export function dueNudge(acct: LocalAccount, films: number, now: number): '10' | 'week' | null {
  if (films >= 10 && !acct.nudged10) return '10'
  if (films >= 1 && now - (acct.nudgedAt ?? acct.at) >= WEEK) return 'week'
  return null
}

/** Show the nudge that is due, if any (exported for tests). */
export async function nudgeOnce(): Promise<void> {
  if (getRuntime().user) return
  const acct = await getLocalAccount()
  if (!acct) return
  const films = await db.entries.filter(alive).count()
  const now = Date.now()
  const due = dueNudge(acct, films, now)
  if (!due) return
  await setMeta(META_LOCAL_ACCOUNT, { ...acct, nudgedAt: now, nudged10: acct.nudged10 || due === '10' })
  toast(`${plural(films, 'film')} logged, only on this ${deviceWord()}. back ${films === 1 ? 'it' : 'them'} up?`, {
    action: { label: 'back up →', href: isSyncConfigured() ? paths.account : `${paths.data}#backup` },
    ms: 9000,
  })
}

let nudging = false
/** Called once at startup: waits for the stored sign-in to be read, then maybe shows one nudge. */
export function startBackupNudges(delay = 6000): void {
  if (nudging || typeof window === 'undefined') return
  nudging = true
  const run = () => void nudgeOnce().catch(() => undefined)
  setTimeout(() => {
    if (getRuntime().authReady) return run()
    const off = subscribeRuntime(() => {
      if (!getRuntime().authReady) return
      off()
      run()
    })
  }, delay)
}
