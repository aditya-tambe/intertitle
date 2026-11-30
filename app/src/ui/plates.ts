/**
 * The eight Plates (spec §4.4) as SVG markup: the 1.2 engravings, ported from
 * design-system/index.html (PLATES + plateSVG), not the superseded drawings
 * in _source/core.js. Light comes from the top left: 1px outlines with a
 * 1.75px pass masked to the shadow side, 0.5px detail and contour hatch;
 * hatching steps by form at two angles (light, mid, shade, deep), each
 * hatched form laid again in the next darker tone on its shadow side; stipple
 * only for light; tapered ground strokes; drawn boxes with cut corners and
 * bowed sides (never rounded-rect primitives).
 * Level by rendered width: ≥ 300 the full hero plate, 120–299 every trait at
 * lighter weights, < 120 simplified (no light tone, shadow pass or contours,
 * half the ground). Single ink: currentColor (= --color-engraving via
 * .plate-svg). Matinée draws the flat variant via --plate-flat.
 * Pure string building; ids are made unique per instance.
 */

const fx1 = (v: number) => +(+v).toFixed(2)
/* Drawn outlines, not rounded-rect primitives: a box with a small cut corner and sides that bow
   0.4 units outward, the way an engraver's burin runs a little proud of the ruler. */
const R = (x: number, y: number, w: number, h: number, r = 0) => {
  if (!r) return `M${x} ${y}H${x + w}V${y + h}H${x}Z`
  const c = fx1(Math.min(r * 0.4, 1.4))
  const b = 0.4
  const X = (v: number) => fx1(v)
  return `M${X(x + c)} ${y}Q${X(x + w / 2)} ${X(y - b)} ${X(x + w - c)} ${y}L${X(x + w)} ${X(y + c)}Q${X(x + w + b)} ${X(y + h / 2)} ${X(x + w)} ${X(y + h - c)}L${X(x + w - c)} ${X(y + h)}Q${X(x + w / 2)} ${X(y + h + b)} ${X(x + c)} ${X(y + h)}L${x} ${X(y + h - c)}Q${X(x - b)} ${X(y + h / 2)} ${x} ${X(y + c)}Z`
}
const Ci = (cx: number, cy: number, r: number) => `M${cx - r} ${cy}A${r} ${r} 0 1 0 ${cx + r} ${cy}A${r} ${r} 0 1 0 ${cx - r} ${cy}Z`
const El = (cx: number, cy: number, rx: number, ry: number) => `M${cx - rx} ${cy}A${rx} ${ry} 0 1 0 ${cx + rx} ${cy}A${rx} ${ry} 0 1 0 ${cx - rx} ${cy}Z`
const Po = (...p: number[]) => 'M' + p.reduce<string>((a, v, i) => a + (i % 2 ? ' ' + v : (i ? 'L' : '') + v), '') + 'Z'
const Li = (x1: number, y1: number, x2: number, y2: number) => `M${x1} ${y1}L${x2} ${y2}`
const around = (cx: number, cy: number, d: number, n: number, r: number, a0 = -90) =>
  Array.from({ length: n }, (_, i) => {
    const a = ((a0 + (i * 360) / n) * Math.PI) / 180
    return Ci(+(cx + d * Math.cos(a)).toFixed(1), +(cy + d * Math.sin(a)).toFixed(1), r)
  }).join('')
const can = (cx: number, y: number, rx: number, ry: number, h: number) => `M${cx - rx} ${y}V${y + h}A${rx} ${ry} 0 0 0 ${cx + rx} ${y + h}V${y}A${rx} ${ry} 0 0 1 ${cx - rx} ${y}Z`
/* Contour hatch: concentric arcs on the shadow side (light from top-left), r0..r1 every step. */
const arcs = (cx: number, cy: number, r0: number, r1: number, step: number, a0 = -25, a1 = 125) => {
  let d = ''
  for (let r = r0; r <= r1; r += step) {
    const p = (a: number) => [(cx + r * Math.cos((a * Math.PI) / 180)).toFixed(1), (cy + r * Math.sin((a * Math.PI) / 180)).toFixed(1)]
    const [x0, y0] = p(a0)
    const [x1, y1] = p(a1)
    d += `M${x0} ${y0}A${r.toFixed(1)} ${r.toFixed(1)} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1} ${y1}`
  }
  return d
}
/* Seat back: a rectangle with a rounded top (a drawn arch, not a box primitive). */
const back = (x: number, y: number, w: number, h: number, r: number) =>
  `M${x} ${y + h}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}V${y + h}Z`
/* The ground plane: tapered horizontal strokes (each a long lozenge, thick at its middle),
   shorter, thinner and more broken as they come forward. */
function groundPath(y: number, rows = 4, cx = 120): string {
  const R4: [number, number, number, [number, number][]][] = [
    [0, 112, 1.3, [[-1, 1]]],
    [3.2, 94, 0.9, [[-1, -0.12], [-0.02, 1]]],
    [6.6, 72, 0.65, [[-1, 0.28], [0.4, 1]]],
    [10.4, 46, 0.45, [[-1, -0.3], [-0.16, 0.55]]],
  ]
  let d = ''
  R4.slice(0, rows).forEach(([dy, L, t, segs]) =>
    segs.forEach(([a, b]) => {
      const x1 = fx1(cx + a * L)
      const x2 = fx1(cx + b * L)
      const xm = fx1((x1 + x2) / 2)
      const yy = y + dy
      d += `M${x1} ${yy}L${xm} ${fx1(yy - t / 2)}L${x2} ${yy}L${xm} ${fx1(yy + t / 2)}Z`
    }),
  )
  return d
}

/** [tone, path, transform?]: tone l / h / x / s / p / beam; a trailing "!" lays paper under it first. */
type Region = [string, string] | [string, string, string]
type LinePath = string | [string, string]
/** [clip path, contour strokes]: the strokes are clipped to the form. */
type Contour = [string, string]
interface Drawing {
  ground?: number
  regions: Region[]
  lines: LinePath[]
  fines: LinePath[]
  contours?: Contour[]
  extra?: string
}

export interface PlateDef {
  n: string
  name: string
  draw: () => Drawing
}

export const PLATES: PlateDef[] = [
  { n: 'I', name: 'The Projectionist', draw() { return { ground: 176,
    regions: [['beam', Po(158, 93, 236, 46, 236, 154, 158, 107)], ['x', R(64, 170, 52, 6, 1)], ['h', Po(82, 124, 98, 124, 102, 170, 78, 170)],
      ['x', Ci(114, 52, 20)], ['p', around(114, 52, 11, 5, 4.6, -60)], ['s', Ci(114, 52, 3)],
      ['h!', R(46, 78, 86, 46, 4)], ['x', R(46, 110, 86, 14, 2)], ['p', R(54, 86, 34, 1.2) + R(54, 91, 34, 1.2) + R(54, 96, 34, 1.2)], ['x', R(132, 90, 22, 20, 2)], ['s', El(156, 100, 3.5, 10)],
      ['l', Ci(72, 44, 28)], ['h', Ci(72, 44, 13)], ['p', around(72, 44, 19.5, 5, 6.2)], ['s', Ci(72, 44, 4)], ['p', Ci(72, 44, 1.4)], ['s', Ci(28, 114, 3.2)]],
    lines: [R(46, 78, 86, 46, 4), R(132, 90, 22, 20, 2), El(156, 100, 3.5, 10), Ci(72, 44, 28), Ci(114, 52, 20), Po(82, 124, 98, 124, 102, 170, 78, 170), R(64, 170, 52, 6, 1), Li(78, 70, 84, 78), Li(108, 70, 104, 78), Li(46, 100, 28, 114)],
    fines: [Li(158, 93, 236, 46), Li(158, 107, 236, 154), Li(160, 100, 236, 100), Li(160, 97, 236, 74), Li(160, 103, 236, 126), Ci(72, 44, 25)],
    contours: [[Ci(72, 44, 28) + around(72, 44, 19.5, 5, 6.2) + Ci(72, 44, 13), arcs(72, 44, 14.5, 27, 2.1)], [Ci(114, 52, 20) + around(114, 52, 11, 5, 4.6, -60) + Ci(114, 52, 3), arcs(114, 52, 5, 19, 2.4)]] }; } },
  { n: 'II', name: 'The Reel', draw() { return { ground: 178,
    regions: [['x', El(96, 179, 58, 4)], ['h', Ci(84, 114, 62)], ['x', Ci(84, 114, 25)], ['p', around(84, 114, 41, 3, 13.5, -90)], ['s', Ci(84, 114, 7)], ['p', Ci(84, 114, 2.4)],
      ['x', El(176, 180, 60, 5)], ['h!', can(176, 150, 56, 13, 14)], ['x', `M200 157V171A56 13 0 0 0 232 162V150A56 13 0 0 1 200 157Z`], ['l!', El(176, 150, 56, 13)], ['p', R(140, 154, 30, 7)]],
    lines: [Ci(84, 114, 62), Ci(84, 114, 7), can(176, 150, 56, 13, 14), El(176, 150, 56, 13), 'M60 172C74 184 98 186 120 180'],
    fines: [Ci(84, 114, 57), El(176, 150, 50, 10.5), around(84, 114, 41, 3, 13.5, -90), 'M64 176C78 186 100 188 122 184', R(140, 154, 30, 7)],
    contours: [[Ci(84, 114, 62) + around(84, 114, 41, 3, 13.5, -90) + Ci(84, 114, 25), arcs(84, 114, 27, 60, 2.6, -30, 130)]] }; } },
  { n: 'III', name: 'The House', draw() {
    const xs = [26, 93, 160]; const reg: Region[] = [['x', El(120, 179, 104, 4)]]; const lin: LinePath[] = []; const fin: LinePath[] = [];
    xs.forEach((x, i) => { reg.push(['h', R(x, 54, 54, 80, 10)], ['l', R(x + 7, 61, 40, 66, 6)]); lin.push(R(x, 54, 54, 80, 10)); fin.push(R(x + 7, 61, 40, 66, 6), Li(x + 27, 64, x + 27, 124));
      if (i === 1) { reg.push(['l!', Po(x - 2, 134, x + 56, 134, x + 63, 152, x - 9, 152)], ['x', Po(x - 9, 152, x + 63, 152, x + 63, 158, x - 9, 158)]); lin.push(Po(x - 2, 134, x + 56, 134, x + 63, 152, x - 9, 152), Po(x - 9, 152, x + 63, 152, x + 63, 158, x - 9, 158)); }
      else { reg.push(['x', R(x + 4, 134, 46, 18, 3)]); lin.push(R(x + 4, 134, 46, 18, 3)); } });
    [17, 84, 151, 218].forEach((x) => { reg.push(['x', R(x, 104, 8, 46, 2)], ['s', R(x + 1, 150, 6, 28)]); lin.push(R(x, 104, 8, 46, 2)); });
    return { ground: 178, regions: reg, lines: lin, fines: fin }; } },
  { n: 'IV', name: 'The Slate', draw() {
    const stripes = [62, 90, 118, 146, 174].map((x) => Po(x, 72, x + 14, 72, x + 4, 86, x - 10, 86)).join('');
    const stripesT = [62, 90, 118, 146, 174].map((x) => Po(x, 56, x + 14, 56, x + 4, 70, x - 10, 70)).join('');
    return { ground: 184, regions: [['x', Po(58, 177, 198, 177, 194, 183, 62, 183)], ['x', R(52, 86, 140, 90, 3)], ['p', R(60, 112, 124, 1.3) + R(60, 136, 124, 1.3) + R(60, 158, 124, 1.3) + R(120, 112, 1.3, 46)],
      ['p', R(52, 72, 140, 14)], ['s', stripes], ['p', R(52, 56, 140, 14), 'rotate(-14 52 70)'], ['s', stripesT, 'rotate(-14 52 70)'], ['s', Ci(55, 71, 3.2)]],
      lines: [R(52, 86, 140, 90, 3), R(52, 72, 140, 14), [R(52, 56, 140, 14), 'rotate(-14 52 70)']], fines: [],
      /* chalk: scribbled strokes for the small fields, only the scene and take numbers as type */
      extra: '<g class="e-chalk"><path d="M64 101h38M108 101h22M64 124h22M126 124h16M64 147h18M126 147h24M64 167h30" fill="none" stroke="var(--plate-paper, var(--color-bg))" stroke-width="1.4" stroke-linecap="round" stroke-dasharray="5 2 9 2"/><text x="96" y="132" font-size="18" font-family="var(--p-font-newsreader)">7</text><text x="158" y="132" font-size="18" font-family="var(--p-font-newsreader)">3</text></g>' }; } },
  { n: 'V', name: 'The Camera', draw() { return { ground: 182,
    regions: [['x', Po(117, 118, 123, 118, 124, 186, 116, 186)], ['h!', Po(114, 118, 124, 118, 82, 182, 74, 182)], ['h!', Po(116, 118, 126, 118, 168, 182, 160, 182)], ['x', R(100, 108, 40, 12, 2)],
      ['l', Ci(102, 42, 23)], ['h', Ci(142, 38, 18)], ['p', around(102, 42, 13, 5, 5)], ['p', around(142, 38, 10, 5, 3.8)], ['s', Ci(102, 42, 3.4)], ['s', Ci(142, 38, 3)],
      ['h!', R(78, 64, 84, 46, 3)], ['x', R(138, 64, 24, 46, 3)], ['x', R(62, 74, 16, 11, 1)], ['x', R(162, 76, 16, 22, 1)], ['h!', Po(178, 73, 198, 64, 198, 110, 178, 101)], ['s', El(198, 87, 2.8, 23)]],
    lines: [R(78, 64, 84, 46, 3), Ci(102, 42, 23), Ci(142, 38, 18), R(162, 76, 16, 22, 1), Po(178, 73, 198, 64, 198, 110, 178, 101), R(62, 74, 16, 11, 1), R(100, 108, 40, 12, 2), Po(114, 118, 124, 118, 82, 182, 74, 182), Po(116, 118, 126, 118, 168, 182, 160, 182), Li(102, 42, 108, 64), Li(142, 38, 134, 64), Ci(110, 90, 6)],
    fines: [Li(98, 150, 140, 150), Li(110, 90, 120, 98)],
    /* the lens barrel and the magazines: curved hatching that runs round the form */
    contours: [[Ci(102, 42, 23) + around(102, 42, 13, 5, 5) + Ci(102, 42, 3.4), arcs(102, 42, 5, 22, 2, -30, 120)], [Ci(110, 90, 6), arcs(110, 90, 1.5, 5.5, 1.1, -20, 160)], [Ci(142, 38, 18) + around(142, 38, 10, 5, 3.8) + Ci(142, 38, 3), arcs(142, 38, 4, 17, 2.2, -20, 120)]] }; } },
  { n: 'VI', name: 'The Stub', draw() {
    let z = 'M50 70H190'; for (let y = 70, k = 0; y < 146; y += 5, k++) z += `L${k % 2 ? 190 : 185} ${y + 5}`; z += 'L50 146V116A8 8 0 0 0 50 100Z';
    return { ground: 168, regions: [['x', z, 'translate(5 6) rotate(-8 120 108)'], ['p', z, 'rotate(-8 120 108)'], ['l', z, 'rotate(-8 120 108)']],
      lines: [[z, 'rotate(-8 120 108)']], fines: [[R(60, 78, 116, 60) + Li(152, 80, 152, 136), 'rotate(-8 120 108)']],
      extra: '<g transform="rotate(-8 120 108)" class="e-ink"><text x="103" y="110" font-size="13" text-anchor="middle" letter-spacing="2">ADMIT ONE</text><path d="M78 122h56" stroke="currentColor" stroke-width=".75" stroke-dasharray="1.5 2.5"/><path d="M168 98L170.5 108 168 118 165.5 108Z M158 108L168 105.5 178 108 168 110.5Z" fill="currentColor"/></g>' }; } },
  { n: 'VII', name: 'The Keeper', draw() { return { ground: 186,
    regions: [['x', El(120, 187, 70, 4)], ['x', can(120, 168, 62, 11, 14)], ['h!', can(114, 148, 58, 11, 14)], ['l!', El(114, 148, 58, 11)], ['x!', can(126, 128, 54, 10, 14)], ['l!', El(126, 128, 54, 10)],
      ['p', R(98, 156, 26, 7)], ['l!', El(130, 106, 40, 17)], ['h', 'M100 98C112 84 150 82 166 98C150 92 120 92 100 104Z'], ['l!', 'M164 108C182 118 168 132 140 126C122 123 104 122 96 116C110 118 128 120 142 120C160 120 168 116 164 108Z'],
      ['l!', Ci(92, 106, 13)], ['h!', Po(81, 98, 83, 84, 92, 94)], ['h!', Po(94, 93, 102, 85, 103, 99)]],
    lines: [can(120, 168, 62, 11, 14), can(114, 148, 58, 11, 14), El(114, 148, 58, 11), can(126, 128, 54, 10, 14), El(126, 128, 54, 10), El(130, 106, 40, 17), Ci(92, 106, 13), Po(81, 98, 83, 84, 92, 94), Po(94, 93, 102, 85, 103, 99), 'M164 108C182 118 168 132 140 126C122 123 104 122 96 116'],
    fines: ['M84 106q3 2.4 6 0', 'M94 106q3 2.4 6 0', 'M91 110l1 1 1-1', 'M120 94q4 6 2 12M134 92q4 6 2 14M148 94q3 6 1 12', El(126, 128, 48, 8), R(98, 156, 26, 7)],
    /* the cat's back: fur strokes that follow the curl of the body */
    contours: [[El(130, 106, 40, 17), 'M98 112C112 120 140 124 166 114M102 116C116 123 140 127 164 120M108 120C120 125 138 128 158 124M140 92C150 95 160 100 166 106M146 91C156 95 164 102 168 108']] }; } },
  /* The empty seat: the back of a seat in the dark house, facing a lit screen. No figure. */
  { n: 'VIII', name: 'The Seat', draw() {
    const row = Array.from({ length: 8 }, (_, i) => back(15 + i * 27.5, 110, 22, 20, 8)).join('');
    const seat = back(86, 134, 68, 60, 14);
    return {
      regions: [['h', R(8, 6, 224, 188, 3)], ['p', R(46, 20, 148, 72)], ['p', Po(108, 6, 132, 6, 194, 92, 46, 92)], ['beam', Po(108, 6, 132, 6, 194, 92, 46, 92)],
        ['x', row], ['x', back(12, 146, 66, 48, 12)], ['x', back(162, 146, 66, 48, 12)], ['l!', seat], ['x', R(78, 170, 8, 24, 2) + R(154, 170, 8, 24, 2)]],
      lines: [R(46, 20, 148, 72), seat, back(12, 146, 66, 48, 12), back(162, 146, 66, 48, 12), R(78, 170, 8, 24, 2), R(154, 170, 8, 24, 2), Li(8, 194, 232, 194)],
      fines: [R(8, 6, 224, 188, 3), R(42, 16, 156, 80), Li(108, 6, 46, 92), Li(132, 6, 194, 92), 'M90 150Q120 142 150 150', 'M120 147V194'],
      /* the seat back's curve, engraved as vertical contours that bow with the cushion */
      contours: [[seat, 'M94 152C92 168 92 182 93 194M100 150C98 167 98 182 99 194M106 149C105 166 105 182 105 194M134 149C135 166 135 182 135 194M140 150C142 167 142 182 141 194M146 152C148 168 148 182 147 194']] }; } },
]


/** Index → plate number for captions. 0 = I … 7 = VIII. */
export type PlateIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7

/** Detail level by rendered width (spec §4.4): 2 = hero (≥ 300), 1 = 120–299, 0 = below 120. */
export const plateLevel = (w?: number): 0 | 1 | 2 => (w != null && w >= 300 ? 2 : w != null && w < 120 ? 0 : 1)
/** Stroke scale for the level (×0.8 small … ×1.4 at 400 wide). */
export const plateStrokeScale = (w?: number) => [0.8, 1, 1.4][plateLevel(w)]

/**
 * Inner SVG markup (defs + layers) for plate i at a rendered width of `w` px;
 * `uid` must be unique in the document.
 */
export function plateMarkup(i: PlateIndex, uid: string, w?: number): string {
  const d = PLATES[i].draw()
  const u = uid.replace(/[^a-zA-Z0-9_-]/g, '')
  const lvl = plateLevel(w)
  const PAPER = 'var(--plate-paper, var(--color-bg))'
  const fillH: Record<string, string> = { l: lvl ? `url(#${u}l)` : PAPER, h: `url(#${u}h)`, x: `url(#${u}x)`, s: 'currentColor', p: PAPER, beam: `url(#${u}b)` }
  const darker: Record<string, string> = { l: `url(#${u}h)`, h: `url(#${u}x)`, x: `url(#${u}xd)` }
  const fillF: Record<string, string> = { l: 'var(--color-cloth-6)', h: 'var(--color-cloth-5)', x: 'var(--color-cloth-3)', s: 'var(--color-cloth-1)', p: PAPER, beam: PAPER }
  const reg = (map: Record<string, string>) =>
    d.regions
      .map(([t0, path, tr]) => {
        const op = t0.endsWith('!')
        const t = op ? t0.slice(0, -1) : t0
        const T = tr ? ` transform="${tr}"` : ''
        const base = (op && map === fillH ? `<path d="${path}" fill="${PAPER}"${T}/>` : '') + `<path d="${path}" fill="${map[t]}"${T}${t === 's' && map === fillF ? ' class="e-solid"' : ''}/>`
        // The next darker tone, masked to the form's lower right (light from the top left).
        const shade = map === fillH && lvl && darker[t] ? `<path d="${path}" fill="${darker[t]}" mask="url(#${u}m)"${T}/>` : ''
        return base + shade
      })
      .join('')
  const lp = (arr: LinePath[] | undefined, cls: string, mask = false) =>
    (arr ?? [])
      .map((x) => {
        const [p, tr] = Array.isArray(x) ? x : [x, undefined]
        return `<path class="${cls}" d="${p}"${tr ? ` transform="${tr}"` : ''}${mask ? ` mask="url(#${u}m)"` : ''}/>`
      })
      .join('')
  const clips = lvl ? (d.contours ?? []).map(([clip], k) => `<clipPath id="${u}c${k}"><path d="${clip}" clip-rule="evenodd"/></clipPath>`).join('') : ''
  const defs =
    '<defs>' +
    `<pattern id="${u}l" width="4.6" height="4.6" patternUnits="userSpaceOnUse" patternTransform="rotate(-35)"><path d="M0 0V4.6" stroke="currentColor" stroke-width=".4"/></pattern>` +
    `<pattern id="${u}h" width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(-35)"><path d="M0 0V3" stroke="currentColor" stroke-width=".5"/></pattern>` +
    `<pattern id="${u}x" width="2.6" height="2.6" patternUnits="userSpaceOnUse" patternTransform="rotate(-35)"><path d="M0 0V2.6M0 0H2.6" stroke="currentColor" stroke-width=".45"/></pattern>` +
    `<pattern id="${u}xd" width="1.8" height="1.8" patternUnits="userSpaceOnUse" patternTransform="rotate(-35)"><path d="M0 0V1.8M0 0H1.8" stroke="currentColor" stroke-width=".45"/></pattern>` +
    `<pattern id="${u}b" width="5" height="5" patternUnits="userSpaceOnUse"><circle cx="1.2" cy="1.2" r=".45" fill="currentColor"/><circle cx="3.7" cy="3.7" r=".35" fill="currentColor"/></pattern>` +
    `<linearGradient id="${u}g" x1="0" y1="0" x2="1" y2="1"><stop offset="0.44" stop-color="#000"/><stop offset="0.6" stop-color="#fff"/></linearGradient>` +
    `<mask id="${u}m" maskContentUnits="objectBoundingBox" x="-0.2" y="-0.2" width="1.4" height="1.4"><rect x="-0.2" y="-0.2" width="1.4" height="1.4" fill="url(#${u}g)"/></mask>` +
    clips +
    '</defs>'
  const cont = lvl ? (d.contours ?? []).map(([, path], k) => `<path class="e-contour" clip-path="url(#${u}c${k})" d="${path}"/>`).join('') : ''
  const ground = d.ground ? `<path class="e-ground" d="${groundPath(d.ground, lvl ? 4 : 2)}"/>` : ''
  return `${defs}${ground}<g class="e-hatch">${reg(fillH)}${cont}</g><g class="e-flat">${reg(fillF)}</g>${lp(d.lines, 'e-line')}${lvl ? lp(d.lines, 'e-heavy', true) : ''}${lp(d.fines, 'e-fine')}${d.extra ?? ''}`
}

/**
 * A full standalone SVG string (the share card's canvas export), drawn at
 * about `w` px wide. Inside an <img> there is no page for non-scaling strokes,
 * so stroke widths are given in user units (viewBox 240 wide) for that size.
 */
export function plateSVGString(i: PlateIndex, color: string, paper: string, w = 400): string {
  const k = (240 / w) * plateStrokeScale(w)
  const sw = (px: number) => +(px * k).toFixed(3)
  const css =
    `.e-line{fill:none;stroke:currentColor;stroke-width:${sw(1)};stroke-linecap:round;stroke-linejoin:round}` +
    `.e-heavy{fill:none;stroke:currentColor;stroke-width:${sw(1.75)};stroke-linecap:round;stroke-linejoin:round}` +
    `.e-fine,.e-contour{fill:none;stroke:currentColor;stroke-width:${sw(0.5)};stroke-linecap:round}` +
    `.e-ground,.e-solid{fill:currentColor}.e-flat{opacity:0}text{fill:currentColor;font-family:Georgia,serif}.e-chalk text{fill:${paper}}`
  const inner = plateMarkup(i, `x${i}`, w)
    .replace(/var\(--plate-paper, var\(--color-bg\)\)/g, paper)
    .replace(/var\(--color-bg\)/g, paper)
    .replace(/var\(--p-font-newsreader\)/g, 'Georgia, serif')
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${Math.round((w * 200) / 240)}" viewBox="0 0 240 200" style="color:${color}"><style>${css}</style>${inner}</svg>`
}
