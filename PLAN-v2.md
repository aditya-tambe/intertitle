# Intertitle v2: one-shot build plan (new look, India-proof TMDB)

> Executed in one pass by Claude plus build agents, 2026-12-05.
> v1 (`PLAN.md`) built a working local-first app in the old "editions" look.
> v2 keeps v1's data layer and replaces the whole presentation layer with the locked look:
> the mockups in `app/public/mockups/e-app` (loud) and `app/public/mockups/f-calm` (calm).
> **Do not ask questions.** Where something is unspecified, do what the mockup does, and note it in your report.

## 0. Goals

1. **TMDB works from India with no VPN.** Nothing in the browser talks to `*.themoviedb.org` or `*.tmdb.org`.
   - All API calls **and images** go through our proxy.
2. **The real app looks and behaves like the mockup**, with real data:
   - Dexie (local-first) holds the journal; TMDB data goes through the proxy.
   - Optional Supabase sync, Letterboxd import and export, and PWA all keep working.
3. **Both tones ship.** Settings → "volume" has two options:
   - **calm** is the default, matching `f-calm`.
   - **loud** matches `e-app`.
   - Visual tuning comes later, so the switch keeps that decision open.

## 1. The proxy (Claude, first)

```
browser ──/api/tmdb/*──►  proxy  ──►  api.themoviedb.org  (fallback: api.tmdb.org)
browser ──/api/img/*───►  proxy  ──►  image.tmdb.org
```

**Production proxy: the Cloudflare Worker (`worker/src/index.ts`).** It runs on Cloudflare's edge, so Indian ISP blocks don't apply.
- **Upstream fallback:** if `api.themoviedb.org` fails (network error or 5xx), retry once on `api.tmdb.org`.
- **New route `GET /img/<size>/<file>`:**
  - `size` must be on a whitelist; `file` must match `[A-Za-z0-9_-]+.(jpg|jpeg|png|webp|svg)`.
  - Edge-cached for 30 days, served with `Cache-Control: immutable` and `Access-Control-Allow-Origin: *` (the share card draws posters on a canvas).
- `/health` reports both routes.

**Dev proxy: a Vite plugin (`app/dev/tmdbProxy.ts`).** It replaces the old `/api → :8787` forward and runs inside the Vite dev server (Node), so `npm run dev` alone gives working TMDB, also for phones on the LAN.
- **DNS:** it resolves hosts over **DNS-over-HTTPS** (`https://1.1.1.1/dns-query`, then `https://8.8.8.8/resolve`), because Indian ISPs sinkhole TMDB in DNS. It connects to the resolved IP with the right SNI and Host header.
- **Upstream fallback:** same as the Worker.
- **Cache:** in-memory LRU, with images up to about 200 MB.
- **Key:** it reads `TMDB_TOKEN` from the environment or from `worker/.dev.vars`. The key never reaches the browser bundle.
- **Escape hatch:** if `INTERTITLE_API_URL` is set to a deployed Worker, the dev proxy forwards everything there instead. Use this if an ISP ever blocks by IP or SNI too.

**The app** (`src/lib/tmdb.ts`):
- The API base is `${VITE_API_URL || '/api'}/tmdb`, as before.
- Image URLs become `${VITE_API_URL || '/api'}/img/<size><path>`.
- `VITE_IMG_DIRECT=1` switches images back to `image.tmdb.org`.
- Workbox caches `/api/img/` CacheFirst (30 days) and `/api/tmdb/` stale-while-revalidate.

## 2. Architecture of the new presentation layer

**Keep** (data and logic; their tests must keep passing):
- `src/db/*`
- `src/lib/{tmdb,dates,rating,text,storage,region,files,useOnline,useMedia,syncStatus,routes}.ts`
- `src/features/*/{logic,model,compute,filter,importer,letterboxd,exporter,erase,importState,actions,hooks,merge,engine,auth,remote,store,status,owners,username,words,programme,useStatsData,format}.ts`
- `src/features/sync/*` logic
- `src/settings/settings.ts`, whose type gets extended (below)

**Replace:**
- all UI components: `src/ui/*.tsx`, `src/components/*`, `src/screens/*`, feature `*.tsx` and `*.css`
- the old "editions" theme CSS
- Delete what's unused once replaced. `npx tsc -b` must be clean at the end.

**The look lives in `src/look/`** (Foundation owns it):
- `look.css`: the mockup stylesheets ported nearly verbatim, as global classes:
  - `base`, `screens`, `motion`, `home`, `library` and `system` from `e-app`
  - `calm.css` from `f-calm`, scoped under `html[data-tone="calm"]`
  - Components emit the **same class names and markup** as the mockup templates, so the CSS just works.
- `palette.ts`: a port of `e-app/js/core.js`:
  - `PALETTES` (5 pairs, technicolor pop `#28A36C`), `applyColours`, `printShell`, `setPalette`, `pickPalette`
  - duotone `<svg>` filter defs (`#duo`, `#duo-0..4`), contrast audit, theme-color meta
  - film auto-palette by poster hue (`tmdb.js getHue` / `film.js autoPalette`)
- `type.ts`: `Giant` (glyph-split giant headings + `fitGiants`), `pinBadge`, `Badge`, `Sticker`, `HeroArt`, `PeelImg`.
- `motion.ts`: view-transition helpers (opaque card moves, squeegee reprint, poster→film morph), `animOK`, the reduced-motion class, `haptic` (only after a user tap), `countUp`, `boing`, `collapseOut`, `insertIn`.
- `PosterCard.tsx` and `PosterMenu.tsx`: one long-press / right-click / '.' menu for every poster.
- `Toast.tsx`: toast with undo (⌘/Ctrl+Z), a "see it →" action, a draining bar and fling-to-dismiss.
- `Minibar.tsx`: the slim header that takes over from the page title on scroll (port of `f-calm/js/minibar.js`).
- `Stars.tsx`: display stars, plus a half-star input with drag and keys 1–5 (pressing the same digit again gives a half).

**Settings** (extend `Settings`, with defaults and validation, and the pre-paint script in `index.html`):
- `palette: 0..4` (default 0, matinee)
- `tone: 'calm'|'loud'` (default `calm`)
- `motion: 'system'|'full'|'reduce'`
- `grain: boolean`
- `autoColour: boolean` (film pages print in the poster's pair)
- `haptics: boolean`
- Keep `rating`, `region`, `weekStart`, `originals`.
- Drop the edition, accent, corners and type-pairing UI. Old saved values are migrated and ignored.

## 3. Routes (React Router; same paths as v1, so links and the PWA keep working)

| Path | Screen | Mockup source |
|---|---|---|
| `/` | Today: hero pick, last night, tonight deck, this week, because you loved, your year | `e-app/js/today.js` |
| `/diary` (`?uid=`) | Diary as a printed calendar, swipe rows, month index | `diary.js` |
| `/shelf` (`?want`) | "watched. / want." tabs, posters↔spines, sort/filter sticker | `shelf.js` |
| `/stats` and `/year/:year` | your year, typographic charts, year card and 9:16 share image | `stats.js` |
| `/film/:id` and `/show/:id` | Film page: hero (prints in its own pair), "you." verdict, synopsis, where to watch, cast, more like this. Shows add seasons and episodes. | `film.js` |
| `/entry/:id` | Edit an entry: the log sheet in edit mode | `log.js` |
| `/settings`, `/settings/*` | make it yours (pairs, volume, motion, grain, rating style, region), account and sync, data (import/export/reset), about plus TMDB attribution | `settings.js` |
| `/welcome` | Onboarding, 5 steps | `d-onboarding/` |
| `/search` | Search overlay over the current screen (⌘K, `/`, pull-down, tab) | `search.js` |
| `/log`, `/log/:type/:id` | Log sheet overlay (L, the tab-bar ring, "log it" buttons) | `log.js` |
| `/watchlist` | Redirects to `/shelf?want` | |

**Chrome:**
- **Phone tab bar:** today / diary / [log ring] / search / shelf.
- **Desktop rail (≥1000px):** today. diary. shelf. year., search, log, palette swatches, make it yours.
- **Keyboard:** ⌘K and `/` open search; `L` opens log; `g` then t/d/s/y jumps; `?` shows help; Esc closes.

## 4. Build order and ownership

**Phase A: Claude.** The proxy (§1), verified against live TMDB.

**Phase B: Foundation agent** (owns `src/look/*`, `src/components/*`, `src/main.tsx`, `src/index.css`, `index.html`, `src/settings/settings.ts`, `src/lib/routes.ts`):
- Port the CSS, palette engine and primitives.
- Build the chrome: Layout, TabBar, Rail, Minibar, the overlay host for search and log, Toast, and the keyboard shortcuts.
- Register the routes, with a stub screen per route so every feature agent starts from a running app.
- Extend settings.
- Write `src/look/README.md` documenting every primitive's props, which the feature agents read.

**Phase C: 6 feature agents in parallel.** Each owns only its own `src/screens/<X>.tsx` and `src/features/<x>/*`:

| Agent | Owns | Must deliver |
|---|---|---|
| C1 today | Today | Hero pick (stable per film-day, shuffle), last night up front, deck: right = tonight, left = skip, ↑ = seen it; this week strip, because you loved, your year link. Real data: watchlist, entries, TMDB trending and recommendations. |
| C2 search | Search overlay | Instant results, ranking, diary matches first, top result card, people, chips (all/films/shows/mine + decade/genre), recent searches, zero state with trending, keyboard. |
| C3 log | Log sheet | 3-tap log (smart date default), giant rating moment, love, rewatch, review + spoiler, tags. TV: whole show, season or episode. Edit mode for `/entry/:id`. Undo toast. Desktop two-column modal. |
| C4 film | Film and show pages | Prints in the poster's pair (calm: page only; loud: whole shell), verdict, providers by region, cast, more like this, seasons and episodes for shows, watchlist and love toggles, trailer link. |
| C5 library | Diary, shelf (watched + want), stats, year card | Diary calendar with swipe love/edit/delete, month index, `?uid` deep link. Shelf tabs, posters/spines, sort and filter. Stats charts, year card, 9:16 PNG share via canvas (images through the proxy, CORS). |
| C6 settings | Settings, onboarding | Pairs, volume, motion, grain, auto colour, haptics, rating style, region, week start. Account and sync (existing sync engine and auth). Data: Letterboxd import (with progress and unmatched list), export, backup and restore, erase. About plus TMDB attribution. Onboarding ported from `d-onboarding` (pick 3 films, Letterboxd import step). |

**Phase D: Integration agent.**
- Run `npx tsc -b`, `npx vitest run`, `npx oxlint` and `npx vite build`.
- Delete dead v1 UI files.
- Check every route in the browser at 375×812 and 1440×900, in calm and loud and a couple of pairs. No console errors; nothing overflows sideways.
- Fix what breaks.

**Phase E: Claude.** Review in the browser and report.

## 5. Rules for every agent

- **Look:** read the mockup files for your screen first, and match their markup, classes, copy and behaviour. Copy should follow **calm**: plain information, jokes only in empty states and milestones.
- **Data:** read and write only through the `src/db/*` repos and `useLiveQuery`. TMDB only through `src/lib/tmdb.ts` (TanStack Query). Never hard-delete synced rows.
- **Packages:** no new npm packages. Foundation may add one only if unavoidable.
- **Git:** never run git commands. Never read, print or modify `worker/.dev.vars`.
- **Quality:**
  - Strict TS.
  - 44px targets, focus rings, labels, aria-live for toasts.
  - `prefers-reduced-motion` and the motion setting respected.
  - No console errors.
  - Phone-first, with a real desktop layout at ≥1000px.
- **Before reporting:** `npx tsc -b` clean in your files, and your tests pass. Report what you didn't do.
