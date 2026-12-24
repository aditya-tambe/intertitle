/**
 * Share my verdict: one diary entry printed as a 1080 × 1920 story-sized picture in the pairing on screen (paper
 * ground, ink type, the pop for the stamp and the heart): the wordmark, the poster in its own colours, the entry's
 * "no. 0047" stamp, the heart if it's loved, the title in Fraunces, the stars, a few lines of the review (none with
 * spoilers) and the date. Phones get the share sheet with the picture and the film's link as the caption; anything
 * else downloads the PNG. The words and the layout are in card.ts (tested); this file only draws.
 *
 * The poster loads through the image proxy in CORS mode, as the year card's do (features/stats/programme.ts), so
 * the canvas stays readable; a poster that fails prints as a flat panel with the title's initial.
 *
 *   shareVerdict(entry.id) → 'shared' | 'saved' | 'cancelled' | 'failed'
 *
 * It says what happened itself (a toast when it saved or failed), so a caller only needs to call it from a click.
 */
import { db, type Entry, type Media } from '../../db/db'
import { getMedia } from '../../db/media'
import { deviceWord } from '../../lib/device'
import { downloadBlob } from '../../lib/files'
import { posterUrl } from '../../lib/tmdb'
import { shownPalette } from '../../look/palette'
import { PALETTES, type Palette } from '../../look/palettes'
import { titleUrl } from '../../look/share'
import { STAR_PATH } from '../../look/starText'
import { hideToast, toast } from '../../look/toastStore'
import { getSettings } from '../../settings/settings'
import type { RatingMode } from '../../lib/rating'
import { isDated } from '../stats/compute'
import {
  H,
  PAD,
  W,
  dateLine,
  fitTitle,
  layoutVerdict,
  metaLine,
  ratingFigure,
  reviewExcerpt,
  stampText,
  starFills,
  verdictFileName,
  verdictShareText,
  wrapLines,
  type Measure,
} from './card'

const SERIF = '"Fraunces", Georgia, serif'
const SANS = '"Inter Tight", "Helvetica Neue", Arial, sans-serif'
const HEART_PATH = 'M12 20.3s-7.6-4.6-9.2-9.4C1.6 7.2 4 4 7.3 4c2 0 3.6 1.1 4.7 2.7C13.1 5.1 14.7 4 16.7 4 20 4 22.4 7.2 21.2 10.9 19.6 15.7 12 20.3 12 20.3z'
/** Long enough for a slow phone, short enough that the share sheet still counts as the tap's (browsers allow ~5s). */
const POSTER_WAIT = 3500

export interface VerdictInput {
  entry: Pick<Entry, 'mediaKey' | 'season' | 'episode' | 'rating' | 'liked' | 'rewatch' | 'review' | 'spoilers' | 'accession' | 'watchedOn' | 'tags'>
  title: string
  year?: number | null
  posterPath?: string | null
  palette: Palette
  rating: RatingMode
}

function loadImage(src: string | null): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null)
  return new Promise((res) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.decoding = 'async'
    const t = setTimeout(() => res(null), POSTER_WAIT)
    img.onload = () => {
      clearTimeout(t)
      res(img)
    }
    img.onerror = () => {
      clearTimeout(t)
      res(null)
    }
    img.src = src
  })
}

async function fontsReady() {
  if (typeof document === 'undefined' || !document.fonts) return
  await Promise.all(
    [`560 160px ${SERIF}`, `italic 440 50px ${SERIF}`, `800 28px ${SANS}`, `700 28px ${SANS}`].map((f) => document.fonts.load(f).catch(() => [])),
  )
}

/** Draw an image to fill w × h at 0,0 (object-fit: cover). */
function cover(x: CanvasRenderingContext2D, img: HTMLImageElement, w: number, h: number) {
  const s = Math.max(w / img.naturalWidth, h / img.naturalHeight)
  const dw = img.naturalWidth * s
  const dh = img.naturalHeight * s
  x.imageSmoothingQuality = 'high'
  x.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh)
}

/** Text around a circle, starting at the top (the diary's rotating badge, held still). */
function ringText(x: CanvasRenderingContext2D, text: string, cx: number, cy: number, r: number) {
  const chars = [...text]
  const total = chars.reduce((a, ch) => a + x.measureText(ch).width, 0)
  const scale = (2 * Math.PI * r) / total
  let a = -Math.PI / 2
  for (const ch of chars) {
    const w = x.measureText(ch).width * scale
    x.save()
    x.translate(cx + r * Math.cos(a + w / r / 2), cy + r * Math.sin(a + w / r / 2))
    x.rotate(a + w / r / 2 + Math.PI / 2)
    x.fillText(ch, 0, 0)
    x.restore()
    a += w / r
  }
}

/** Tracked capitals (canvas letterSpacing where the browser has it). */
function caps(x: CanvasRenderingContext2D, text: string, px: number, y: number, size: number, track: number, align: CanvasTextAlign = 'left') {
  x.font = `800 ${size}px ${SANS}`
  x.letterSpacing = `${track}px`
  x.textAlign = align
  // tracking adds a trailing space after the last letter: pull right-aligned text back by it
  x.fillText(text.toUpperCase(), align === 'right' ? px + track : px, y)
  x.textAlign = 'left'
  x.letterSpacing = '0px'
}

/** Draw the card and return it as a PNG blob. */
export async function renderVerdict(input: VerdictInput): Promise<Blob> {
  const { entry: e, palette: p } = input
  const [img] = await Promise.all([loadImage(posterUrl(input.posterPath, 'w780')), fontsReady()])
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const x = c.getContext('2d')
  if (!x) throw new Error('no canvas')
  x.textBaseline = 'alphabetic'

  // paper, with a light speckle of ink for the grain
  x.fillStyle = p.paper
  x.fillRect(0, 0, W, H)
  x.fillStyle = p.ink
  x.globalAlpha = 0.045
  for (let i = 0; i < 9000; i++) {
    const r = Math.random()
    x.fillRect(Math.random() * W, Math.random() * H, 1 + r * 2, 1 + r * 2)
  }
  x.globalAlpha = 1

  // what fits: the title first, then the layout around it
  const titleText = input.title.toLowerCase()
  const titleTrack = (size: number) => -0.035 * size
  const measureTitle: Measure = (t, size) => {
    x.font = `560 ${size}px ${SERIF}`
    x.letterSpacing = `${titleTrack(size)}px`
    const w = x.measureText(t).width
    x.letterSpacing = '0px'
    return w
  }
  const title = fitTitle(titleText, W - PAD * 2, measureTitle)
  const meta = metaLine(e, input.year)
  const figure = ratingFigure(e.rating, input.rating)
  const hasStars = input.rating === 'stars' && e.rating != null
  const excerpt = reviewExcerpt(e.review, e.spoilers)
  const measureReview: Measure = (t, size) => {
    x.font = `italic 440 ${size}px ${SERIF}`
    return x.measureText(t).width
  }
  const reviewWanted = excerpt ? wrapLines(`“${excerpt}”`, W - PAD * 2, 6, 50, measureReview) : []
  const L = layoutVerdict({
    titleSize: title.size,
    titleLines: title.lines.length,
    hasMeta: !!meta,
    hasRating: hasStars || !!figure,
    reviewLines: Math.min(5, reviewWanted.length),
  })

  // the wordmark, and what this is
  x.fillStyle = p.ink
  caps(x, 'Love, Cinema', PAD, 112, 30, 8)
  caps(x, 'my verdict', W - PAD, 112, 24, 6, 'right')

  // a perforation under the head, like the diary's between months
  x.save()
  x.beginPath()
  x.rect(0, 140, W, 14)
  for (let hx = 7; hx < W + 14; hx += 14) {
    x.moveTo(hx + 5, 147)
    x.arc(hx, 147, 5, 0, Math.PI * 2, true)
  }
  x.globalAlpha = 0.9
  x.fill('evenodd')
  x.restore()

  // the poster: a knock-out ink plate behind it, tilted a little like the diary's art
  const P = L.poster
  x.save()
  x.translate(P.x + P.w / 2, P.y + P.h / 2)
  x.rotate((-2 * Math.PI) / 180)
  x.translate(-P.w / 2, -P.h / 2)
  x.fillStyle = p.ink
  x.beginPath()
  x.roundRect(14, 16, P.w, P.h, 30)
  x.fill()
  x.beginPath()
  x.roundRect(0, 0, P.w, P.h, 30)
  x.clip()
  if (img) cover(x, img, P.w, P.h)
  else {
    x.fillStyle = p.deep
    x.fillRect(0, 0, P.w, P.h)
    x.fillStyle = p.paper
    x.font = `560 ${Math.round(P.w * 0.6)}px ${SERIF}`
    x.textAlign = 'center'
    x.fillText([...titleText][0] ?? '·', P.w / 2, P.h / 2 + P.w * 0.2)
    x.textAlign = 'left'
  }
  x.restore()

  // the stamp: "logged." around a pop sticker, the accession in the middle
  const S = L.stamp
  x.save()
  x.translate(S.cx, S.cy)
  x.rotate((8 * Math.PI) / 180)
  x.fillStyle = p.pop
  x.beginPath()
  x.arc(0, 0, S.r, 0, Math.PI * 2)
  x.fill()
  x.strokeStyle = p.paper
  x.lineWidth = 6
  x.stroke()
  x.fillStyle = p.popOn
  x.font = `800 22px ${SANS}`
  x.letterSpacing = '1px'
  ringText(x, 'LOGGED ✶ LOGGED ✶ LOGGED ✶ ', 0, 0, S.r - 30)
  x.letterSpacing = '0px'
  x.textAlign = 'center'
  const [no, num] = stampText(e.accession).split(' ')
  x.font = `italic 440 40px ${SERIF}`
  x.fillText(no, 0, -14)
  x.font = `560 66px ${SERIF}`
  x.letterSpacing = '-2px'
  x.fillText(num, 0, 46)
  x.letterSpacing = '0px'
  x.textAlign = 'left'
  x.restore()

  // the heart, when it's loved: a sticker on the poster's corner (a paper edge, so it reads over any art)
  if (e.liked) {
    const Hh = L.heart
    const s = Hh.size / 24
    x.save()
    x.translate(Hh.cx, Hh.cy)
    x.rotate((-10 * Math.PI) / 180)
    x.scale(s, s)
    x.translate(-12, -12)
    const heart = new Path2D(HEART_PATH)
    x.lineJoin = 'round'
    x.strokeStyle = p.paper
    x.lineWidth = 2.6
    x.stroke(heart)
    x.fillStyle = p.pop
    x.fill(heart)
    x.strokeStyle = p.ink
    x.lineWidth = 0.9
    x.stroke(heart)
    x.restore()
  }

  // the title
  x.fillStyle = p.ink
  x.font = `560 ${title.size}px ${SERIF}`
  x.letterSpacing = `${titleTrack(title.size)}px`
  title.lines.forEach((ln, k) => x.fillText(ln, PAD - 4, L.titleY[k]))
  x.letterSpacing = '0px'

  // year · unit · rewatch
  if (meta) {
    x.globalAlpha = 0.85
    caps(x, meta, PAD, L.metaY, 28, 5)
    x.globalAlpha = 1
  }

  // the rating: earned stars only (like a ticket punch), or "8/10"
  if (hasStars) {
    const star = new Path2D(STAR_PATH)
    const s = L.starSize / 24
    starFills(e.rating).forEach((f, k) => {
      if (!f) return
      x.save()
      x.translate(PAD - 6 + k * (L.starSize + 8), L.starsY)
      x.scale(s, s)
      if (f < 1) {
        x.beginPath()
        x.rect(0, 0, 12, 24)
        x.clip()
      }
      x.fill(star)
      x.restore()
    })
  } else if (figure) {
    x.font = `560 96px ${SERIF}`
    x.letterSpacing = '-3px'
    x.fillText(figure, PAD - 4, L.starsY + L.starSize - 4)
    x.letterSpacing = '0px'
  }

  // a few lines of the review
  if (L.reviewY.length) {
    const lines = wrapLines(`“${excerpt}”`, W - PAD * 2, L.reviewY.length, L.reviewSize, measureReview)
    x.font = `italic 440 ${L.reviewSize}px ${SERIF}`
    lines.forEach((ln, k) => x.fillText(ln, PAD, L.reviewY[k]))
  }

  // the foot: when
  caps(x, dateLine(e.watchedOn, isDated(e as Entry)), PAD, L.footY, 24, 5)
  caps(x, stampText(e.accession), W - PAD, L.footY, 24, 5, 'right')

  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('the card would not print'))), 'image/png'))
}

let busy = false

/** Prints the entry's verdict and shares it (phones) or downloads it. Says what happened in a toast when it saved or failed. */
export async function shareVerdict(entryId: string): Promise<'shared' | 'saved' | 'cancelled' | 'failed'> {
  if (busy) return 'cancelled'
  busy = true
  // a slow poster: say something's happening
  let slow = false
  const slowT = setTimeout(() => {
    slow = true
    toast('printing your verdict…', { ms: 6000 })
  }, 700)
  try {
    const e = await db.entries.get(entryId)
    if (!e || e.deletedAt) {
      clearTimeout(slowT)
      toast("that entry isn't in the diary any more.")
      return 'failed'
    }
    let m: Media | undefined = await db.media.get(e.mediaKey)
    if (!m) m = await getMedia(e.mediaKey).catch(() => undefined)
    const season = e.season != null ? m?.seasons?.find((s) => s.number === e.season) : undefined
    const settings = getSettings()
    const title = m?.title ?? 'untitled'
    const blob = await renderVerdict({
      entry: e,
      title,
      year: m?.year,
      posterPath: season?.posterPath || m?.posterPath,
      palette: PALETTES[shownPalette()] ?? PALETTES[0],
      rating: settings.rating,
    })
    clearTimeout(slowT)
    const name = verdictFileName(title, e.accession)
    const file = new File([blob], name, { type: 'image/png' })
    const text = verdictShareText(title.toLowerCase(), m?.year, e.rating, settings.rating, e.liked, titleUrl(e.mediaKey))
    const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean }
    if (deviceWord() === 'phone' && typeof nav.share === 'function' && nav.canShare?.({ files: [file] })) {
      try {
        await nav.share({ files: [file], title, text })
        if (slow) hideToast()
        return 'shared'
      } catch (err) {
        if ((err as DOMException)?.name === 'AbortError') {
          if (slow) hideToast()
          return 'cancelled'
        }
        // no sheet after all (or the tap timed out while the poster loaded): save it instead
      }
    }
    downloadBlob(file, name)
    toast('verdict saved to your downloads.')
    return 'saved'
  } catch {
    clearTimeout(slowT)
    toast("the verdict wouldn't print. try again in a moment.")
    return 'failed'
  } finally {
    busy = false
  }
}
