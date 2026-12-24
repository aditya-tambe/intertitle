import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { logEntry } from '../../db/entries'
import { MetaKeys, setMeta } from '../../db/meta'
import { resetDb } from '../../test/db'
import { cleanName, dueNudge, META_LOCAL_ACCOUNT, nameError, nudgeOnce } from './localAccount'

const toast = vi.hoisted(() => vi.fn())
vi.mock('../../look/toastStore', () => ({ toast }))

const DAY = 24 * 60 * 60 * 1000

describe('local account', () => {
  it('cleans and checks names', () => {
    expect(cleanName('  aditya   t ')).toBe('aditya t')
    expect(nameError('   ')).toMatch(/call you/)
    expect(nameError('x'.repeat(25))).toMatch(/24/)
    expect(nameError('aditya')).toBeNull()
  })

  it('nudges after ten logs once, then at most weekly', () => {
    const at = 1_000_000
    expect(dueNudge({ name: 'a', at }, 0, at + 30 * DAY)).toBeNull() // nothing logged: nothing to lose
    expect(dueNudge({ name: 'a', at }, 3, at + DAY)).toBeNull()
    expect(dueNudge({ name: 'a', at }, 3, at + 7 * DAY)).toBe('week')
    expect(dueNudge({ name: 'a', at }, 10, at + DAY)).toBe('10')
    expect(dueNudge({ name: 'a', at, nudged10: true, nudgedAt: at + DAY }, 12, at + 2 * DAY)).toBeNull()
    expect(dueNudge({ name: 'a', at, nudged10: true, nudgedAt: at + DAY }, 12, at + 8 * DAY)).toBe('week')
  })

  it('stays quiet after a recent backup, or one nothing has changed since', () => {
    const at = 1_000_000
    const acct = { name: 'a', at, nudged10: true }
    const now = at + 30 * DAY
    expect(dueNudge(acct, 12, now, { at: now - 2 * DAY, changedAt: now - DAY })).toBeNull() // this week's
    expect(dueNudge(acct, 12, now, { at: now - 20 * DAY, changedAt: now - 25 * DAY })).toBeNull() // nothing new since
    expect(dueNudge(acct, 12, now, { at: now - 20 * DAY, changedAt: now - DAY })).toBe('week') // old, and logged since
    expect(dueNudge({ name: 'a', at }, 10, at + DAY, { at: at + DAY / 2, changedAt: at })).toBeNull()
  })
})

describe('the nudge', () => {
  beforeEach(async () => {
    await resetDb()
    toast.mockClear()
    await logEntry({ mediaKey: 'movie:1' })
    await logEntry({ mediaKey: 'tv:2', season: 1, episode: 1 })
    await setMeta(META_LOCAL_ACCOUNT, { name: 'a', at: Date.now() - 8 * DAY })
  })
  afterEach(() => vi.unstubAllEnvs())
  const nudge = async (url: string) => {
    vi.stubEnv('VITE_SUPABASE_URL', url)
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', url && 'key')
    await nudgeOnce(() => false)
    return toast.mock.calls[0]?.[1].action.href
  }
  it('counts logs, episodes included, and leads to the backup file, with or without sync', async () => {
    expect(await nudge('https://example.test')).toBe('/settings/data#backup')
    expect(toast.mock.calls[0]?.[0]).toMatch(/^2 logs, only on this /)
    toast.mockClear()
    await setMeta(META_LOCAL_ACCOUNT, { name: 'a', at: Date.now() - 8 * DAY })
    expect(await nudge('')).toBe('/settings/data#backup')
  })
  it('waits while something is open, without using up the nudge', async () => {
    expect(await nudgeOnce(() => true)).toBe('held')
    expect(toast).not.toHaveBeenCalled()
    await nudgeOnce(() => false)
    expect(toast).toHaveBeenCalledTimes(1)
  })
  it('skips it right after a backup', async () => {
    await setMeta(MetaKeys.backupLastAt, Date.now())
    await nudgeOnce(() => false)
    expect(toast).not.toHaveBeenCalled()
  })
})
