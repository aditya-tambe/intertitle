import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { logEntry } from '../../db/entries'
import { setMeta } from '../../db/meta'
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

  it('nudges after ten films once, then at most weekly', () => {
    const at = 1_000_000
    expect(dueNudge({ name: 'a', at }, 0, at + 30 * DAY)).toBeNull() // nothing logged: nothing to lose
    expect(dueNudge({ name: 'a', at }, 3, at + DAY)).toBeNull()
    expect(dueNudge({ name: 'a', at }, 3, at + 7 * DAY)).toBe('week')
    expect(dueNudge({ name: 'a', at }, 10, at + DAY)).toBe('10')
    expect(dueNudge({ name: 'a', at, nudged10: true, nudgedAt: at + DAY }, 12, at + 2 * DAY)).toBeNull()
    expect(dueNudge({ name: 'a', at, nudged10: true, nudgedAt: at + DAY }, 12, at + 8 * DAY)).toBe('week')
  })
})

describe('where the nudge leads', () => {
  beforeEach(async () => {
    await resetDb()
    toast.mockClear()
    await logEntry({ mediaKey: 'movie:1' })
    await setMeta(META_LOCAL_ACCOUNT, { name: 'a', at: Date.now() - 8 * DAY })
  })
  afterEach(() => vi.unstubAllEnvs())
  const nudge = async (url: string) => {
    vi.stubEnv('VITE_SUPABASE_URL', url)
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', url && 'key')
    await nudgeOnce()
    return toast.mock.calls[0]?.[1].action.href
  }
  it('to signing in when this copy has sync', async () => {
    expect(await nudge('https://example.test')).toBe('/settings/account')
  })
  it('to the backup file when it has none', async () => {
    expect(await nudge('')).toBe('/settings/data#backup')
  })
})
