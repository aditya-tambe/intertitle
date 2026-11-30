# Intertitle v1: one-shot build plan

> This plan is self-contained and meant to be executed in one pass by a team of build agents.
> Everything needed is in this file, in `design-system/DESIGN-LANGUAGE.md` (the visual and behaviour spec) and in the existing code.
> **Do not ask questions.** Where something is unspecified, choose the option that is most consistent with the spec, and note the choice in your report.

---

## 0. Ground rules (every agent)

- **Repo root:** `C:\Users\Aditya\Documents\Claude\letterboxd_alt`
  - The app is in `app/`, the TMDB proxy Worker in `worker/`, and the design system in `design-system/`.
- **Design is law.** Follow `design-system/DESIGN-LANGUAGE.md`.
  - Read §1–2 and §12 (components) every time, plus the sections relevant to your work.
  - The working HTML/JS prototype of every component is in `design-system/_source/`:
    - `core.js`: cover/spine generators, stars, `fitAccent`, contrast helpers, plates, app icon.
    - `app.js`: phone prototype screens such as the log sheet, diary, stats and year card.
    - `page.css`: component CSS.
  - **Port from these rather than reinventing.** The finished app must look like Plate VI of `design-system/index.html`.
- **Tokens.**
  - `app/src/index.css` imports `design-system/tokens.css`, the single source of truth.
  - Never hard-code a colour, font, radius or duration. Use Tailwind token classes (`bg-bg`, `text-ink-2`, `border-rule`, `rounded-card`, `type-label`, `type-title`, …) or `var(--token)`.
  - Tailwind's default palette has been removed on purpose.
- **Local-first.**
  - Dexie (IndexedDB) is the source of truth. The UI reads only via `useLiveQuery` (Dexie) or TanStack Query (TMDB).
  - Every write to a synced table goes through the repo functions in `app/src/db/` and adds an outbox row in the same transaction.
  - Never hard-delete synced rows; set `deletedAt` instead.
- **TMDB.**
  - Only through `app/src/lib/tmdb.ts`, which calls `/api/tmdb/*`. That path is proxied in dev to the Worker on `:8787`, and the Worker holds the key.
  - Never put a key in the app.
  - Images come from `https://image.tmdb.org/t/p/<size><path>`.
  - Show the TMDB attribution in Settings → About, as TMDB's terms require.
- **Stack** (already installed, plus the foundation step's additions):
  - React 19, TypeScript 7, Vite 8 and Tailwind v4 (`@tailwindcss/vite`)
  - React Router 8, imported from `'react-router'`
  - Dexie 4 + dexie-react-hooks, TanStack Query 5
  - Motion (`motion/react`), lucide-react
  - Papa Parse, vite-plugin-pwa
- **Dependencies.**
  - Only the Foundation step may run `npm install`. Feature agents must not touch `package.json`.
  - If a feature agent truly needs a package, it says so in its report and works around it.
- **File ownership.**
  - Each feature owns the files listed for it in §5 and edits nothing else.
  - The exception is a bug in a shared file that blocks you. Make the smallest fix and report it.
  - Shared files (`src/ui/*`, `src/db/*`, `src/lib/*`, `src/main.tsx`, `src/index.css`) belong to Foundation and Integration.
- **Quality bar.**
  - Strict TypeScript, with no `any` unless it's commented.
  - Accessible: 44px hit targets, focus rings, labels, `aria-live` for the stamp and toasts, reduced-motion support, and nothing conveyed by colour alone.
  - Phone-first (375px), with a proper desktop layout at ≥1120px (left rail, multi-column content).
  - No console errors.
- **Checks before reporting.**
  - Run `npx tsc -b` in `app/` and fix every error in your own files. Ignore errors in files another feature owns while they are mid-build, but list them in your report.
  - Run `npx vitest run <your test files>` for your tests.
- **Commands.** Run them from `app/` unless noted otherwise. Never run `git` commands. Never `rm -rf` outside `app/` and `worker/`.

---

## 1. Product summary

Intertitle is a personal film and TV journal: *a film journal, printed for one*.

- **Logging is two taps.** Search or pick a film, then tap a star. The entry is saved, stamped "Accessioned · No. 0413" and can be undone for 5 seconds.
- **Organising:** you keep a diary, a shelf, a watchlist and stats, and get a shareable Year card.
- **Moving data:** you can import your Letterboxd history and export back to Letterboxd.
- **Customising:** four editions in light and dark, an accent colour (including a custom one with a contrast guardrail), type pairing, corners, density, texture, rating style and original titles.
- **Offline and sync:** it works fully offline. It syncs to Supabase when configured and signed in. Trakt is a later, optional connector and is **out of scope** for v1.

**v1 scope (all required):**
- movies **and TV**: shows, seasons and episodes
- log
- diary
- shelf
- film and show detail
- watchlist
- discovery ("Tonight" and trending)
- stats
- Year card plus the 9:16 share image
- Letterboxd import and export
- settings ("Make it yours", account, data, about)
- onboarding (3 screens)
- the sync engine and auth: Google, username + password, and Apple behind a flag
- PWA polish

**Out of v1:** social features, Trakt, push notifications, lists other than the watchlist.

---

## 2. Current state (already built; extend, don't redo)

**`app/`**
- `src/index.css`: Tailwind v4 with tokens mapped via `@theme inline reference`, the `type-*` utilities, and the tab-bar Log-cell shapes.
- `src/db/db.ts`: the Dexie schema v1 (`media`, `entries`, `watchlist`, `outbox`) and the types `Media`, `Entry`, `WatchlistItem`, `OutboxOp`.
- `src/db/entries.ts`: `logEntry`, `updateEntry`, `deleteEntry`, `today()`, `alive`.
- `src/settings/settings.ts`: the `Settings` type, localStorage key `intertitle-settings`, `applySettings` (data-* attributes on `<html>`, plus lazy-loading of the pairing fonts) and the `useSettings()` hook. `index.html` has a pre-paint script that mirrors it.
- `src/lib/tmdb.ts`: `tmdb<T>(path, params)`, `posterUrl()`, `searchMedia()`, `useSearch()`.
- `src/lib/useOnline.ts`.
- **Components:** `components/Header.tsx`, `TabBar.tsx` (rail at lg), `Layout.tsx`, and `LogSheet.tsx` (a placeholder frame).
- **Screens:** `screens/Today.tsx` (arch + count), `SettingsScreen.tsx` (basic segmented choices) and `Placeholder.tsx`.
- `vite.config.ts`: dev port 5174, `/api` proxied to `localhost:8787` with the `/api` prefix stripped, PWA manifest, and fonts runtime cache.

**`worker/`**
- `src/index.ts` proxies `GET /tmdb/*` for whitelisted path prefixes: `search|movie|tv|person|trending|discover|genre|configuration|collection|watch|find`.
- It also serves `/health`, edge-caches responses and handles CORS through `ALLOWED_ORIGINS`.
- The key lives in `worker/.dev.vars` (`TMDB_TOKEN`), which is git-ignored. **Never read, print or modify `.dev.vars`.**

**Launch configs** (`.claude/launch.json`): `app` (5174), `worker` (8787), `design-system` (5173).

---

## 3. Architecture

```
app/src/
  main.tsx                 providers, router (all routes), SW registration, sync bootstrap
  index.css
  db/
    db.ts                  Dexie schema (v2 below) + types
    entries.ts             entry repo (exists; extend)
    watchlist.ts           watchlist repo
    media.ts               media cache: getMedia(key) → Dexie first, else TMDB → store
    meta.ts                key-value meta table helpers (sync cursors, flags)
  lib/
    tmdb.ts                TMDB client (extend: details, credits, tv seasons, trending, discover, recommendations, watch providers)
    covers.ts              placeholder cover/spine spec generator (port of core.js coverSpec/rowSpecs/hash/rng)
    color.ts               contrast(), fitAccent() (port of core.js)
    rating.ts              half-star helpers: toStars(1..10), format for stars|ten|like
    dates.ts               local date helpers, month grouping, week starts
    useOnline.ts
  ui/                      design-system components (Foundation owns)
    Button.tsx  IconButton.tsx  Sheet.tsx  Dialog.tsx  Toast.tsx (+ ToastProvider/useToast)
    Stars.tsx (display + input, half stars, keyboard + drag)  Rating.tsx (respects data-rating)
    Cover.tsx (TMDB poster or generated placeholder; sizes 36/64/120/240)  Spine.tsx
    Stamp.tsx (accession stamp animation)  Tag.tsx  Segmented.tsx  Toggle.tsx  TextField.tsx
    EmptyState.tsx  Arch.tsx  SectionHeader.tsx  Skeleton.tsx  OriginalTitle.tsx
  components/              app chrome: Header, TabBar, Layout, LogSheet host
  features/
    log/  shelf/  detail/  diary/  stats/  discover/  data/  settings/  sync/  onboarding/
  screens/                 thin route components that compose features
supabase/migrations/0001_init.sql
```

### 3.1 Data model (Dexie schema v2; Foundation writes it)

Keep v1, and add `version(2)` with these stores:

```
media:     'key, type, tmdbId, title'
entries:   'id, mediaKey, watchedOn, accession, updatedAt, *tags, [mediaKey+watchedOn]'
watchlist: 'mediaKey, addedAt, updatedAt'
outbox:    '++id, table, at'
meta:      'key'
```

- **`Media`** gains:
  - `overview`, `tagline`, `cast` (top 8: `{name, character}`), `countries`, `languages`
  - `numberOfSeasons`, and `seasons[].episodes` (TV: `{number, name, airDate, runtime}`, loaded lazily per season)
  - `voteAverage`
  - `status`
- **`Entry`** keeps its v1 fields. Ratings are integers 1–10, as half-stars.
  - A TV entry with `season=null, episode=null` means you watched or finished the whole show.
  - `season` only means a season.
  - `season` + `episode` means a single episode.
- **`WatchlistItem`** keeps its v1 fields and gains `note?: string`.
- **`Meta`** is `{ key: string, value: unknown }`. It holds keys such as `sync.lastPulledAt`, `onboarding.done` and `import.lastRun`.

### 3.2 Routes (Foundation registers all of them, pointing to screen files)

| Path | Screen | Tab bar |
|---|---|---|
| `/` | Today | yes |
| `/shelf` | Shelf (grid, shelf or list; Films/Shows/All filter; sort) | yes |
| `/diary` | Diary | yes |
| `/stats` | Stats | yes |
| `/search` | Search | yes |
| `/watchlist` | Watchlist | yes |
| `/film/:tmdbId` | Film detail | hidden (pushed) |
| `/show/:tmdbId` | Show detail (seasons, episodes) | hidden |
| `/entry/:id` | Entry editor | hidden |
| `/year/:year` | Year card | hidden |
| `/settings` | Settings index | yes |
| `/settings/appearance` | "Make it yours" | yes |
| `/settings/account` | Account and sync | yes |
| `/settings/data` | Import, export and reset | yes |
| `/settings/about` | About + TMDB attribution | yes |
| `/welcome` | Onboarding (3 screens), shown on first run when `meta onboarding.done` is unset | none |

- The tab bar keeps **TODAY · SHELF · LOG · DIARY · STATS** (§12.9).
- **Log** opens the global Log sheet. Any screen can open it via `useLogSheet().open({ mediaKey? })`, from a context in `components/LogSheetHost.tsx`.
- **Pushed screens** hide the tab bar and show a back arrow in the header.

### 3.3 Sync (Supabase), optional at runtime

The env vars are `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`, documented in `app/.env.example`. If either is missing, sync and auth are **disabled**: Account shows "Sync isn't set up on this copy" with setup steps, and the app works 100% locally.

**SQL** (`supabase/migrations/0001_init.sql`):
- **Tables:**
  - `profiles (id uuid pk references auth.users, username text unique, created_at)`
  - `entries (id uuid pk, user_id uuid not null default auth.uid(), data jsonb not null, updated_at bigint not null, deleted_at bigint, server_updated_at timestamptz not null default now())`
  - `watchlist (user_id, media_key text, data jsonb, updated_at bigint, deleted_at bigint, server_updated_at timestamptz default now(), primary key(user_id, media_key))`
- **Triggers:** a trigger sets `server_updated_at = now()` on every insert and update.
- **RLS:** enabled on every table, with policies `user_id = auth.uid()` for select, insert and update. There is no delete policy, because rows are soft-deleted.
- **Index** on `(user_id, server_updated_at)`.

**Engine** (`features/sync/engine.ts`):
- **Push:** read the outbox, dedupe by `(table, rowKey)`, load each current local row and upsert it in batches of 200. On success, delete those outbox rows.
- **Pull:** select rows where `server_updated_at > meta sync.lastPulledAt` (minus 5s of overlap) and merge them in with last-write-wins on `updatedAt`, so the local row wins ties. Then set the cursor to the max `server_updated_at` seen.
- **When it runs:** on app start, on the `online` event, every 60s while the page is visible, and 2s (debounced) after any outbox write. A Dexie hook on `outbox` triggers the scheduler.
- **Status:** exposed as `useSyncStatus()`, which returns `{state: 'off'|'idle'|'pending'|'syncing'|'offline'|'error', pending: number, lastSyncedAt}`. The header dot and the status line (§12.9) read from it. Offline is never shown in an error colour.
- **Testing:** pure merge logic lives in `merge.ts` and is unit-tested with vitest.

**Auth** (`features/sync/auth.ts`, `screens/settings/Account.tsx`):
- **Google:** `signInWithOAuth({provider:'google'})`.
- **Username + password:**
  - **Sign-up** takes a username (`^[a-z0-9_]{3,20}$`) and a password (at least 8 characters). It signs up with the synthetic email `${username}@users.intertitle.app` and inserts the profile.
  - **Sign-in** maps the username to that same email.
  - Document that Supabase "Confirm email" must be off for username accounts.
- **Apple:** the button renders only when `VITE_AUTH_APPLE=1`. Note in the README that it needs a paid Apple Developer account.
- **Sign-out** keeps local data and asks: keep data on this device, or erase it?
- **First sign-in with existing local data:** push everything (seed the outbox from all rows), then pull.

### 3.4 Desktop layout (≥1120px)

- The left rail is 224px wide: wordmark, Log button, nav items, and the sync line at the bottom.
- Content goes up to 1120px.
- Shelf uses more columns, 6–8 covers per row.
- Detail pages use two columns (poster and meta | body).
- Diary shows the month list with a sticky month index on the right.
- Stats tiles sit in a 3-column grid.
- The Log sheet becomes a centred dialog (max 560px).

---

## 4. Shared contracts (Foundation implements; everyone uses)

```ts
// db
getMedia(key: string): Promise<Media>               // cache-first, fetches TMDB details on miss or if older than 14 days
useMedia(key?: string): Media | undefined            // live query + background fetch
logEntry(input) / updateEntry(id, changes) / deleteEntry(id)   // exist
restoreEntry(id)                                       // clears deletedAt (Undo)
toggleWatchlist(mediaKey): Promise<boolean>            // returns the new state
isOnWatchlist(mediaKey) hook: useOnWatchlist(key)
getMeta<T>(key) / setMeta(key, value)
// tmdb (all return normalised types, never raw TMDB)
getMovie(id) getShow(id) getSeason(showId, n) getTrending('movie'|'tv'|'all','day'|'week')
getRecommendations(type, id) discover(type, params) getWatchProviders(type, id, region)
searchMedia(q) useSearch(q)
// ui
<Cover media size=… />  <Spine media />  <Stars value onChange? size readOnly />  <Rating entry />
<Sheet open onClose title> <Dialog> useToast().show({text, action?:{label, onClick}})
<Stamp accession onDone />  <Button variant="primary|secondary|quiet"> <IconButton label>
<EmptyState title body action? />  <Header label back? actions? />
useLogSheet(): { open(opts?: {mediaKey?: string; season?: number; episode?: number}), close() }
// lib
contrast(fg,bg) fitAccent(hex, theme, mode)  coverSpec(media, theme)  formatRating(r, mode)
region(): string   // ISO country for watch providers: settings.region ?? navigator.language country ?? 'IN'
```

**Settings additions:**
- `display: 'grid'|'shelf'|'list'` (defaults to `shelf`; also applied as `data-display`)
- `region` (ISO-2, defaulting to `'auto'`)
- `customAccent?: string` (hex)
- `textScale: '100'|'115'|'130'`
- `weekStart: 'mon'|'sun'`

`applySettings` must also apply `data-accent="custom"`. When it does, it sets `--ua-light`, `--ua-light-on`, `--ua-dark` and `--ua-dark-on` inline from `fitAccent` (see `tokens.css` header and spec §3.7), plus `data-text-scale`.

---

## 5. Work packages

### F0: Foundation (runs first, alone)

**Owns:** `package.json`, `src/db/*`, `src/lib/*`, `src/ui/*`, `src/components/*`, `src/main.tsx`, `src/index.css`, `src/settings/*`, `vitest.config.ts`, and stub files for every screen and feature entry listed below.

1. **Install packages:**
   - runtime: `@supabase/supabase-js`, `fflate` (to unzip Letterboxd exports)
   - dev: `vitest`, `@vite-pwa/assets-generator`, `fake-indexeddb`
   - Add the scripts `"test": "vitest run"` and `"icons": "pwa-assets-generator"`.
2. **Data:** Dexie v2, plus `watchlist.ts`, `media.ts`, `meta.ts` and `restoreEntry`.
3. **TMDB:** extend `tmdb.ts` with every function in §4, with normalised types.
4. **Ports from `_source/core.js`:** port `color.ts`, `covers.ts` and `rating.ts`, with unit tests for `fitAccent`/`contrast` and `rating`.
5. **UI kit:** build all of `src/ui/*` to spec §12, porting the CSS from `_source/page.css` into `index.css` `@layer components` where needed. Include:
   - the Cover placeholder types (Binding, Label, Still, Leader) when there's no poster or the user chooses "originals: hide posters"
   - Stars with half-star input (tap the left or right half, drag, arrow keys) per §12
   - the Stamp per §4.3 / §10 motion
   - Toast per §12.9
6. **Chrome:**
   - `Header` with an optional back button and actions.
   - The `Layout` hides the tab bar on pushed routes.
   - `LogSheetHost` provides a context and renders the sheet (on desktop, as a dialog).
   - The `TabBar` Log cell calls `useLogSheet().open()`.
7. **Routing:**
   - Register every route in §3.2 in `main.tsx`.
   - Each screen file exists as a minimal stub exporting the named component (`export function Diary()`), so feature agents only fill them in.
   - Include `/welcome` gating.
8. **Settings:** add the new fields and the custom-accent application.
9. **Sync status:** add a `useSyncStatus()` stub that returns `{state:'off'}`. F7 replaces its implementation in `features/sync/`; Foundation re-exports it from `src/lib/syncStatus.ts`.
10. **Gate:** `npx tsc -b`, `npx vitest run` and `npx vite build` must all pass.
11. **Contracts file:** write `app/CONTRACTS.md` listing the actual exported names and signatures, so feature agents can rely on them.

### F1: Log flow (search → rate → stamp)

**Owns:** `src/features/log/**`, `src/screens/Search.tsx`, and the inner content of the Log sheet (rendered by `LogSheetHost` via `features/log/LogSheetContent.tsx`).

- **Spec:** §12.1 Log sheet (three states), §4.3 stamp, §10 motion, Plate VI behaviour.
- **Sheet opens on search:**
  - the search field is focused
  - "Tonight" suggestions come from the watchlist and recent items
  - results show cover, title, year, type badge and original title
- **Pick a result → rate state:**
  - the cover is large
  - stars are tappable, and **tapping a star saves immediately** (`logEntry`)
  - the Stamp shows "Accessioned · No. NNNN"
  - an Undo toast lasts 5s (`deleteEntry`, hard-undo via `restoreEntry` semantics)
  - the button becomes "Saved · Close", and the sheet auto-closes after 4s of inactivity
- **Optional "More" expander** before or after saving: date (default today, can't be in the future), rewatch (auto-true if logged before), like, tags (chip input with autocomplete from existing tags), and review with a spoiler toggle. Edits after saving call `updateEntry`.
- **TV:** after picking a show, choose "Whole show", a season, or a season + episode, using a picker built from `getShow`/`getSeason`. The default is the next unwatched episode based on existing entries.
- **Pre-selected media:** `useLogSheet().open({mediaKey})` jumps straight to the rate state.
- **Search screen:**
  - a full-page version of the same search
  - recent searches stored in `meta`
  - results link to detail pages
  - each result has a quick "+" that opens the sheet with that media
- **Keyboard:** Esc closes, focus is trapped, and focus returns to the opener.
- **Tests:** next-episode logic and date validation.

### F2: Shelf

**Owns:** `src/features/shelf/**`, `src/screens/Shelf.tsx`.

- **Spec:** §9 placeholder covers, §12 film cards / shelf, Plate V and VI.
- **Displays** (from `data-display`, a setting plus an in-screen toggle):
  - grid: posters
  - shelf: ruled shelf rows of covers and labelled spines
  - list: dense rows
- **Filters:** Films / Shows / All. **Sort:** last watched, rating, title, release year. A decade strip (50s…20s) with counts (Plate V).
- **Data:** one item per media, using the latest entry and showing a rating plus a rewatch count. Long-press or right-click opens the Log sheet for that media. Tap opens detail.
- The header label reads `SHELF / <count>`.
- **Performance:** 1,000+ items must scroll smoothly. Use CSS `content-visibility`, or windowing for list mode.
- **Empty state:** per §12 States, with a marker word and actions to log or import from Letterboxd.

### F3: Detail pages (film + show) and the Entry editor

**Owns:** `src/features/detail/**`, `src/screens/FilmDetail.tsx`, `ShowDetail.tsx`, `EntryEditor.tsx`.

- **Spec:** §12 detail. Pushed screen with no tab bar. Synopsis in `body-serif`.
- **Film page:**
  - poster, title, original title (following the `originals` setting), year, runtime, directors, genres, countries, tagline, synopsis and top cast
  - where to watch: providers for `region()` (stream/rent/buy logos from TMDB image CDN), with the "JustWatch" attribution TMDB requires
  - actions: Log (opens the sheet with the media), watchlist toggle, your entries for this film (rating, date, review excerpt; tap opens the editor), your average rating
  - recommendations row
- **Show page:** the same as the film page, plus:
  - a season list with progress (watched episodes out of total)
  - expanding a season lists its episodes, each with a check that quick-logs or un-logs it (an entry with season + episode, no rating) and long-press to rate
  - "Mark season watched"
- **Entry editor (`/entry/:id`):** edit every field (date, rating, like, rewatch, tags, review, spoiler, and season/episode for TV) and delete with confirmation. Saves go through `updateEntry` (debounced autosave, with a "Saved" label).
- **Desktop:** two columns.
- **Offline:** if media is cached, render from Dexie; otherwise show the offline empty state.

### F4: Diary

**Owns:** `src/features/diary/**`, `src/screens/Diary.tsx`.

- **Spec:** §12 Diary rows (ledger lines, day numeral, thumb, title, rating, accession number), Plate VI diary.
- **Layout:**
  - entries are grouped by month with sticky month headers, newest first
  - each row shows a day numeral, cover thumb, title (plus `S1·E3` for TV), rating per the rating mode, rewatch/like/review indicators, and the accession number
  - tapping a row opens `/entry/:id`
- **Header:** `DIARY / <year>`, with a year switcher.
- **Filters:** tag, type and rating. Search within the diary.
- **Swipe left on a row** reveals Edit / Delete (with Undo toast) on touch. On desktop, use hover actions.
- **Performance:** 5,000 entries must stay smooth (windowing or `content-visibility`).
- **Empty state** per spec.

### F5: Stats and the Year card

**Owns:** `src/features/stats/**`, `src/screens/Stats.tsx`, `src/screens/YearCard.tsx`.

- **Spec:** §12.8 Stats and Year card, Plate VI.
- **Pure functions in `features/stats/compute.ts`**, unit-tested, that produce:
  - totals (films, shows, episodes, hours from runtimes)
  - this year and all time
  - a rating histogram (hatch fill, per the deviation note in the design-system README)
  - a calendar heatmap for the year, where 5-star days use the marker
  - watches per month
  - top directors, genres, decades and countries
  - the longest streak, rewatch share, and average rating
- **Header:** a year switcher (All / 2026 / 2025 …).
- **Hero:** a giant thin numeral. The marker sits on the count unit only, per the §2 marker rule.
- **Charts:** hand-built SVG. Recharts is allowed for histograms if it can be styled exactly to the tokens; otherwise use plain SVG.
- **Year card (`/year/:year`):** arch, plate, year, count, top 5 films as credits, and the sprocket rule.
- **"Share" button:** exports a 1080×1920 PNG "Programme" card via canvas (posters loaded with `crossOrigin='anonymous'`, falling back to placeholder covers). It uses `navigator.share` with files when available, or a download otherwise.

### F6: Today, Watchlist and Discovery

**Owns:** `src/features/discover/**`, `src/screens/Today.tsx`, `src/screens/Watchlist.tsx`.

- **Spec:** §12.9 "Today screen (exactly one hero)".
- **Today, in order:**
  1. the hero arch with the archive count (exists; keep it)
  2. the sync status line
  3. "Tonight": up to 3 suggestions from the watchlist, weighted by shorter runtime late in the evening, with Log and Detail actions
  4. "Continue watching": shows with partially watched seasons, and the next episode with a one-tap log
  5. "Recently logged": a row of covers
  6. "Trending this week" from TMDB, hidden when offline
  7. "Because you liked X": recommendations from your top-rated recent film
- **Watchlist screen:**
  - grid or list, Films/Shows filter, sort by added date, runtime or release
  - a random pick ("Spin the reel")
  - remove with Undo
  - a note per item
- **Logging an item** that's on the watchlist asks to remove it from the watchlist. Default is yes, via a toast with Undo.

### F7: Sync and Auth

**Owns:** `src/features/sync/**`, `src/screens/settings/Account.tsx`, `supabase/**`, `app/.env.example`, `src/lib/syncStatus.ts` (replace the stub implementation).

- Implement §3.3 exactly. Use `@supabase/supabase-js` v2. Create the client lazily, only when the env vars exist.
- **Account screen:**
  - **Signed-out:** Google, username/password (sign in / create account) and Apple (flagged).
  - **Signed-in:** username or email, last synced, a "Sync now" button, pending count, sign out (keep or erase local data).
  - **Not configured:** the setup steps.
- **Status line and header dot** read `useSyncStatus()`, exactly per §12.9 wording, e.g. `ON THIS PHONE · SYNCED 14:02`, `2 WAITING`, `OFFLINE`, `SYNC PAUSED`.
- **Tests:** unit-test `merge.ts` (LWW, tombstones, tie → local) and the outbox dedupe, using `fake-indexeddb`.
- **Setup doc:** `supabase/README.md`, step by step for a beginner:
  1. create the project
  2. run the SQL
  3. enable Google (OAuth client in Google Cloud, with the redirect URL)
  4. turn off email confirmation
  5. add the site URL / redirect URLs (`http://localhost:5174`, the Pages URL)
  6. copy the URL and anon key into `app/.env.local`

### F8: Data (Letterboxd import/export), Appearance and settings screens

**Owns:** `src/features/data/**`, `src/features/settings/**`, `src/screens/settings/Index.tsx`, `Appearance.tsx`, `Data.tsx`, `About.tsx`. It also replaces `src/screens/SettingsScreen.tsx`, which can be deleted once the routes use the new screens; coordinate via `main.tsx` routes already set up by F0.

**Import** (from `.zip` or individual CSVs):
- **Accepted files:** the Letterboxd export zip (unzipped with `fflate`) or the single files `diary.csv`, `ratings.csv`, `watched.csv`, `watchlist.csv` and `reviews.csv`.
- **Columns:**
  - `diary.csv`: `Date, Name, Year, Letterboxd URI, Rating, Rewatch, Tags, Watched Date`
  - `reviews.csv`: adds `Review`
  - `watchlist.csv`: `Date, Name, Year, Letterboxd URI`
- **Matching:** match each film to TMDB with `search/movie?query=Name&year=Year`, falling back to no year, then fuzzy title compare. Run 4 at a time, with progress UI, and cache matches.
- **Unmatched rows:** list them so the user can pick the right film manually or skip it.
- **Creating entries:** diary rows become entries with ratings ×2 → 1–10. `watched.csv` items with no diary row become one entry dated by `Date`, with a "watched (no date)" flag stored as a `letterboxd-watched` tag. Watchlist rows become watchlist items. Reviews attach to the matching diary entry by name + watched date.
- **Duplicates:** idempotent. Re-importing doesn't duplicate; dedupe by `mediaKey + watchedOn`.
- **Writes:** in batches through the repos (so the outbox is filled), with a summary at the end.

**Export:**
- **Letterboxd CSV** (`tmdbID,Title,Year,Rating,WatchedDate,Rewatch,Tags,Review`): films only, since TV can't go to Letterboxd. The default is "only entries created since the last export", with "all" as an option. Saved as a download.
- **Full JSON backup** of all tables, with a restore-from-backup option.

**Danger zone:** erase all local data, behind a typed confirmation.

**Appearance ("Make it yours"):**
- Port the docs drawer (Plate drawer in `_source/app.js` and `docs.js`).
- Controls: edition cards with live mini previews, mode, curated accent swatches plus a custom picker running the `fitAccent` guardrail (it shows an explanation when the colour is adjusted), type pairing, corners, density, display, rating style, originals, texture, text size, week start and region.
- Reset needs a confirm step.
- Changes apply instantly.

**About:** version, TMDB attribution (logo plus "This product uses the TMDB API but is not endorsed or certified by TMDB"), JustWatch attribution, and links.

**Tests:** CSV parse and map functions, and the export format.

### F9: Onboarding and PWA polish

**Owns:** `src/features/onboarding/**`, `src/screens/Welcome.tsx`, `app/public/*` icons, `app/pwa-assets.config.ts`, and the PWA-related parts of `vite.config.ts`.

- **Spec:** §13, three live-themed screens:
  1. what it is
  2. pick your edition, live (writes settings)
  3. start: "Log your first film" / "Import from Letterboxd" / "Look around"
- Finishing sets `meta onboarding.done`. A Skip link is always visible.
- **Icons:** generate PNG icons (192, 512, maskable 512, apple-touch 180) from the app-icon SVG in spec §4 (port `appIconSVG` from `core.js`) using `@vite-pwa/assets-generator`. Update the manifest: name "Intertitle", `theme_color`/`background_color` Cyanotype light bg, `display: standalone`, shortcuts (Log a film → `/?log=1`), and categories.
- **Update prompt:** when the service worker updates, show a toast "A new edition is ready · Reload".
- **Offline:** the app shell is cached, and TMDB API GETs use StaleWhileRevalidate in Workbox (`/api/tmdb/` and the image CDN with an expiration of 500 entries / 30 days). Navigations fall back to `index.html`.
- **`?log=1`** opens the Log sheet on load.

---

## 6. Integration (after all features)

- Run `npx tsc -b`, `npx vitest run`, `npx vite build` and `npx oxlint` in `app/`, and `npx tsc` in `worker/`, and fix everything.
- **Cross-feature wiring:**
  - every "open detail", "open log sheet" and "edit entry" path works
  - the Today and Shelf empty states link to import
  - logging from the watchlist triggers the remove prompt
  - the status line and dot read the real sync status
- Remove `Placeholder.tsx` and every stub that's no longer used. No dead routes.
- **Worker:** add `ALLOWED_ORIGINS` guidance for production. Add `wrangler.toml` comments and a `worker/README.md` covering local dev and deploy: `npx wrangler login`, `npx wrangler secret put TMDB_TOKEN`, `npx wrangler deploy`.
- **App production API base:** `VITE_API_URL` is the Worker URL.
- **Root `README.md`, NEO-style:** opinionated and personal; what it is, running locally (two terminals), setup docs (TMDB, Supabase, Cloudflare Pages + Worker deploy, step by step for a beginner), and project structure.

---

## 7. Acceptance checklist (QA verifies in the browser at 375×812 and 1440×900)

1. A first run shows onboarding, and picking an edition themes the app live. Skip works.
2. Open LOG, type "ugetsu", pick it, and tap 4½ stars. The entry is saved, the stamp shows No. 0001, Undo works within 5s, and the sheet auto-closes.
3. The film appears in the Diary (November group, day 30), on the Shelf (all three displays) and in the Today count.
4. The Film detail shows metadata, where to watch (IN region), your entry and the watchlist toggle.
5. Searching "severance" opens the show. Season 1 lists episodes, and checking episode 1 logs it. "Continue watching" on Today then offers S1·E2.
6. The Entry editor changes the date, tags and review. Changes autosave, and delete works with Undo.
7. Stats show correct totals for the test data and a calendar, and the Year card renders and exports a PNG.
8. Letterboxd import accepts the sample `app/src/features/data/__fixtures__/letterboxd-sample.zip` (F8 creates it: 10 diary rows, 3 watchlist rows, 2 reviews, 1 unmatchable title). It shows progress and unmatched rows, and re-import creates no duplicates. Export downloads a valid CSV.
9. Appearance: every edition × mode looks right, and a custom accent of `#FF00AA` gets adjusted with a note. Corners change the Log cell, and density and type pairing apply.
10. Going offline (DevTools offline) still allows logging, and the status line shows "OFFLINE" in ink, not red. Reloading offline still loads the app.
11. Sync not configured: Account explains the setup, and nothing errors.
12. Desktop at 1440 has the left rail, multi-column Shelf and Stats, and the Log sheet as a dialog.
13. There are no console errors, no horizontal scroll at 375, and every interactive element is keyboard reachable with a visible focus ring.
14. `tsc`, `vitest`, `vite build` and `oxlint` are all clean.
