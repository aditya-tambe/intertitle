/**
 * The five two-ink pairs (pure data, no DOM). Ported from mockups/e-app/js/core.js PALETTES.
 * settings.ts validates against it and index.html's pre-paint script carries a copy of the hexes:
 * change a pair here AND there.
 *
 * popOn: text/icons on a pop fill. popEdge: pop marks under 24px sitting straight on paper with no disc or keyline.
 * A mark that small has to reach 3:1 on its own, which no pop does on paper, so popEdge is the deep ink in every pair
 * (look/contrast.test.ts holds the table).
 */
export interface Palette {
  name: string
  blurb: string
  paper: string
  ink: string
  pop: string
  deep: string
  popOn: string
  popEdge: string
}

export const PALETTES: readonly Palette[] = [
  { name: 'matinee', blurb: 'butter & cobalt', paper: '#FBE38E', ink: '#2F4FC8', pop: '#F0642F', deep: '#141F5C', popOn: '#141F5C', popEdge: '#141F5C' },
  { name: 'night bus', blurb: 'sodium & midnight', paper: '#E4EE78', ink: '#241E58', pop: '#FF6FA3', deep: '#0B0926', popOn: '#0B0926', popEdge: '#0B0926' },
  /* OWNER DECISION: technicolor green lifted #1F8B5B → #28A36C so text on pop buttons reads (deep on pop 3.80 → 5.07). */
  { name: 'technicolor', blurb: 'cream & lipstick', paper: '#FBEBD3', ink: '#BA1B2B', pop: '#28A36C', deep: '#45070F', popOn: '#45070F', popEdge: '#45070F' },
  { name: 'last reel', blurb: 'silver & soot', paper: '#ECE7DC', ink: '#1D1C21', pop: '#E3A52B', deep: '#000000', popOn: '#000000', popEdge: '#000000' },
  { name: 'drive-in', blurb: 'peach & pine', paper: '#FFCBB0', ink: '#0F5849', pop: '#F7D046', deep: '#03261E', popOn: '#03261E', popEdge: '#03261E' },
]

export type PaletteIndex = 0 | 1 | 2 | 3 | 4

export const PALETTE_KEYS = ['paper', 'ink', 'pop', 'deep', 'popOn', 'popEdge'] as const
export type PaletteKey = (typeof PALETTE_KEYS)[number]

/** popOn → --pop-on */
export const cssVar = (k: PaletteKey): string => `--${k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`

export const isPaletteIndex = (n: unknown): n is PaletteIndex => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n < PALETTES.length

/** The six CSS custom properties of a pair, as a React style object (for a `.film[data-pal]` printed in its own pair). */
export function paletteStyle(n: number): Record<string, string> {
  const p = PALETTES[n] ?? PALETTES[0]
  const out: Record<string, string> = {}
  for (const k of PALETTE_KEYS) out[cssVar(k)] = p[k]
  return out
}

/** The same as a CSS declaration string ("--paper:#FBE38E;--ink:…"). */
export const paletteVars = (n: number): string =>
  PALETTE_KEYS.map((k) => `${cssVar(k)}:${(PALETTES[n] ?? PALETTES[0])[k]}`).join(';')
