import { beforeEach, describe, expect, it } from 'vitest'
import { getMeta, MetaKeys } from '../../db/meta'
import { resetDb } from '../../test/db'
import { THEMES } from '../../lib/editions'
import { appIconSVG, FAVICON_SVG_OPTIONS, ICON_GEOMETRY, iconPaths, LOGO_SVG_OPTIONS } from './appIcon'
import { completeOnboarding, edgeStep, finishTarget, gateFor, LOVED_SEEDS_KEY, parseStep, previewMode, safeReturnPath, saveLovedSeeds, togglePick } from './logic'
import { db } from '../../db/db'
import logoSvg from '../../../public/logo.svg?raw'
import faviconSvg from '../../../public/icon.svg?raw'

describe('parseStep', () => {
  it('reads 1–3 and falls back to 1', () => {
    expect(parseStep('2')).toBe(2)
    expect(parseStep('3')).toBe(3)
    expect(parseStep('1')).toBe(1)
    expect(parseStep(null)).toBe(1)
    expect(parseStep('4')).toBe(1)
    expect(parseStep('two')).toBe(1)
    expect(parseStep('2.5')).toBe(1)
  })
})

describe('finishTarget', () => {
  it('sends each start choice to its route', () => {
    expect(finishTarget('log')).toBe('/?log=1')
    expect(finishTarget('import')).toBe('/settings/data#import')
    expect(finishTarget('look')).toBe('/')
    expect(finishTarget('skip')).toBe('/')
  })
  it('Skip and Look around return to where the gate interrupted', () => {
    expect(finishTarget('skip', '/diary')).toBe('/diary')
    expect(finishTarget('look', '/film/603')).toBe('/film/603')
    // the explicit choices win over the return path
    expect(finishTarget('log', '/diary')).toBe('/?log=1')
  })
  it('never follows an unsafe or circular return path', () => {
    expect(safeReturnPath('//evil.example/x')).toBe('/')
    expect(safeReturnPath('https://evil.example')).toBe('/')
    expect(safeReturnPath('/welcome')).toBe('/')
    expect(safeReturnPath('/welcome?step=2')).toBe('/')
    expect(safeReturnPath(42)).toBe('/')
    expect(safeReturnPath(undefined)).toBe('/')
    expect(safeReturnPath('/welcomed')).toBe('/welcomed')
    // the gate passes the whole address, so a deep link and the "log a film" shortcut survive the welcome
    expect(safeReturnPath('/diary?tag=cinema#m-2026-11')).toBe('/diary?tag=cinema#m-2026-11')
    expect(safeReturnPath('/?log=1')).toBe('/?log=1')
  })
})

describe('gateFor', () => {
  it('a new reader gets the whole welcome', () => {
    expect(gateFor({ done: false, hasEntries: false, hasAccount: false })).toBe('show')
    expect(gateFor({ done: false, hasEntries: false, hasAccount: true })).toBe('show')
  })
  it('a diary without an account gets only the account card', () => {
    expect(gateFor({ done: false, hasEntries: true, hasAccount: false })).toBe('account')
    expect(gateFor({ done: true, hasEntries: false, hasAccount: false })).toBe('account')
  })
  it('a film page opens for anyone, so a shared link shows the film', () => {
    expect(gateFor({ done: false, hasEntries: false, hasAccount: false, titlePage: true })).toBe('ok')
    expect(gateFor({ done: true, hasEntries: true, hasAccount: false, titlePage: true })).toBe('ok')
  })
  it('everyone else carries on', () => {
    expect(gateFor({ done: true, hasEntries: false, hasAccount: true })).toBe('ok')
    expect(gateFor({ done: false, hasEntries: true, hasAccount: true })).toBe('ok')
  })
})

describe('completeOnboarding', () => {
  beforeEach(resetDb)
  it('sets meta onboarding.done', async () => {
    expect(await getMeta(MetaKeys.onboardingDone)).toBeUndefined()
    await completeOnboarding()
    expect(await getMeta(MetaKeys.onboardingDone)).toBe(true)
  })
})

describe('previewMode', () => {
  it('the edition in use previews the current mode', () => {
    expect(previewMode('cyanotype', 'cyanotype', 'dark', 'light', 'system')).toBe('dark')
  })
  it('others preview their own default, resolving Follow system', () => {
    expect(previewMode('matinee', 'cyanotype', 'dark', 'light', 'system')).toBe('light')
    expect(previewMode('screening', 'cyanotype', 'light', 'light', 'dark')).toBe('dark')
  })
})

describe('edgeStep (radio-group keys)', () => {
  it('moves and wraps', () => {
    expect(edgeStep(THEMES, THEMES[0], 'ArrowRight')).toBe(THEMES[1])
    expect(edgeStep(THEMES, THEMES[0], 'ArrowLeft')).toBe(THEMES[THEMES.length - 1])
    expect(edgeStep(THEMES, THEMES[THEMES.length - 1], 'ArrowDown')).toBe(THEMES[0])
    expect(edgeStep(THEMES, THEMES[2], 'Home')).toBe(THEMES[0])
    expect(edgeStep(THEMES, THEMES[0], 'End')).toBe(THEMES[THEMES.length - 1])
    expect(edgeStep(THEMES, THEMES[0], 'a')).toBeNull()
  })
})

describe('app icon (spec §4.2)', () => {
  it('is a 2:3 portal, 40% wide, 60% tall, based at 82%, baseline overhanging 10%', () => {
    const G = ICON_GEOMETRY
    expect(G.archW / G.tile).toBe(0.4)
    expect(G.archH / G.tile).toBe(0.6)
    expect(G.archW / G.archH).toBeCloseTo(2 / 3)
    expect(G.base / G.tile).toBe(0.82)
    const p = iconPaths(1.25, 1.375)
    expect(p.arch).toBe('M30 82V42A20 20 0 0 1 70 42V82')
    expect(p.ground).toBe('M20 82H80')
    // the lit doorway sits inside the outline with a hairline gap
    expect(p.door).toBe('M32 80V42A18 18 0 0 1 68 42V80Z')
  })
  it('is never a dot over a stem', () => {
    expect(appIconSVG()).not.toMatch(/<circle/)
  })
  it('public/logo.svg and public/icon.svg are the generator output (run the node one-liner in appIcon.ts if this fails)', () => {
    expect(logoSvg).toBe(appIconSVG(LOGO_SVG_OPTIONS))
    expect(faviconSvg).toBe(appIconSVG(FAVICON_SVG_OPTIONS))
  })
  it('the favicon carries the dark / Screening variant', () => {
    expect(faviconSvg).toContain('prefers-color-scheme:dark')
    expect(faviconSvg).toContain('#1F1E1C')
    expect(faviconSvg).toContain('#C29243')
  })
})

describe('three films (v2 onboarding)', () => {
  beforeEach(resetDb)
  const film = (id: number) => ({ key: `movie:${id}`, type: 'movie' as const, tmdbId: id, title: `Film ${id}`, originalTitle: `Film ${id}`, posterPath: `/p${id}.jpg` })
  it('togglePick adds up to three and removes on a second tap', () => {
    let picks = togglePick([], film(1))!
    picks = togglePick(picks, film(2))!
    picks = togglePick(picks, film(3))!
    expect(picks.map((p) => p.tmdbId)).toEqual([1, 2, 3])
    expect(togglePick(picks, film(4))).toBeNull()
    expect(togglePick(picks, film(2))!.map((p) => p.tmdbId)).toEqual([1, 3])
  })
  it('saveLovedSeeds stores the keys and caches the films', async () => {
    await saveLovedSeeds([film(603), film(129)])
    expect(await getMeta(LOVED_SEEDS_KEY)).toEqual(['movie:603', 'movie:129'])
    expect((await db.media.get('movie:603'))?.title).toBe('Film 603')
  })
})
