import { beforeEach, describe, expect, it } from 'vitest'
import { resetDb } from '../../test/db'
import { db } from '../../db/db'
import { readOutbox } from '../../db/outbox'
import { addToWatchlist, removeFromWatchlist, setWatchNote } from '../../db/watchlist'
import { cleanNote, NOTE_MAX, noteLeft, noteToast } from './note'

describe('cleanNote', () => {
  it('keeps one tidy line', () => {
    expect(cleanNote('  rahul said:\n watch it   with the lights off ')).toBe('rahul said: watch it with the lights off')
    expect(cleanNote('   ')).toBe('')
  })
  it('caps at 140 without splitting an emoji', () => {
    expect(cleanNote('a'.repeat(200))).toHaveLength(NOTE_MAX)
    expect(cleanNote('a'.repeat(NOTE_MAX - 1) + '🎬🎬')).toBe('a'.repeat(NOTE_MAX - 1))
  })
})

describe('note copy', () => {
  it('counts down only near the end', () => {
    expect(noteLeft('short')).toBe('')
    expect(noteLeft('a'.repeat(130))).toBe('10 left')
    expect(noteLeft('a'.repeat(140))).toBe('that’s the lot.')
  })
  it('says what happened', () => {
    expect(noteToast('', 'lights off')).toBe('note kept.')
    expect(noteToast('old', 'new')).toBe('note changed.')
    expect(noteToast('old', '')).toBe('note cleared.')
  })
})

describe('setWatchNote', () => {
  beforeEach(resetDb)
  it('writes the note, keeps addedAt and queues a sync', async () => {
    await addToWatchlist('movie:1', { addedAt: 1000 })
    await setWatchNote('movie:1', '  from the festival  ')
    const row = (await db.watchlist.get('movie:1'))!
    expect(row.note).toBe('from the festival')
    expect(row.addedAt).toBe(1000)
    expect((await readOutbox()).some((o) => o.table === 'watchlist' && o.rowKey === 'movie:1')).toBe(true)
  })
  it('clears with an empty string (no empty note goes to the server)', async () => {
    await addToWatchlist('movie:2', { note: 'later' })
    await setWatchNote('movie:2', '')
    expect('note' in (await db.watchlist.get('movie:2'))!).toBe(false)
  })
  it('puts a dropped title back on the list with its note', async () => {
    await addToWatchlist('movie:3')
    await removeFromWatchlist('movie:3')
    await setWatchNote('movie:3', 'second chance')
    const row = (await db.watchlist.get('movie:3'))!
    expect(row.deletedAt).toBeNull()
    expect(row.note).toBe('second chance')
  })
  it('does nothing when the note is unchanged', async () => {
    await addToWatchlist('movie:4', { note: 'same' })
    const t = (await db.watchlist.get('movie:4'))!.updatedAt
    await setWatchNote('movie:4', 'same')
    expect((await db.watchlist.get('movie:4'))!.updatedAt).toBe(t)
  })
})
