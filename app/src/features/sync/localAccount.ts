/**
 * The "keep it on this phone" account: a name, stored only on this device (meta, never synced). Onboarding asks
 * everyone to pick an account; this is the no-sign-up choice. The `onboarding.` prefix keeps it through an erase
 * (db/backup.ts PREFERENCE_META), like the other first-run answers.
 *
 * A local diary has one copy, so this module also nudges toward a backup: after 10 logs, then at most once a week,
 * never when a backup file was saved in the last week or nothing has changed since the last one. The nudge is a
 * toast that opens the backup file on settings → data (settings → account offers signing in, and links there too).
 * It waits while a sheet, search, menu or another toast is up, so it never covers what you're doing.
 */
import { alive, db } from '../../db/db'
import { getMeta, MetaKeys, setMeta, useMeta } from '../../db/meta'
import { paths } from '../../lib/routes'
import { requestPersistence } from '../../lib/storage'
import { deviceWord, isIOS } from '../../lib/device'
import { plural } from '../../lib/text'
import { toast } from '../../look/toastStore'
import { menuOpen } from '../../look/menuStore'
import { isOverlayPath } from '../../look/overlay'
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

/**
 * Which nudge is due now, if any (pure, for tests). `logs`: live diary entries, episodes included. `backup`: when a
 * backup file was last saved, and when any entry last changed; a backup from this week, or one nothing has changed
 * since, means there's nothing to nag about.
 */
export function dueNudge(acct: LocalAccount, logs: number, now: number, backup: { at?: number; changedAt?: number } = {}): '10' | 'week' | null {
  if (backup.at && (now - backup.at < WEEK || (backup.changedAt ?? 0) <= backup.at)) return null
  if (logs >= 10 && !acct.nudged10) return '10'
  if (logs >= 1 && now - (acct.nudgedAt ?? acct.at) >= WEEK) return 'week'
  return null
}

/**
 * A sheet, search or menu is open, setup is still on screen, or another toast is up (it may be an undo): the
 * nudge would land on top of it, or replace it.
 */
export function covered(): boolean {
  if (typeof document === 'undefined') return false
  return isOverlayPath(location.pathname) || location.pathname.startsWith('/welcome') || menuOpen() || !!document.querySelector('#toast.show')
}

/** Show the nudge that is due, if any (exported for tests). 'held': one is due but something is open; try later. */
export async function nudgeOnce(isCovered = covered): Promise<'held' | void> {
  if (getRuntime().user) return
  const acct = await getLocalAccount()
  if (!acct) return
  const [logs, last, backupAt] = await Promise.all([db.entries.filter(alive).count(), db.entries.orderBy('updatedAt').last(), getMeta<number>(MetaKeys.backupLastAt)])
  const now = Date.now()
  const due = dueNudge(acct, logs, now, { at: backupAt, changedAt: last?.updatedAt })
  if (!due) return
  if (isCovered()) return 'held'
  await setMeta(META_LOCAL_ACCOUNT, { ...acct, nudgedAt: now, nudged10: acct.nudged10 || due === '10' })
  // the backup file even when sync is set up: it's what "back them up?" promises, and the account page links to it
  toast(`${plural(logs, 'log')}, only on this ${deviceWord()}. back ${logs === 1 ? 'it' : 'them'} up?`, {
    action: { label: 'back up →', href: `${paths.data}#backup` },
    ms: 9000,
  })
}

let nudging = false
/** Called once at startup: waits for the stored sign-in to be read, then maybe shows one nudge. */
export function startBackupNudges(delay = 6000): void {
  if (nudging || typeof window === 'undefined') return
  nudging = true
  // held while something is open: look again every few seconds for two minutes, then leave it for next launch
  const run = (tries = 0) =>
    void nudgeOnce()
      .then((r) => {
        if (r === 'held' && tries < 40) setTimeout(() => run(tries + 1), 3000)
      })
      .catch(() => undefined)
  setTimeout(() => {
    if (getRuntime().authReady) return run()
    const off = subscribeRuntime(() => {
      if (!getRuntime().authReady) return
      off()
      run()
    })
  }, delay)
}
