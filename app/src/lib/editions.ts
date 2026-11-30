/**
 * The four editions as data (spec §3, §11.1). Pure: no DOM, safe in tests.
 * Colours here are only for JS maths (fitAccent, canvas export); the UI always
 * reads CSS tokens from tokens.css.
 */

export type Theme = 'cyanotype' | 'matinee' | 'magichour' | 'screening'
export type Mode = 'light' | 'dark'
export type TypePairing = 'bookish' | 'arthouse' | 'bauhaus' | 'mincho'
export type Corners = 'square' | 'ticket' | 'arch'
export type Display = 'grid' | 'shelf' | 'list'
export type RatingMode = 'stars' | 'ten' | 'like'
export type StampStyle = 'hairline' | 'seal'

export const THEMES: Theme[] = ['cyanotype', 'matinee', 'magichour', 'screening']

export interface Palette {
  bg: string
  surface: string
  ink: string
  ink2: string
  muted: string
  marker: string
  /** Text checks run against this (Magic Hour: its worst wash stop). */
  textCheckBg: string
  /** Used for canvas exports (share card). */
  rule: string
  engraving?: string
}

export interface Swatch {
  name: string
  light: string
  dark: string
}

export interface Edition {
  id: Theme
  name: string
  lightName: string
  darkName: string
  mood: string
  defaults: { mode: 'light' | 'dark' | 'system'; type: TypePairing; corners: Corners; display: Display; rating: RatingMode }
  stamp: StampStyle
  /** Index into the plate set used for this edition's previews. */
  plate: number
  /** Curated accents 1–4 (index 0 = the edition default). */
  accents: [Swatch, Swatch, Swatch, Swatch]
  pal: Record<Mode, Palette>
  /** Placeholder cover generator (spec §9): archetype weights binding/still/label/leader and cloth groups. */
  covers: { mix: [number, number, number, number]; dark: number[]; light: number[]; sky: number[]; ground: number[] }
}

export const EDITIONS: Record<Theme, Edition> = {
  cyanotype: {
    id: 'cyanotype',
    name: 'Cyanotype',
    lightName: 'Cyanotype',
    darkName: 'Blueprint Night',
    mood: 'Cream laid paper, a blue engraving and one mustard marker.',
    defaults: { mode: 'system', type: 'bookish', corners: 'arch', display: 'shelf', rating: 'stars' },
    stamp: 'hairline',
    plate: 0,
    accents: [
      { name: 'Cyanotype', light: '#2F4C8F', dark: '#8FA8D8' },
      { name: 'Oxblood', light: '#7A2620', dark: '#D9928A' },
      { name: 'Verdigris', light: '#2F6A5E', dark: '#8CC2B3' },
      { name: 'Aubergine ink', light: '#4E3352', dark: '#B9A3C4' },
    ],
    pal: {
      light: { bg: '#F2ECDF', surface: '#F7F2E7', ink: '#221E1A', ink2: '#3E3830', muted: '#655F56', marker: '#E3B23C', textCheckBg: '#F2ECDF', rule: '#D6CCB8', engraving: '#3A5A9E' },
      dark: { bg: '#1C1B19', surface: '#252320', ink: '#ECE6DA', ink2: '#C9C1B2', muted: '#9A9184', marker: '#C99A3A', textCheckBg: '#1C1B19', rule: '#34312C', engraving: '#9DB3DD' },
    },
    covers: { mix: [50, 25, 15, 10], dark: [2, 3, 6, 1], light: [4, 5], sky: [4, 5, 1], ground: [3, 6, 2] },
  },
  matinee: {
    id: 'matinee',
    name: 'Matinée',
    lightName: 'Matinée',
    darkName: 'Late Show',
    mood: 'Monochrome Bauhaus paper. The marker is a punch of ink.',
    defaults: { mode: 'system', type: 'bauhaus', corners: 'ticket', display: 'grid', rating: 'stars' },
    stamp: 'seal',
    plate: 6,
    accents: [
      { name: 'Ink', light: '#111111', dark: '#EDEAE3' },
      { name: 'Bleach bypass', light: '#3F5F5C', dark: '#93B5B0' },
      { name: 'Carbon red', light: '#8E1F17', dark: '#E08A80' },
      { name: 'Graphite blue', light: '#3B4A63', dark: '#A3B3D1' },
    ],
    pal: {
      light: { bg: '#F6F4EE', surface: '#FBFAF6', ink: '#111111', ink2: '#333333', muted: '#67635C', marker: '#111111', textCheckBg: '#F6F4EE', rule: '#E6E1D7', engraving: '#333333' },
      dark: { bg: '#191817', surface: '#222120', ink: '#EDEAE3', ink2: '#C8C3BA', muted: '#8F8A82', marker: '#EDEAE3', textCheckBg: '#191817', rule: '#2F2D2A', engraving: '#BEB8AD' },
    },
    covers: { mix: [40, 10, 30, 20], dark: [1, 2, 3], light: [4, 5, 6], sky: [5, 6, 4], ground: [1, 2, 3] },
  },
  magichour: {
    id: 'magichour',
    name: 'Magic Hour',
    lightName: 'Magic Hour',
    darkName: 'Dusk',
    mood: 'Sun-bleached sand, long window shadows, thin clock numerals.',
    defaults: { mode: 'system', type: 'bookish', corners: 'arch', display: 'list', rating: 'ten' },
    stamp: 'hairline',
    plate: 7,
    accents: [
      { name: 'Safelight', light: '#9A4A1A', dark: '#E59A55' },
      { name: 'Autochrome', light: '#5A5A1E', dark: '#B8B86A' },
      { name: 'Dusk rose', light: '#8A3E3A', dark: '#E39A94' },
      { name: 'Shade teal', light: '#275A5A', dark: '#7FC0BE' },
    ],
    pal: {
      light: { bg: '#F1E3C8', surface: '#F7EDDA', ink: '#2B2118', ink2: '#4A3A2A', muted: '#66523D', marker: '#EDB24A', textCheckBg: '#E8D3AF', rule: '#DCC7A3', engraving: '#7A4E2A' },
      dark: { bg: '#201A15', surface: '#2A221B', ink: '#F0E2CA', ink2: '#D4C3A6', muted: '#A8957A', marker: '#8A5A22', textCheckBg: '#2A2018', rule: '#3A2F25', engraving: '#D9B78A' },
    },
    covers: { mix: [35, 40, 15, 10], dark: [2, 4, 6], light: [1, 3, 5], sky: [3, 1, 5], ground: [4, 2, 6] },
  },
  screening: {
    id: 'screening',
    name: 'Screening Room',
    lightName: 'House Lights',
    darkName: 'Screening Room',
    mood: 'A charcoal stage, bone type, red as small jewellery.',
    defaults: { mode: 'dark', type: 'mincho', corners: 'square', display: 'shelf', rating: 'stars' },
    stamp: 'seal',
    plate: 1,
    accents: [
      { name: 'Shu', light: '#B3301C', dark: '#ED6A52' },
      { name: 'Ektachrome', light: '#2F5E8A', dark: '#7FA6D6' },
      { name: 'Nitrate', light: '#3F6A4A', dark: '#9FB8A6' },
      { name: 'Bone', light: '#1A1918', dark: '#ECE8E1' },
    ],
    pal: {
      light: { bg: '#ECE7DD', surface: '#F4F0E8', ink: '#1A1918', ink2: '#3A3734', muted: '#615C55', marker: '#1A1918', textCheckBg: '#ECE7DD', rule: '#D3CCBF', engraving: '#3A3734' },
      dark: { bg: '#1F1E1C', surface: '#282624', ink: '#ECE8E1', ink2: '#BDB7AE', muted: '#9C968D', marker: '#C29243', textCheckBg: '#1F1E1C', rule: '#34322F', engraving: '#CFC8BC' },
    },
    covers: { mix: [20, 0, 60, 20], dark: [1, 2, 3, 4, 5, 6], light: [], sky: [6, 4], ground: [1, 3] },
  },
}

/** Type pairing display names (Settings, onboarding). */
export const TYPE_NAMES: Record<TypePairing, { name: string; fonts: string; mood: string }> = {
  bookish: { name: 'Bookish', fonts: 'Cormorant Garamond / Jost', mood: 'A well-kept journal' },
  arthouse: { name: 'Arthouse', fonts: 'Bodoni Moda / Newsreader', mood: 'Festival programme' },
  bauhaus: { name: 'Bauhaus', fonts: 'Jost', mood: 'Spec sheet' },
  mincho: { name: 'Mincho', fonts: 'Shippori Mincho / Zen Kaku', mood: 'Bilingual archive' },
}

/** "Blueprint Night" etc. */
export const paperName = (theme: Theme, mode: Mode) => (mode === 'light' ? EDITIONS[theme].lightName : EDITIONS[theme].darkName)

/**
 * An edition's accessible name: "Cyanotype: Cream laid paper, …", with the
 * paper name when it differs ("Cyanotype, Blueprint Night: …"). Edition
 * pickers use it instead of the mini preview's contents.
 */
export function editionLabel(theme: Theme, mode: Mode, inUse = false): string {
  const E = EDITIONS[theme]
  const paper = paperName(theme, mode)
  return `${E.name}${paper !== E.name ? `, ${paper}` : ''}${inUse ? ', in use' : ''}: ${E.mood}`
}
