import { describe, expect, it } from 'vitest'
import { friendlyAuthError, toSyncUser } from './auth'
import { deriveStatus, syncLine, type StatusInputs } from './status'
import { emailToUsername, normaliseUsername, passwordError, usernameError, usernameToEmail } from './username'
import type { User } from '@supabase/supabase-js'

describe('username accounts', () => {
  it('validates ^[a-z0-9_]{3,20}$ after lower-casing', () => {
    expect(usernameError('adi_99')).toBeNull()
    expect(usernameError('  Adi ')).toBeNull()
    expect(usernameError('ab')).toMatch(/3/)
    expect(usernameError('a'.repeat(21))).toMatch(/20/)
    expect(usernameError('no-dash')).toMatch(/a–z/)
    expect(usernameError('émile')).toMatch(/a–z/)
    expect(usernameError('')).toBeTruthy()
  })
  it('needs 8+ character passwords', () => {
    expect(passwordError('1234567')).toBeTruthy()
    expect(passwordError('12345678')).toBeNull()
  })
  it('maps to and from the synthetic email', () => {
    expect(normaliseUsername(' Ugetsu_53 ')).toBe('ugetsu_53')
    expect(usernameToEmail('Ugetsu_53')).toBe('ugetsu_53@users.intertitle.app')
    expect(emailToUsername('ugetsu_53@users.intertitle.app')).toBe('ugetsu_53')
    expect(emailToUsername('someone@gmail.com')).toBeNull()
    expect(emailToUsername(null)).toBeNull()
  })
  it('describes a user by method', () => {
    const u = (over: Partial<User>) => ({ id: 'u1', app_metadata: {}, user_metadata: {}, aud: 'authenticated', created_at: '', ...over }) as User
    expect(toSyncUser(u({ email: 'kenji@users.intertitle.app', app_metadata: { provider: 'email' } }))).toEqual({ id: 'u1', email: null, username: 'kenji', method: 'username' })
    expect(toSyncUser(u({ email: 'k@gmail.com', app_metadata: { provider: 'google' } }))).toEqual({ id: 'u1', email: 'k@gmail.com', username: null, method: 'google' })
  })
  it('turns Supabase errors into plain sentences', () => {
    expect(friendlyAuthError({ code: 'invalid_credentials', message: 'Invalid login credentials' })).toBe("That username and password don't match.")
    expect(friendlyAuthError({ code: 'user_already_exists', message: 'User already registered' })).toBe('That username is taken.')
    expect(friendlyAuthError({ code: 'email_not_confirmed' })).toMatch(/Confirm email/)
  })
})

describe('status', () => {
  const base: StatusInputs = { configured: true, signedIn: true, online: true, phase: 'idle', pending: 0, lastSyncedAt: null }
  it('derives the state in priority order', () => {
    expect(deriveStatus({ ...base, online: false, phase: 'error' }).state).toBe('offline')
    expect(deriveStatus({ ...base, configured: false }).state).toBe('off')
    expect(deriveStatus({ ...base, signedIn: false, pending: 3 }).state).toBe('off')
    expect(deriveStatus({ ...base, phase: 'error', pending: 2 }).state).toBe('error')
    expect(deriveStatus({ ...base, phase: 'syncing', pending: 2 }).state).toBe('syncing')
    expect(deriveStatus({ ...base, pending: 2 }).state).toBe('pending')
    expect(deriveStatus(base).state).toBe('idle')
  })
  it('words the status line per §12.9', () => {
    const at = new Date(2026, 10, 30, 14, 2).getTime()
    expect(syncLine({ state: 'idle', pending: 0, lastSyncedAt: at })).toBe('On this phone · Synced 14:02')
    expect(syncLine({ state: 'pending', pending: 2, lastSyncedAt: at })).toBe('On this phone · 2 waiting')
    expect(syncLine({ state: 'offline', pending: 0, lastSyncedAt: null })).toBe('On this phone · Offline')
    expect(syncLine({ state: 'error', pending: 0, lastSyncedAt: null })).toBe('Sync paused')
    expect(syncLine({ state: 'off', pending: 0, lastSyncedAt: null })).toBe('On this phone')
  })
})
