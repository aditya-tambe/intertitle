/**
 * The contrast table (audit phase 3 exit check): every colour pair the CSS actually prints, in all five pairings.
 * Text needs 4.5:1 (WCAG 1.4.3); keylines, focus rings and small marks need 3:1 (WCAG 1.4.11).
 * Pop on paper/ink is NOT in the table on purpose: pop is never asked to carry meaning on its own.
 * It always sits inside a --fg keyline (house rule 1), and that keyline is what the table checks.
 */
import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { PALETTES } from './palettes'
import { contrast } from '../lib/color'

const TEXT = 4.5
const MARK = 3

/** [what, foreground key, background key, minimum] */
const TABLE = [
  ['body text: ink on paper (.light)', 'ink', 'paper', TEXT],
  ['body text: paper on ink (.dark)', 'paper', 'ink', TEXT],
  ['text on a deep ground (.deepbg, toasts, menus)', 'paper', 'deep', TEXT],
  ['text on pop (--pop-on)', 'popOn', 'pop', TEXT],
  ['text on pop (the older color: var(--deep) rules)', 'deep', 'pop', TEXT],
  ['keyline around pop on paper (--fg)', 'ink', 'paper', MARK],
  ['keyline around pop on ink (--fg)', 'paper', 'ink', MARK],
  ['focus ring on paper', 'ink', 'paper', MARK],
  ['focus ring on ink', 'paper', 'ink', MARK],
  ['small pop mark with no keyline (--pop-edge) on paper', 'popEdge', 'paper', MARK],
] as const

describe('contrast table', () => {
  for (const p of PALETTES) {
    describe(p.name, () => {
      for (const [what, fg, bg, min] of TABLE) {
        it(`${what} ≥ ${min}:1`, () => {
          const c = contrast(p[fg], p[bg])
          expect(c, `${p.name} ${fg}/${bg} = ${c.toFixed(2)}`).toBeGreaterThanOrEqual(min)
        })
      }
    })
  }

  it('index.html pre-paint carries the same hexes as palettes.ts', () => {
    const html = fs.readFileSync(path.resolve(__dirname, '../../index.html'), 'utf8')
    for (const p of PALETTES) {
      const row = [p.paper, p.ink, p.pop, p.deep, p.popOn, p.popEdge].map((h) => `'${h}'`).join(',\\s*')
      expect(html, p.name).toMatch(new RegExp(row, 'i'))
    }
  })
})

/* ---------------- the CSS keeps to the table ---------------- */
const CSS_DIR = path.resolve(__dirname, 'css')
const cssFiles = [
  ...fs.readdirSync(CSS_DIR).map((f) => path.join(CSS_DIR, f)),
  ...fs
    .readdirSync(path.resolve(__dirname, '../features'))
    .flatMap((d) => {
      const dir = path.resolve(__dirname, '../features', d)
      return fs.statSync(dir).isDirectory() ? fs.readdirSync(dir).map((f) => path.join(dir, f)) : []
    }),
].filter((f) => f.endsWith('.css'))
const css = cssFiles.map((f) => fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')).join('\n')
/** Flat list of [selector, body] (nested @media bodies are walked too). */
const rules = (() => {
  const out: [string, string][] = []
  const re = /([^{}]+)\{([^{}]*)\}/g
  let m: RegExpExecArray | null
  while ((m = re.exec(css))) out.push([m[1].trim().replace(/^@[^{]*\{/, '').trim(), m[2]])
  return out
})()

describe('css', () => {
  it('no text is dimmed with opacity (a rule that sets type does not also set opacity < 1)', () => {
    const bad = rules.filter(([, body]) => {
      // 0 < opacity < 1 (opacity: 0 is a hidden state that fades in to 1, not a dim)
      const op = /(?:^|;)\s*opacity:\s*0?\.\d*[1-9]\d*\s*(?:;|$)/.exec(body)
      return op && /(?:^|;)\s*(font|font-size|letter-spacing|text-transform)\s*:/.test(body)
    })
    expect(bad.map(([s]) => s)).toEqual([])
  })

  it('type is at least 11px and small type is in rem, so the text-size setting reaches it (audit A31, A34)', () => {
    const sizes = rules.flatMap(([sel, body]) => {
      const m = /(?:^|;)\s*(?:font-size:\s*|font:\s*(?:(?:italic|normal|\d{3})\s+)*)(\d*\.?\d+)(px|rem)\b/.exec(body)
      return m ? [[sel, parseFloat(m[1]) * (m[2] === 'rem' ? 16 : 1), m[2]] as const] : []
    })
    expect(sizes.length).toBeGreaterThan(100)
    expect(sizes.filter(([, px]) => px < 11).map(([s, px]) => `${s} ${px}px`)).toEqual([])
    expect(sizes.filter(([, px, u]) => u === 'px' && px <= 28).map(([s, px]) => `${s} ${px}px`)).toEqual([])
  })

  it('text fields are at least 16px, so iPhone Safari does not zoom on tap (audit A32)', () => {
    const bad = rules.filter(([sel]) => /\b(input|textarea)\b(?!::)/.test(sel) && !/::placeholder/.test(sel)).flatMap(([sel, body]) => {
      const m = /(?:^|;)\s*(?:font-size:\s*|font:\s*(?:(?:italic|normal|\d{3})\s+)*)(\d*\.?\d+)(px|rem)\b/.exec(body)
      if (!m) return []
      const px = parseFloat(m[1]) * (m[2] === 'rem' ? 16 : 1)
      return px < 16 ? [`${sel} ${px}px`] : []
    })
    expect(bad).toEqual([])
  })

  it('focus never paints in pop', () => {
    const bad = rules.filter(([sel, body]) => /:focus/.test(sel) && /(fill|outline-color|color|outline):[^;]*var\(--pop\)/.test(body))
    expect(bad.map(([s]) => s)).toEqual([])
  })

  it('the liked heart keeps a real keyline at any size', () => {
    const lk = rules.find(([sel]) => sel.includes('.marks .lk path') && sel.includes('.stub-lk path') && /stroke:/.test(rules.find(([s]) => s === sel)![1]))
    expect(lk?.[1]).toMatch(/vector-effect:\s*non-scaling-stroke/)
  })

  it('a pressed heart button is keylined in --fg, not pop', () => {
    for (const sel of ['.ibtn.heart[aria-pressed="true"]', '.tog.heart[aria-pressed="true"]']) {
      const r = rules.filter(([s]) => s === sel).map(([, b]) => b).join(';')
      expect(r, sel).not.toMatch(/border-color:\s*var\(--pop\)/)
    }
  })

  it('hover styles only apply where there is real hover, so they do not stick after a tap (audit A35)', () => {
    /** The CSS with every @media block that requires (hover: hover) cut out. */
    const outside = (s: string) => {
      let out = ''
      let i = 0
      for (;;) {
        const at = s.indexOf('@media', i)
        if (at < 0) return out + s.slice(i)
        const open = s.indexOf('{', at)
        out += s.slice(i, at)
        let depth = 0
        let j = open
        for (; j < s.length; j++) {
          if (s[j] === '{') depth++
          else if (s[j] === '}' && --depth === 0) break
        }
        const query = s.slice(at, open)
        out += /\(hover:\s*hover\)/.test(query) ? '' : s.slice(open + 1, j)
        i = j + 1
      }
    }
    const left = outside(css)
      .split('}')
      .map((r) => r.split('{')[0].trim())
      .filter((sel) => sel.includes(':hover') && !sel.includes('[disabled]'))
    expect(left).toEqual([])
  })
})
