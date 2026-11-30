# Intertitle — Foundation contracts (F0)

Written by F0 after building PLAN.md §3.1, §3.2, §4 and §5 F0. Everything below **exists, compiles and is tested** (`npx tsc -b`, `npx vitest run`, `npx vite build` all pass). Feature agents build on these exports and edit **only their own files** (ownership map at the end).

Paths are relative to `app/src/`. "Live" hooks use Dexie `useLiveQuery` and return `undefined` while loading.

---

## 0. How to work here

- **Import paths:** relative (`../../db/entries`). The kit has a barrel: `../../ui` (or import the file directly).
- **Never** write to `db.entries` / `db.watchlist` / `db.outbox` directly. Use the repos below; they queue the outbox in the same transaction. Reading `db.*` in a `useLiveQuery` is fine.
- **Styling:** Tailwind token classes only (`bg-bg text-ink-2 border-rule rounded-card type-label …`) or `var(--token)`. Component CSS lives in `index.css` (`@layer components`, F0-owned). If your feature needs its own CSS, create `features/<yours>/<yours>.css` with plain CSS that only uses `var(--…)` tokens, and import it from your component. Never edit `index.css`.
- **Type roles (utilities):** `type-label type-wordmark type-caption type-body type-body-serif type-title type-title-sm type-quote type-sheet-head type-headline type-display type-numeral type-numeral-xl type-day type-original type-unit`.
- **Extra token utilities:** spacing `h-hit min-h-header h-tabbar px-gutter min-h-row h-ctl-sm|md|lg`; radius `rounded-control|card|sheet|dialog|cover|press|tag|pill`; shadow `shadow-lift-1|lift-sheet|lift-cover`; colours `bg-/text-/border-` + `bg canvas surface sunken ink ink-2 muted rule rule-strong star-empty accent on-accent accent-text marker on-marker engraving focus danger success label-band on-band seal cloth-1…6 foil foil-1…6`; fonts `font-display font-text font-ui font-script font-script-sans font-names`.
- **Component classes in index.css you may use in markup:** `vh hit tnum clamp-2 clamp-3 no-scrollbar screen-in marker chapter-mark arch arch-wrap arch-clip atmos-beam atmos-shadow sprocket perforation sheet-divider cta btn btn-primary btn-secondary btn-danger btn-quiet btn-block icon-btn tag seg switch field field-label field-error field-hint search-field ruled btoggle dateline datestrip writerow stamp seal-mark mono leader-ring hatch skeleton-cover skeleton-row skeleton-text stars star ten-box rating-num heart rater rater-cells rater-readout ten heart-toggle cover spine shelf-row shelf-frame lrow ccard cgrid hscroll drow now-dot pend ledger ledger-row sync-dot scrim sheet dialog notched toast empty plate-svg plate-cap log-cell tab`.
- **Reduced motion:** write every transform against `--motion-scale` (see `tokens.css` §10); infinite loops get `animation: none` under `prefers-reduced-motion`.
- **Tests:** Vitest in Node with `fake-indexeddb` preloaded (`src/test/setup.ts`). Call `resetDb()` from `src/test/db.ts` in `beforeEach`. No DOM / jsdom: test pure logic and repos. Name files `*.test.ts`.
- **Desktop decisions:** at ≥1120 the left rail (224px) is always shown, also on pushed screens (the phone tab bar hides on pushed screens). The Log sheet / any `Sheet` becomes a centred dialog at ≥1120 automatically.

---

## 1. Data — `db/`

### `db/db.ts` — schema v2 + types
```ts
type MediaType = 'movie' | 'tv'
mediaKey(type: MediaType, tmdbId: number): string            // "movie:603"
parseMediaKey(key: string): { type: MediaType; tmdbId: number } | null
interface CastMember { name: string; character: string }
interface Episode { number: number; name: string; airDate: string | null; runtime: number | null }
interface Season { number; name; episodeCount; airDate?; posterPath?; episodes?: Episode[] }
interface Media { key; type; tmdbId; title; originalTitle?; originalLanguage?; year?; releaseDate?;
  posterPath?; backdropPath?; runtime?  /* film minutes; show: episode minutes */; directors? /* show: creators */;
  genres?; overview?; tagline?; cast?: CastMember[] /* top 8 */; countries?; languages?; voteAverage?; status?;
  numberOfSeasons?; numberOfEpisodes?; seasons?: Season[] /* no season 0 */; shortTitle?; detailed?: boolean; fetchedAt: number }
interface Synced { updatedAt: number; deletedAt: number | null }
interface Entry extends Synced { id; mediaKey; season?: number|null; episode?: number|null; watchedOn: 'YYYY-MM-DD';
  rating: number|null /* 1–10 half stars */; liked; rewatch; review; spoilers; tags: string[]; accession; createdAt }
interface WatchlistItem extends Synced { mediaKey; addedAt; note?: string }
type SyncedTable = 'entries' | 'watchlist'
interface OutboxOp { id?: number; table: SyncedTable; rowKey: string; at: number }
interface Meta { key: string; value: unknown }
class IntertitleDB extends Dexie      // tables: media, entries, watchlist, outbox, meta
const db: IntertitleDB
alive(row): boolean                   // !row.deletedAt
```
TV entry semantics: `season=null, episode=null` = whole show; `season` only = a season; both = one episode.

### `db/entries.ts`
```ts
type NewEntry = { mediaKey } & Partial<Omit<Entry, 'id'|'mediaKey'|'accession'|'createdAt'|'updatedAt'|'deletedAt'>>
type EntryChanges = Partial<Omit<Entry, 'id'|'createdAt'|'accession'>>
logEntry(input: NewEntry): Promise<Entry>           // next accession; rewatch auto if same media(+same season/episode) logged before; emits "logged"
logEntries(inputs: NewEntry[], opts?: { skipExisting?: boolean }): Promise<Entry[]>  // bulk import; skipExisting dedupes by mediaKey+watchedOn(+season/episode); no event
updateEntry(id, changes: EntryChanges): Promise<void>
deleteEntry(id): Promise<void>                       // soft
restoreEntry(id): Promise<void>                      // clears deletedAt (Undo)
getEntry(id): Promise<Entry | undefined>
subscribeEntryLogged(cb: (e: Entry) => void): () => void
byNewest(a, b): number                               // watchedOn desc, then accession desc
useEntry(id?): Entry | null | undefined              // null = missing or deleted
useEntries(): Entry[] | undefined                    // live, newest first
useEntriesFor(mediaKey?): Entry[] | undefined
useEntryCount(): number | undefined
allTags(): Promise<string[]>;  useAllTags(): string[]   // most used first
today(), alive                                        // re-exports
```

### `db/watchlist.ts`
```ts
addToWatchlist(mediaKey, opts?: { note?: string; addedAt?: number }): Promise<void>
removeFromWatchlist(mediaKey): Promise<void>         // soft
restoreWatchlistItem(mediaKey): Promise<void>        // Undo: keeps addedAt + note
toggleWatchlist(mediaKey): Promise<boolean>          // returns the NEW state
setWatchlistNote(mediaKey, note: string): Promise<void>
bulkAddWatchlist(items: { mediaKey; addedAt?; note? }[]): Promise<number>   // skips live rows; returns added count
isOnWatchlist(mediaKey): Promise<boolean>
useOnWatchlist(key?): boolean
useWatchlist(): WatchlistItem[] | undefined          // live, newest added first
```

### `db/media.ts` (cache, not synced)
```ts
MEDIA_TTL = 14 days
getMedia(key): Promise<Media>                // Dexie first; fetches details when missing / stub / stale; stale is returned offline; throws only if nothing cached and fetch fails
useMedia(key?): Media | undefined            // live + background fetch when missing/stale
useMediaMap(keys: string[], opts?: { fetchMissing?: boolean }): Map<string, Media> | undefined
useAllMedia(): Map<string, Media> | undefined
cacheSummary(s: MediaSummary): Promise<void> // stub from search/trending (never overwrites)
putMedia(m: Media): Promise<void>            // merge, keeps lazily loaded episodes
patchMedia(key, changes): Promise<void>
getSeasonEpisodes(key, season: number): Promise<Episode[]>   // TV, cached into media.seasons[n].episodes
ensureMedia(keys: string[]): Promise<void>   // 4 at a time, failures skipped
```
**Rule:** before `logEntry` for a TMDB result, call `cacheSummary(result)` (or `getMedia`) so lists render offline.

### `db/meta.ts`
```ts
MetaKeys = { syncLastPulledAt: 'sync.lastPulledAt', syncLastSyncedAt: 'sync.lastSyncedAt', onboardingDone: 'onboarding.done',
             importLastRun: 'import.lastRun', exportLastAt: 'export.lastAt', searchRecent: 'search.recent' }
getMeta<T>(key): Promise<T | undefined>;  setMeta(key, value): Promise<void>;  deleteMeta(key): Promise<void>
useMeta<T>(key, fallback?): T | undefined   // undefined while loading, then value ?? fallback
```
Feature-private keys: prefix with your feature (`import.match.<lbUri>`, `stats.goal`, …).

### `db/outbox.ts` (F7 uses these)
```ts
queue(table, rowKey, at?)                 // ONLY inside a repo transaction
readOutbox(): Promise<OutboxOp[]>         // oldest first
dedupeOutbox(ops): { table; rowKey; at; ids: number[] }[]
ackOutbox(ids: number[]): Promise<void>
pendingCount(): Promise<number>;  usePendingCount(): number
seedOutboxFromAll(): Promise<void>        // first sign-in with local data
subscribeOutbox(cb): () => void           // fires after a transaction that added outbox rows commits
```

### `db/backup.ts`
```ts
interface Backup { app: 'intertitle'; version: 1; exportedAt; entries; watchlist; media; meta }
exportBackup(): Promise<Backup>;  isBackup(x): x is Backup
restoreBackup(b, opts?: { mode?: 'merge' | 'replace' }): Promise<{ entries: number; watchlist: number }>  // queues outbox
getLocalRows('entries'|'watchlist', keys): Promise<(row | undefined)[]>    // sync engine
applyRemote('entries', Entry[]) / applyRemote('watchlist', WatchlistItem[]): Promise<void>   // server rows, NO outbox
eraseLocalData(opts?: { keepMeta?: boolean }): Promise<void>               // local wipe (danger zone, sign-out "erase")
```

---

## 2. Library — `lib/`

### `lib/tmdb.ts` (normalised types only; calls `${VITE_API_URL ?? '/api'}/tmdb/...`)
```ts
class TmdbError { status: number }            // status 0 = network
tmdb<T>(path, params?): Promise<T>
imageUrl(path, size); posterUrl(path, PosterSize = 'w342'); backdropUrl(path, 'w780'); logoUrl(path, 'w92'); posterSizeFor(cssWidth): PosterSize
interface MediaSummary { key; type; tmdbId; title; originalTitle; originalLanguage?; year?; releaseDate?; posterPath; backdropPath?; overview?; voteAverage?; genreIds? }
type SearchResult = MediaSummary
interface SeasonDetails { showId; number; name; overview; airDate; posterPath; episodes: Episode[] }
interface WatchProvider { id; name; logoPath; priority }
interface WatchProviders { region; link /* JustWatch page */; flatrate; rent; buy; free; ads: WatchProvider[] }
interface Page<T> { results: T[]; page; totalPages; totalResults }
getMovie(id): Promise<Media>;  getShow(id): Promise<Media>;  getDetails(type, id): Promise<Media>
getSeason(showId, n): Promise<SeasonDetails>
getTrending('movie'|'tv'|'all' = 'all', 'day'|'week' = 'week'): Promise<MediaSummary[]>
getRecommendations(type, id): Promise<MediaSummary[]>
discover(type, params): Promise<Page<MediaSummary>>
getWatchProviders(type, id, region): Promise<WatchProviders>
searchMedia(q): Promise<MediaSummary[]>        // films + shows
searchMovies(q, year?): Promise<MediaSummary[]>;  searchShows(q, year?)
normaliseMovie(raw); normaliseShow(raw); summaryToMedia(s): Media
// TanStack hooks:
useSearch(q) (enabled ≥ 2 chars, keeps previous data); useSeason(showId?, n?); useTrending(type, window, enabled?)
useRecommendations(type?, id?); useWatchProviders(type?, id?, region); useDiscover(type, params, enabled?)
```

### `lib/color.ts`
```ts
contrast(fg, bg): number                       // WCAG; alpha fg blended
fitAccent(hex, theme: Theme, mode: Mode): FittedAccent   // { fill, text, on, note, ratio, adjusted, snappedTo? }
customAccentVars(hex, theme): { '--ua-light'; '--ua-light-on'; '--ua-dark'; '--ua-dark-on' }
parseColor, isHex, toHex, hexToOklab, hexToOklch, oklchToHex, gamutMap(L, C, H), oklabDistance(a, b), hueDist
```
### `lib/editions.ts`
```ts
type Theme = 'cyanotype'|'matinee'|'magichour'|'screening'; type Mode = 'light'|'dark'
type TypePairing, Corners, Display ('grid'|'shelf'|'list'), RatingMode ('stars'|'ten'|'like'), StampStyle ('hairline'|'seal')
THEMES; EDITIONS: Record<Theme, Edition>   // name, lightName, darkName, mood, defaults, stamp, plate, accents[4] {name, light, dark}, pal{light,dark}{bg,surface,ink,ink2,muted,marker,textCheckBg,rule,engraving}, covers
TYPE_NAMES; paperName(theme, mode)
```
### `lib/covers.ts`
```ts
interface CoverMedia { key?; tmdbId?; type?; title; originalTitle?; year?; posterPath?; directors?; runtime?; shortTitle? }   // Media & MediaSummary satisfy it
coverSpec(media, theme, salt = 0): CoverSpec;  rowSpecs(list, theme): CoverSpec[]   // neighbour rule
layoutShelf(list, { theme, coverHeight, maxWidth, single?, gap? }): ShelfItem[][]  // every media once, as cover or spine
type ShelfItem = {kind:'cover', media, spec, lean, width} | {kind:'spine', media, spec, titled, width} | {kind:'sliver', spec, width} | {kind:'gap', width}
fitSpineTitle(title, { height, width, tape?, shortTitle? }): { lines, size, tracking } | null
hash, rng, coverSeed, SPINE_WIDTH, spineWidth(spec, titled), coverInitial, nbHyphen, ORNAMENTS, SILHOUETTES
```
### `lib/rating.ts`
```ts
ratingText(9) → "4½"; toStars(9) → 4.5; fromStars(4.5) → 9; fromFiveScale('4.5') → 9 (Letterboxd ×2); toFiveScale(9) → 4.5
clampRating; starStates(r) → ('f'|'h'|'e')[5]; formatRating(r, mode, liked?) → "4½" | "9" | "Liked" | ""
ratingLabel(r, mode, liked?) → "4½ out of 5"; averageRating(values); ratingAtFraction(x); tenAtFraction(x)
```
### `lib/dates.ts`
```ts
type LocalDate = string; type WeekStart = 'mon'|'sun'; MONTHS; WEEKDAYS
today(); toLocalDate(d); parseLocalDate(s); isValidLocalDate(s); addDays(s, n); daysBetween(a, b); isFuture(s, now?)
yearOf, monthOf (0-based), dayOf, monthKey ("YYYY-MM"); groupByMonth(items, getDate) → [{key, year, month, items}] newest first
weekStartOf(s, start); weekdayShort ("SUN"); weekdayTitle ("Sun"); formatStampDate ("29 NOV"); formatShortDate ("Sun 29 Nov")
formatLongDate ("Sunday · 29 November"); formatFullDate ("29 Nov 2026"); watchedPhrase(s, now?) ("Watched today"); formatClock(ms) ("14:02")
```
### Others
```ts
// lib/text.ts
fold(s); normTitle(s); matchesQuery(haystack, q); editDistance(a, b); titleSimilarity(a, b) 0–1; hasNonLatin(s); surname(name); plural(n, one, many?); pad4(n); unitLabel({season, episode}) → "S1·E3" | "Season 1" | ""
// lib/region.ts
region(): string   // settings.region (unless 'auto') ?? navigator.language country ?? 'IN';  countryFromLocale(tag)
// lib/routes.ts
paths = { today, shelf, diary, stats, search, watchlist, film(id), show(id), entry(id), year(y), settings, appearance, account, data, about, welcome }
detailPath(type, tmdbId); detailPathForKey(key); interface RouteHandle { pushed?; bare? }
// lib/files.ts
downloadBlob(blob, name); downloadText(text, name, type?); shareOrDownload(file, {title?, text?}): 'shared'|'downloaded'|'cancelled'; readFileText(file); readFileBytes(file): Uint8Array; fileStamp(d?)
// lib/useLongPress.ts
useLongPress(onLongPress?, ms = 450): handlers   // spread on the target; right-click too; swallows the trailing click
// lib/useOnline.ts
useOnline(): boolean
// lib/syncStatus.ts (re-export of features/sync/status.ts)
useSyncStatus(): SyncStatus { state: 'off'|'idle'|'pending'|'syncing'|'offline'|'error'; pending; lastSyncedAt }
syncLine(status): string   // "On this phone · Synced 14:02" etc.
```

---

## 3. Settings — `settings/settings.ts`
```ts
interface Settings { theme; mode: 'light'|'dark'|'system'; accent: '1'|'2'|'3'|'4'|'custom'; type; corners; density: 'comfortable'|'compact';
  texture: 'on'|'off'; rating; originals: 'show'|'hide'|'different'; display: Display; region: string /* 'auto' | ISO-2 */;
  customAccent?: string; textScale: '100'|'115'|'130'; weekStart: 'mon'|'sun'; posters: 'show'|'hide' }
DEFAULTS; ALLOWED; STORAGE_KEY = 'intertitle-settings' (stored { v: 1, ...settings }); UA_STORAGE_KEY = 'intertitle-ua'
useSettings(): [Settings, setSettings];  setSettings(patch);  getSettings();  validateSettings(raw)
applySettings(s)      // data-theme/mode/accent/type/corners/density/texture/rating/originals/display/text-scale/posters on <html>; custom accent → --ua-* vars
resolvedMode(s?); useResolvedMode(); stampStyle(s?) → 'hairline'|'seal'
editionDefaults(theme); chooseEdition(theme) /* onboarding + Settings edition cards */; resetToEdition() /* keeps textScale, region, weekStart, posters */
loadPairingFonts(type)
```
Decision: `posters: 'hide'` is the "originals: hide posters" option from PLAN F0.5 (placeholders everywhere). F8 should expose it in Appearance. `index.html`'s pre-paint script mirrors all of this.

---

## 4. UI kit — `ui/` (barrel `ui/index.ts`)

| Export | Props / signature |
|---|---|
| `Icon` | `{ name: IconName; size?: 16\|20\|24\|28\|40; label?: string }` — custom set (log, plus, search, shelf, diary, stats, today, watchlist, list, grid, like, rewatch, review, settings, filter, sort, calendar, share, close, back, forward, chevron, chevleft, chevdown, chevup, more, offline, synced, pending, error, sun, moon, grain, density, original, star, check, trash, edit, external, upload, download, shuffle, eye, user, info, warning, tv, film, minus) |
| `LineArrow` | `{ length?: 28\|40\|56\|96; back?: boolean }` |
| `Button` | `{ variant?: 'primary'\|'secondary'\|'quiet'\|'cta'\|'danger'; block?; selected?; arrow?; small?; icon? } & button props` (`cta` = "Log it ———›") |
| `LinkButton` | same + `{ to; replace?; state? }` |
| `buttonClass(opts, extra?)` | class string |
| `IconButton` | `{ label (required); icon: IconName \| ReactNode; size?: 16\|20\|24; to? }` |
| `Sheet` | `{ open; onClose; title?; labelledBy?; ariaLabel?; children; footer?; tall?; dismissible?; returnFocusTo?; onExited?; bodyRef? }` — portal, focus trap, Esc, scrim, swipe-down, desktop dialog |
| `Dialog` | `{ open; onClose; title; children?; actions?; role?: 'dialog'\|'alertdialog' }` |
| `ConfirmDialog` | `{ open; title; body?; confirmLabel?; cancelLabel?; destructive?; onConfirm; onCancel }` |
| `useConfirm()` | `(o: ConfirmOptions) => Promise<boolean>` (`ConfirmProvider` mounted in main.tsx) |
| `useToast()` | `{ show({ text, action?: { label, onClick }, duration? = 5000, queue? }): number; dismiss(id?) }` (`ToastProvider` mounted in main.tsx). One toast at a time: a new one replaces it, except `queue: true` follow-ups, which wait their turn |
| `Stars` | `{ value: number\|null; size?: 14\|20\|28; onChange?(v); onPreview?(v\|null); readOnly?; label? }` — display, or half-star slider input (tap halves, drag, arrows preview, Enter commits) |
| `Star` | `{ state: 'f'\|'h'\|'e'; size?; active? }` |
| `TenScale` | `{ value; onChange(v); onPreview?; label? }` |
| `RatingInput` | `{ value; liked; onRate(v); onLike(b); mode?; noReadout? }` — the sheet/editor strip for all 3 rating styles + readout |
| `Rating` | `{ entry: {rating, liked} \| null; size? = 14 (<14 → "4½/5"); mode? }` — list display per rating style |
| `Heart` | `{ filled? = true; size? = 14 }` |
| `Cover` | `{ media: CoverMedia; width?; sizeHint?; spec?; accession?; watched? (punch); punchAnim?; poster?; label?: string \| false }` |
| `Spine` | `{ media; spec?; titled? = true; height? = 132; label? }` |
| `ShelfRow` | `{ items: ShelfItem[]; height; single?; accessions?: Map<key, number> }` — links to detail, long-press → Log sheet |
| `Monogram` | `{ size? = 14 }` |
| `Stamp` | `{ accession; date?; onUndo?; onDone?; variant?: 'hairline'\|'seal'; animate? = true; withYear? }` — role=status |
| `Tag` | `{ children; onClick?; selected?; onRemove?; removeLabel? }` |
| `TagInput` | `{ value: string[]; onChange; suggestions?; label?; placeholder? }`; `normaliseTag(t)` |
| `Segmented<T>` | `{ value: T; options: { value: T; label; ariaLabel? }[]; onChange; label }` (radiogroup) |
| `Toggle` | `{ checked; onChange; label }` (ON \| OFF switch) |
| `BoxedToggle` | `{ pressed; onChange; icon?; label; pressedLabel? }` |
| `TextField` | `{ label; value; onChange(v); error?; hint?; hideLabel? } & input props` |
| `SearchField` | `{ value; onChange(v); label?; onClear? } & input props` |
| `ReviewField` | `{ value; onChange(v); label?; hideLabel? = true } & textarea props` (ruled) |
| `DateStrip` | `{ value: LocalDate; onChange; max?; label? }` — 7 days + "Earlier…" native picker, no future dates |
| `DateLine` | `{ value; onChange }` — "Watched today · Sun 29 Nov ⌄" expanding the strip |
| `EmptyState` | `{ title; marker? (one word in title); body?; action?: { label; onClick? \| to? }; secondary?; plate?: PlateIndex }` — drops the tab marker to ink while mounted |
| `OriginalTitle` | `{ media: { title; originalTitle?; originalLanguage? }; accent? }`; `shouldShowOriginal(m, setting)` |
| `Plate` | `{ index: 0–7; width? = 160; caption? = true; label? }`; `PLATES`; `plateSVGString(i, color, paper)` (canvas export) |
| `RollingNumeral` | `{ value: number; id: string }` — rolls on first view per session |
| `HScroller` | `{ label; children }` — accessible sideways scroller with edge fade |
| `FilmCard` | `{ media; entry?; watched?; onWatchlist?; accession?; spec?; to?; onLongPress?; width? }` (grid card §12.4) |
| `MediaRow` | `{ media; caption?; aside?; to?; onClick?; size?: 'sm'\|'md'; watched?; onLongPress?: fn \| null; titleSuffix? }` |
| `DiaryRow` | `{ entry; media?; repeatDay?; pending?; to? (default /entry/:id); onLongPress? }` (ledger line §12.6, whole row = one link) |
| `Marker`, `ChapterMark {centered?}`, `VisuallyHidden`, `Arch {atmosphere?, as?}`, `SectionHeader {label, aside?, id?, as?}`, `LeaderRing {size?: 24\|48, digit?, label?}`, `Skeleton {shape?: 'cover'\|'row'\|'text', count?}`, `Ledger {label?}`, `LedgerRow {label, stack?}`, `SyncDot {status}` | from `ui/bits.tsx` (`Skeleton` is also re-exported by `ui/Skeleton.tsx`) |
| `useFocusTrap(ref, active, onEscape?, returnTo?)`, `useBodyScrollLock(active)`, `focusables(root)` | `ui/focus.ts` |

---

## 5. Chrome — `components/`
```ts
<Header label back?: boolean | string actions? wordmark? asHeading? = true />   // back → reversed line-arrow; tab screens get search, settings, sync dot
<TabBar hiddenOnPhone? />      // phone bar TODAY·SHELF·LOG·DIARY·STATS; lg rail with wordmark, Log, nav, Watchlist/Search/Settings, sync line. data-tabbar="on|off"
<Layout />                     // reads route handle { pushed }; onboarding gate (meta onboarding.done unset AND no entries → /welcome); ?log=1 opens the sheet; ScrollRestoration; mounts <WatchlistLogPrompt/>
<SyncStatusLine className? />  // role=status line for Today / Settings
<LogSheetHost>                 // provides the context, renders <Sheet> with features/log/LogSheetContent (remounted per open)
// components/logSheet.ts (also re-exported from LogSheetHost.tsx)
useLogSheet(): { open(opts?: LogSheetOpts): void; close(): void; isOpen: boolean }
interface LogSheetOpts { mediaKey?: string; season?: number; episode?: number; entryId?: string }
interface LogSheetContentProps { opts: LogSheetOpts; onClose(): void; titleId: string; setTall(tall: boolean): void }
```
Sheet sizing: the host starts `tall` (max height) when opened without `mediaKey`; content calls `setTall(false)` when it moves to the rating state.

## 6. Routes — `main.tsx` (data router, `createBrowserRouter`; every screen except Today and NotFound is a `lazy` route chunk)
| Path | Component (file) | handle |
|---|---|---|
| `/welcome` | `Welcome` (`screens/Welcome.tsx`) — outside Layout | bare |
| `/` | `Today` (`screens/Today.tsx`) | |
| `/shelf` | `Shelf` (`screens/Shelf.tsx`) | |
| `/diary` | `Diary` (`screens/Diary.tsx`) | |
| `/stats` | `Stats` (`screens/Stats.tsx`) | |
| `/search` | `Search` (`screens/Search.tsx`) | |
| `/watchlist` | `Watchlist` (`screens/Watchlist.tsx`) | |
| `/film/:tmdbId` | `FilmDetail` (`screens/FilmDetail.tsx`) | pushed |
| `/show/:tmdbId` | `ShowDetail` (`screens/ShowDetail.tsx`) | pushed |
| `/entry/:id` | `EntryEditor` (`screens/EntryEditor.tsx`) | pushed |
| `/year/:year` | `YearCard` (`screens/YearCard.tsx`) | pushed |
| `/settings` | `SettingsIndex` (`screens/settings/Index.tsx`) | |
| `/settings/appearance` | `Appearance` (`screens/settings/Appearance.tsx`) | |
| `/settings/account` | `Account` (`screens/settings/Account.tsx`) | |
| `/settings/data` | `DataSettings` (`screens/settings/Data.tsx`) | |
| `/settings/about` | `About` (`screens/settings/About.tsx`) | |
| `*` | `NotFound` (`screens/NotFound.tsx`); errors → `RouteError` | pushed |

Read params with `useParams()` from `'react-router'`. Pushed screens render `<Header label=… back />`.

## 7. Stub files (compile now; owners replace the bodies, keep the export)
| File | Export(s) | Owner |
|---|---|---|
| `features/log/LogSheetContent.tsx` | `LogSheetContent(props: LogSheetContentProps)` — render a heading with `id={titleId}` | F1 |
| `screens/Search.tsx` | `Search` | F1 |
| `screens/Shelf.tsx` | `Shelf` | F2 |
| `screens/FilmDetail.tsx`, `ShowDetail.tsx`, `EntryEditor.tsx` | `FilmDetail`, `ShowDetail`, `EntryEditor` | F3 |
| `screens/Diary.tsx` | `Diary` | F4 |
| `screens/Stats.tsx`, `screens/YearCard.tsx` | `Stats`, `YearCard` | F5 |
| `features/stats/compute.ts` | `type StatsYear` (add pure functions + tests) | F5 |
| `screens/Today.tsx` (pre-existing, works), `screens/Watchlist.tsx` | `Today`, `Watchlist` | F6 |
| `features/discover/WatchlistLogPrompt.tsx` | `WatchlistLogPrompt()` (mounted by Layout; use `subscribeEntryLogged` + `useToast`) | F6 |
| `features/sync/status.ts` | `useSyncStatus(): SyncStatus`, `syncLine(s)`, types — keep signatures | F7 |
| `features/sync/engine.ts` | `syncNow(): Promise<void>`, `startSync(): () => void` (called once by main.tsx) | F7 |
| `features/sync/merge.ts` | `mergeRow(local?, remote)` (LWW, local wins ties) | F7 |
| `features/sync/auth.ts` | `isSyncConfigured()`, `isAppleEnabled()` (add the auth API) | F7 |
| `features/sync/index.ts` | re-exports | F7 |
| `screens/settings/Account.tsx` | `Account` | F7 |
| `screens/settings/Index.tsx`, `Appearance.tsx`, `Data.tsx`, `About.tsx` | `SettingsIndex`, `Appearance`, `DataSettings`, `About` | F8 |
| `screens/Welcome.tsx` | `Welcome` (working Skip/Begin that sets `onboarding.done`) | F9 |
| `features/onboarding/UpdatePrompt.tsx` | `UpdatePrompt()` (mounted in Root inside providers) | F9 |

Legacy files `screens/Placeholder.tsx` and `screens/SettingsScreen.tsx` have been removed.

Env typings (`src/vite-env.d.ts`): `VITE_API_URL`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_AUTH_APPLE`; global `__APP_VERSION__` (package version, defined in `vite.config.ts` and `vitest.config.ts`); `virtual:pwa-register/react` types referenced.

---

## 8. File-ownership map

| Owner | Files |
|---|---|
| **F0 Foundation / Integration** | `package.json`, `package-lock.json`, `index.html`, `vitest.config.ts`, `tsconfig*.json`, `vite.config.ts` (except PWA parts), `src/main.tsx`, `src/index.css`, `src/vite-env.d.ts`, `src/db/*`, `src/lib/*` (except `lib/syncStatus.ts` body is a re-export), `src/ui/*`, `src/components/*`, `src/settings/*`, `src/test/*`, `src/screens/NotFound.tsx`, `CONTRACTS.md` |
| **F1 Log flow** | `src/features/log/**`, `src/screens/Search.tsx` |
| **F2 Shelf** | `src/features/shelf/**`, `src/screens/Shelf.tsx` |
| **F3 Detail + Entry editor** | `src/features/detail/**`, `src/screens/FilmDetail.tsx`, `src/screens/ShowDetail.tsx`, `src/screens/EntryEditor.tsx` |
| **F4 Diary** | `src/features/diary/**`, `src/screens/Diary.tsx` |
| **F5 Stats + Year card** | `src/features/stats/**`, `src/screens/Stats.tsx`, `src/screens/YearCard.tsx` |
| **F6 Today, Watchlist, Discovery** | `src/features/discover/**`, `src/screens/Today.tsx`, `src/screens/Watchlist.tsx` |
| **F7 Sync + Auth** | `src/features/sync/**`, `src/screens/settings/Account.tsx`, `src/lib/syncStatus.ts`, `app/.env.example`, `supabase/**` (repo root) |
| **F8 Data + Settings** | `src/features/data/**`, `src/features/settings/**`, `src/screens/settings/Index.tsx`, `Appearance.tsx`, `Data.tsx`, `About.tsx`, `src/screens/SettingsScreen.tsx` (delete) |
| **F9 Onboarding + PWA** | `src/features/onboarding/**`, `src/screens/Welcome.tsx`, `app/public/*`, `app/pwa-assets.config.ts`, the `VitePWA({...})` block of `vite.config.ts` |

A shared-file bug that blocks you: make the smallest fix and report it. Need a new shared helper? Put it in your feature folder and report it; Integration may promote it.
