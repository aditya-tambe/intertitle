/**
 * /settings → "make it yours." (port of mockups/e-app/js/settings.js, calm copy from f-calm): a duotone hero that
 * shows the reprint off, the five ink pairs (live squeegee reprint), feel (grain, motion, auto colour, haptics,
 * volume), reading (rating style, original titles, region, week start, text size), your history (import / export,
 * the full page is /settings/data) and links to account, data and about.
 */
import { useEffect, useId, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { useLiveQuery } from 'dexie-react-hooks'
import { Topbar } from '../../components/Topbar'
import { alive, db } from '../../db/db'
import { useEntryCount } from '../../db/entries'
import { deviceWord } from '../../lib/device'
import { paths } from '../../lib/routes'
import { posterUrl, useTrending } from '../../lib/tmdb'
import { Giant, HeroArt } from '../../look/type'
import { Icon } from '../../look/Icon'
import { animOK, announce, haptic } from '../../look/motion'
import { PALETTES, setPalette } from '../../look/palette'
import { toast } from '../../look/toastStore'
import { useSettings, type MotionPref, type Settings as Prefs, type Tone } from '../../settings/settings'
import { isSyncConfigured, useLocalAccount, useSyncRuntime, useSyncStatus } from '../sync'
import { downloadLetterboxdCsv } from '../data/exporter'
import { pickFiles, useImportState } from '../data/importState'
import { IMPORT_ACCEPT } from '../data/importUi'
import { ChoiceRow, LinkRow, Toggle, type Choice } from './parts'
import { count as fmt } from './format'
import { autoRegionCap, regionName, regionOptions } from './regions'
import { autoRegion } from '../../lib/region'
import { setMeta } from '../../db/meta'
import { HIDDEN_KEY } from '../today/forYou'
import { useHidden } from '../today/hidden'
import { plural } from '../../lib/text'

const rmq = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null

const MOTION: Choice<MotionPref>[] = [
  { value: 'system', label: 'follow phone' },
  { value: 'reduce', label: 'calm' },
  { value: 'full', label: 'full show' },
]
const motionCap = (m: MotionPref) =>
  m === 'reduce' ? 'no spinning, no swooping. just cuts.' : m === 'full' ? 'everything moves.' : `your ${deviceWord()} says ${rmq?.matches ? 'keep it still' : 'go for it'}.`

const TONE: Choice<Tone>[] = [
  { value: 'calm', label: 'calm' },
  { value: 'loud', label: 'loud' },
]
const RATING: Choice<Prefs['rating']>[] = [
  { value: 'stars', label: 'stars', aria: 'stars, with halves' },
  { value: 'ten', label: 'out of ten' },
  { value: 'like', label: 'like' },
]
const RATING_CAP: Record<Prefs['rating'], string> = {
  stars: 'half-stars, out of five.',
  ten: 'the same ratings, shown as a number out of ten.',
  like: 'no numbers: a heart, or nothing.',
}
const ORIGINALS: Choice<Prefs['originals']>[] = [
  { value: 'different', label: 'when different' },
  { value: 'show', label: 'always' },
  { value: 'hide', label: 'never' },
]
const WEEK: Choice<Prefs['weekStart']>[] = [
  { value: 'mon', label: 'monday' },
  { value: 'sun', label: 'sunday' },
]
const TEXT: Choice<Prefs['textScale']>[] = [
  { value: '100', label: '100%' },
  { value: '115', label: '115%' },
  { value: '130', label: '130%' },
]

/** The hero poster: your highest-rated entry (ties → most recent), else this week's first trending poster. */
function useHeroPoster(): string | null {
  const mine = useLiveQuery(async () => {
    const es = await db.entries.filter(alive).toArray()
    es.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || b.watchedOn.localeCompare(a.watchedOn))
    const keys = [...new Set(es.slice(0, 24).map((e) => e.mediaKey))]
    const media = await db.media.bulkGet(keys)
    return media.find((m) => m?.posterPath)?.posterPath ?? null
  }, [])
  const trending = useTrending('movie', 'week', mine === null)
  const path = mine ?? trending.data?.find((m) => m.posterPath)?.posterPath ?? null
  return posterUrl(path, 'w500')
}

function Hero() {
  const art = useHeroPoster()
  const head = useRef<HTMLElement>(null)
  // the hero stamps once when a reprint lands (settings.js onReprinted)
  useEffect(() => {
    const on = () => {
      const h = head.current?.querySelector<HTMLElement>('.hero-art')
      if (!h || !animOK()) return
      h.classList.remove('ha-stamp')
      void h.offsetWidth
      h.classList.add('ha-stamp')
      h.addEventListener('animationend', () => h.classList.remove('ha-stamp'), { once: true })
    }
    document.addEventListener('reprinted', on)
    return () => document.removeEventListener('reprinted', on)
  }, [])
  return (
    <section className="blk light set-head" ref={head}>
      <Topbar palette={false} />
      {art ? <HeroArt src={art} shape="rect" bleed="right" tilt={4} /> : null}
      <Giant text="make it|yours." fit={0.98} max={230} className={`over${art ? ' knock' : ''}`} />
      <p className="cap rise" style={{ ['--i' as string]: 1 }}>
        pick the two colours the app is printed in. change them any time.
      </p>
    </section>
  )
}

function Colours({ current }: { current: number }) {
  return (
    <section className="blk dark set-pals" aria-labelledby="pal-h">
      <h2 className="disp sec-t" id="pal-h">
        colours.
      </h2>
      <div className="pals" role="radiogroup" aria-label="Colour pairing">
        {PALETTES.map((p, k) => (
          <button
            type="button"
            className="pal"
            role="radio"
            aria-checked={k === current}
            tabIndex={k === current ? 0 : -1}
            key={p.name}
            data-pal-set={k}
            style={{ ['--sp' as string]: p.paper, ['--si' as string]: p.ink, ['--so' as string]: p.pop, ['--sd' as string]: p.deep, ['--k' as string]: k }}
            onKeyDown={(e) => {
              const d = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 0
              if (!d) return
              e.preventDefault()
              const next = (k + d + PALETTES.length) % PALETTES.length
              const btn = e.currentTarget.parentElement?.querySelector<HTMLButtonElement>(`[data-pal-set="${next}"]`)
              btn?.focus()
              btn?.click()
            }}
            onClick={(e) => {
              if (k === current) return
              const el = e.currentTarget
              const sw = el.querySelector('.pal-mini') ?? el
              const r = sw.getBoundingClientRect()
              setPalette(k, { origin: { x: r.left + r.width / 2, y: r.top + r.height / 2, dir: innerWidth >= 1000 ? 'ltr' : 'ttb' } })
              haptic(10)
              el.classList.remove('picked')
              void el.offsetWidth
              el.classList.add('picked')
              announce(`${p.name}: ${p.blurb}. everything's reprinted.`)
            }}
          >
            <span className="pal-mini" aria-hidden="true">
              <span className="pm-a">
                <i>aa.</i>
              </span>
              <span className="pm-b">
                <i>aa.</i>
              </span>
              <span className="pm-dot" />
            </span>
            <span className="pal-txt">
              <b className="disp">{p.name}</b>
              <span className="meta">{p.blurb}</span>
            </span>
            <span className="pal-ck" aria-hidden="true">
              <Icon name="check" />
            </span>
          </button>
        ))}
      </div>
    </section>
  )
}

function Feel({ s, set }: { s: Prefs; set: (p: Partial<Prefs>) => void }) {
  return (
    <section className="blk light set-tog" aria-labelledby="tg-h">
      <h2 className="disp sec-t" id="tg-h">
        feel.
      </h2>
      <div className="setrows">
        <ChoiceRow
          label="volume"
          value={s.tone}
          options={TONE}
          onChange={(v) => set({ tone: v })}
          cap={s.tone === 'loud' ? 'loud: rounder blocks, bigger type, bigger moves.' : 'calm: quieter blocks, smaller moves.'}
        />
        <Toggle on={s.grain} label="paper grain" sub="a little tooth on every card, like a real print" onChange={(v) => set({ grain: v })} />
        <ChoiceRow motion label="motion" value={s.motion} options={MOTION} onChange={(v) => set({ motion: v })} cap={motionCap(s.motion)} />
        <Toggle on={s.autoColour} label="film pages in their own colours" sub="off: every page wears the pair you picked. on: each film takes the one nearest its poster" onChange={(v) => set({ autoColour: v })} />
        <Toggle on={s.haptics} label="haptics" sub="buzzes on android. iphones keep it to themselves." onChange={(v) => set({ haptics: v })} />
      </div>
    </section>
  )
}

function Reading({ s, set }: { s: Prefs; set: (p: Partial<Prefs>) => void }) {
  const regionId = useId()
  const auto = autoRegion()
  const autoName = regionName(auto.country).toLowerCase()
  const options = regionOptions(s.region)
  return (
    <section className="blk dark set-reading" aria-labelledby="rd-h">
      <h2 className="disp sec-t" id="rd-h">
        reading.
      </h2>
      <div className="setrows">
        <ChoiceRow label="ratings" value={s.rating} options={RATING} onChange={(v) => set({ rating: v })} cap={RATING_CAP[s.rating]} />
        <ChoiceRow label="original titles" value={s.originals} options={ORIGINALS} onChange={(v) => set({ originals: v })} cap="the title in its own language, under the one you know." />
        <div className="setrow set-choice">
          <span className="sr-txt">
            <label className="disp h4" htmlFor={regionId}>
              region
            </label>
          </span>
          <span className="set-sel">
            <select id={regionId} value={s.region} onChange={(e) => set({ region: e.target.value })}>
              <option value="auto">automatic · {autoName}</option>
              {options.map((o) => (
                <option value={o.value} key={o.value}>
                  {o.label.toLowerCase()}
                </option>
              ))}
            </select>
          </span>
          <p className="cap mo-cap">{s.region === 'auto' ? `where to watch lists the services in ${autoName}. ${autoRegionCap(auto.from)}` : 'where to watch lists the services in this country.'}</p>
        </div>
        <ChoiceRow label="week starts" value={s.weekStart} options={WEEK} onChange={(v) => set({ weekStart: v })} cap="for the diary's weeks and this week on today." />
        <ChoiceRow label="text size" value={s.textScale} options={TEXT} onChange={(v) => set({ textScale: v })} />
      </div>
    </section>
  )
}

/** The mockup's set-data block: import (picks here, carries on on /settings/data), a quick export, the count. */
function History() {
  const navigate = useNavigate()
  const st = useImportState()
  const count = useEntryCount()
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const running = st.s === 'running'
  const pct = running && st.progress.total ? st.progress.done / st.progress.total : 0
  const onExport = async () => {
    setBusy(true)
    try {
      const res = await downloadLetterboxdCsv({ scope: 'new', skipImported: true })
      if (!res) return
      if (res.count) toast(`${fmt(res.count, 'film')} exported. letterboxd-shaped, too.`, { action: { label: 'more options', href: `${paths.data}#export` } })
      else toast('nothing new to export since last time.', { action: { label: 'more options', href: `${paths.data}#export` } })
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="blk dark set-data" aria-labelledby="dt-h">
      <h2 className="disp sec-t" id="dt-h">
        your history.
      </h2>
      <p className="cap">bring your letterboxd export: ratings, rewatches, reviews and the watchlist come across.</p>
      <div className="imp" id="imp">
        {running || st.s === 'reading' ? (
          <div className="imp-prog">
            <div className="imp-bar" role="progressbar" aria-label="Import progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct * 100)}>
              <i style={{ transform: `scaleX(${pct})` }} />
            </div>
            <p className="meta imp-l">{running ? `${st.progress.phase === 'matching' ? 'matching' : 'saving'} · ${st.progress.done} of ${st.progress.total}` : 'reading your files…'}</p>
          </div>
        ) : st.s === 'ready' || st.s === 'done' || st.s === 'error' ? (
          <button className="btn popb wide" type="button" onClick={() => navigate(`${paths.data}#import`)}>
            {st.s === 'ready' ? 'review the import →' : st.s === 'done' ? 'see what came across →' : 'the import needs a look →'}
          </button>
        ) : (
          <>
            <button className="btn popb wide" type="button" onClick={() => input.current?.click()}>
              import from letterboxd ↑
            </button>
            <input
              ref={input}
              type="file"
              multiple
              hidden
              accept={IMPORT_ACCEPT}
              onChange={(e) => {
                const files = [...(e.target.files ?? [])]
                e.target.value = ''
                if (!files.length) return
                void pickFiles(files)
                navigate(`${paths.data}#import`)
              }}
            />
          </>
        )}
      </div>
      <div className="set-btns">
        <button className="btn ghost" type="button" onClick={() => void onExport()} disabled={busy}>
          export csv ↓
        </button>
        <button className="btn ghost" type="button" onClick={() => navigate(paths.data)}>
          backup &amp; more
        </button>
      </div>
      <p className="cap set-foot">
        love, cinema {__APP_VERSION__} · {count == null ? '…' : fmt(count, 'entry', 'entries')} in this browser. film data from tmdb, not endorsed by tmdb.
      </p>
    </section>
  )
}

function More() {
  const rt = useSyncRuntime()
  const status = useSyncStatus()
  const configured = isSyncConfigured()
  const local = useLocalAccount()
  const acct = !configured
    ? "sync isn't set up on this copy."
    : rt.user
      ? `signed in as ${rt.user.username ?? rt.user.email ?? 'you'}${status.pending ? ` · ${status.pending} waiting` : ''}.`
      : local
        ? `${local.name}'s diary is only on this device. back it up.`
        : 'sign in to keep two copies in step.'
  return (
    <section className="blk light set-more" aria-labelledby="mr-h">
      <h2 className="disp sec-t" id="mr-h">
        the rest.
      </h2>
      <div className="setrows">
        <LinkRow to={paths.account} label="account & sync" sub={acct} />
        <LinkRow to={paths.data} label="your data" sub="import, export, backup, erase." />
        <LinkRow to={paths.about} label="about" sub="version, credits, the small print." />
      </div>
      <TurnedDown />
    </section>
  )
}

/** Suggestions turned down on Today's deck ('not for me') stay away for good; this is the only way back once the toast has gone. */
function TurnedDown() {
  const hidden = useHidden()
  if (!hidden?.length) return null
  const bring = () => {
    const before = hidden
    void setMeta(HIDDEN_KEY, [])
    toast(`${plural(before.length, 'suggestion')} back in the deck.`, { undo: () => void setMeta(HIDDEN_KEY, before) })
  }
  return (
    <div className="set-btns">
      <button className="btn ghost" type="button" onClick={bring}>
        bring back {plural(hidden.length, 'turned-down suggestion')}
      </button>
    </div>
  )
}

export function MakeItYours() {
  const [s, set] = useSettings()
  return (
    <>
      <Hero />
      <Colours current={s.palette} />
      <Feel s={s} set={set} />
      <Reading s={s} set={set} />
      <History />
      <More />
    </>
  )
}
