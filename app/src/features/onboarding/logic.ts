/**
 * Onboarding logic (spec §13, PLAN §5 F9), kept pure so it can be unit-tested.
 */
import { MetaKeys, setMeta } from '../../db/meta'
import type { Mode, Theme } from '../../lib/editions'
import { paths } from '../../lib/routes'

export const STEP_COUNT = 3
export type Step = 1 | 2 | 3

/** `?step=` → 1..3 (anything else is step 1). */
export function parseStep(raw: string | null | undefined): Step {
  const n = Number(raw)
  return n === 2 || n === 3 ? n : 1
}

/** How onboarding ends: the three start choices, or Skip. */
export type FinishChoice = 'log' | 'import' | 'look' | 'skip'

/**
 * Where the gate wanted to go before it sent us here. Only same-app paths are
 * honoured (no protocol-relative "//host", no bouncing back to /welcome).
 */
export function safeReturnPath(from: unknown): string {
  if (typeof from !== 'string' || !from.startsWith('/') || from.startsWith('//')) return paths.today
  if (from === paths.welcome || from.startsWith(`${paths.welcome}?`) || from.startsWith(`${paths.welcome}/`)) return paths.today
  return from
}

/** The route each choice lands on. `?log=1` makes Layout open the Log sheet; `#import` scrolls Data to the importer. */
export function finishTarget(choice: FinishChoice, from?: unknown): string {
  switch (choice) {
    case 'log':
      return `${paths.today}?log=1`
    case 'import':
      return `${paths.data}#import`
    default:
      return safeReturnPath(from)
  }
}

/** Marks onboarding done (meta `onboarding.done`), so the first-run gate never shows it again. */
export async function completeOnboarding(): Promise<void> {
  await setMeta(MetaKeys.onboardingDone, true)
}

/**
 * The mode an edition's preview phone shows: what you'd see right after
 * picking it. The edition in use shows the current mode; the others show
 * their own default (Follow system resolves to the OS; Screening Room is dark).
 */
export function previewMode(theme: Theme, current: Theme, currentMode: Mode, systemMode: Mode, defaultMode: Mode | 'system'): Mode {
  if (theme === current) return currentMode
  return defaultMode === 'system' ? systemMode : defaultMode
}

/** Radio-group arrow keys (wraps): the edition an arrow key moves to, or null for other keys. */
export function edgeStep<T>(list: readonly T[], current: T, key: string): T | null {
  const i = Math.max(0, list.indexOf(current))
  switch (key) {
    case 'ArrowRight':
    case 'ArrowDown':
      return list[(i + 1) % list.length]
    case 'ArrowLeft':
    case 'ArrowUp':
      return list[(i - 1 + list.length) % list.length]
    case 'Home':
      return list[0]
    case 'End':
      return list[list.length - 1]
    default:
      return null
  }
}
