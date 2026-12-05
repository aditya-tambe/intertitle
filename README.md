# Intertitle

**A film journal, printed for one.**

I wanted Letterboxd without the feed. No followers, no likes from strangers, no review that's really written for an audience. Just a private archive of what I watched: when, how much I liked it, and what I thought, kept like a library keeps its books. Every film you log gets an accession number and a stamp. *Accessioned · No. 0413.* That's the whole idea.

So this is opinionated on purpose:

- **Logging is two taps.** Search, tap a star. It's saved before you've thought about it. Undo is right there for five seconds. Everything else (date, rewatch, tags, review) is optional and can wait.
- **Local-first, for real.** Your archive lives in your browser's IndexedDB. It works on a plane, in a basement cinema or with sync switched off forever. A server is a convenience, never a requirement.
- **Films and TV.** Shows, seasons and single episodes, with "Continue watching" picking up where you left off.
- **It looks like a printed thing**, not an app template. Five two-ink pairs (matinee, night bus, technicolor, last reel, drive-in), two volumes (calm, the default, and loud), and film pages that can print in their poster's own pair. The mockups in `app/public/mockups` (`e-app` loud, `f-calm` calm) are the law the code follows.
- **Your data is yours.** Import your whole Letterboxd history, export back to Letterboxd CSV whenever you like, or download a full JSON backup.
- **No social features. No ads. No tracking.** The only outside calls are TMDB (film data, via a tiny proxy you own), Google Fonts, and Supabase if you switch sync on.

What's in v1: the Log sheet, Diary, Shelf (grid, library shelf, archive wall, list), film and show pages with where-to-watch, Watchlist with "Spin the reel", Today ("Tonight", continue watching, trending, because-you-liked), Stats, a Year card that exports a 1080×1920 "Programme" PNG, Letterboxd import/export, settings ("Make it yours", account, data, about), a three-step onboarding, optional sync with sign-in (username + password, Google, Apple behind a flag), and an installable offline PWA.

Film and TV data comes from [TMDB](https://www.themoviedb.org). *This product uses the TMDB API but is not endorsed or certified by TMDB.* Where-to-watch data is from [JustWatch](https://www.justwatch.com), via TMDB.

---

## Run it locally (two terminals)

You need **Node 22** or newer (`node --version`) and a free **TMDB key**. Getting the key takes five minutes; see [worker/README.md](worker/README.md#get-a-tmdb-key-5-minutes-free).

**Terminal 1: the TMDB proxy** (Cloudflare Worker on <http://localhost:8787>)

```bash
cd worker
npm install
cp .dev.vars.example .dev.vars    # PowerShell: Copy-Item .dev.vars.example .dev.vars
# open worker/.dev.vars and paste your TMDB token after TMDB_TOKEN=
npm run dev
```

**Terminal 2: the app** (Vite on <http://localhost:5174>)

```bash
cd app
npm install
npm run dev
```

Open <http://localhost:5174>. First run shows onboarding; pick an edition, then log something. The app's dev server proxies `/api/*` to the Worker, so there's nothing else to wire up.

No TMDB key yet? The app still opens and everything already in your archive works; search and film pages just say they can't reach TMDB.

### Useful commands (in `app/`)

| Command | What it does |
|---|---|
| `npm run dev` | Dev server with hot reload on :5174 |
| `npm test` | Unit tests (vitest) |
| `npx tsc -b` | Type-check everything |
| `npm run lint` | oxlint |
| `npm run build` | Type-check + production build into `app/dist` |
| `npm run preview` | Serve the production build (service worker included) on :4173 |
| `npm run icons` | Regenerate PWA icons from `public/logo.svg` |

The service worker (offline shell, update prompt) only runs in a production build, so use `npm run build && npm run preview` to test offline behaviour.

---

## Setup, step by step

Three pieces, and only the first is required.

| Piece | Required? | What for | Guide |
|---|---|---|---|
| **TMDB key + Worker** | Yes, for search and film data | Keeps the key off the client | [worker/README.md](worker/README.md) |
| **Supabase** | No | Sync between devices, sign-in | [supabase/README.md](supabase/README.md) |
| **Cloudflare Pages** | No, but it's the easy way to host | Puts the app on the internet | below |

### 1. TMDB

Follow [worker/README.md](worker/README.md): get the key, put it in `worker/.dev.vars` for local use, and later in Cloudflare as a secret. The key never goes into the app or any `.env` file in `app/`.

### 2. Supabase (optional sync)

Without it, Intertitle is a single-device app, and that's a perfectly good way to use it. Settings → Account then says *"Sync isn't set up on this copy"* and lists the steps. Nothing errors.

With it, you sign in on each device and your archive follows you. [supabase/README.md](supabase/README.md) walks through it for someone who has never used Supabase:

1. create the project
2. run `supabase/migrations/0001_init.sql` in the SQL editor
3. turn off **Confirm email** (username accounts use a synthetic email, so they can't confirm)
4. optionally enable Google (an OAuth client in Google Cloud, with Supabase's callback URL)
5. set the Site URL and redirect URLs (`http://localhost:5174/**` and your Pages URL)
6. copy the Project URL and anon key into `app/.env.local`:

```bash
cd app
cp .env.example .env.local
# VITE_SUPABASE_URL=https://<project>.supabase.co
# VITE_SUPABASE_ANON_KEY=eyJ...
```

Restart `npm run dev` and open **Settings → Account**: you'll see sign-in instead of the setup steps. **Sign in with Apple** needs a paid Apple Developer account, so it's hidden unless `VITE_AUTH_APPLE=1` (guide, step 7).

How sync works, briefly: every change is written locally first along with an "outbox" row. Every 60 seconds (and on start, on reconnect and 2 s after a change) the app pushes the outbox and pulls whatever changed on the server. Conflicts resolve last-write-wins per entry. Deletes are soft (tombstones), so they sync too. Signing out asks whether to keep this device's copy or erase it.

### 3. Deploy: Worker + Cloudflare Pages

You need a free Cloudflare account. Deploy the Worker first, because the app needs its URL.

**a. The Worker**

```bash
cd worker
npx wrangler login
npx wrangler secret put TMDB_TOKEN     # paste your token
npx wrangler deploy                    # note the URL: https://intertitle-api.<you>.workers.dev
```

**b. The app on Pages**

1. Push this repo to GitHub (or GitLab).
2. Cloudflare dashboard → **Workers & Pages** → **Create** → **Pages** → **Connect to Git**, and pick the repo.
3. Build settings:
   - **Framework preset:** None (or Vite)
   - **Root directory:** `app`
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
4. **Environment variables** (Production, and Preview if you use previews):
   - `NODE_VERSION` = `22`
   - `VITE_API_URL` = `https://intertitle-api.<you>.workers.dev` (no trailing slash)
   - optional: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_AUTH_APPLE=1`
5. **Save and Deploy.** You get `https://<project>.pages.dev`. Deep links such as `/film/603` work because Pages serves `index.html` for routes it doesn't know.

**c. Let the app talk to the Worker**

Edit `worker/wrangler.toml`:

```toml
ALLOWED_ORIGINS = "http://localhost:5174,https://<project>.pages.dev,https://*.<project>.pages.dev"
```

then `npx wrangler deploy` again. ([More on origins](worker/README.md#allowed_origins-in-production).)

**d. If you use Supabase**, add the Pages URL to Supabase → Authentication → URL Configuration (Site URL, plus `https://<project>.pages.dev/**` under redirect URLs), and to the Google OAuth client's authorised origins.

Open the site on your phone and **Add to Home Screen**. It installs like an app and opens offline.

---

## Project structure

```
app/                       the PWA (React 19, TypeScript, Vite)
  src/
    main.tsx               providers, router (one lazy chunk per screen), sync bootstrap
    index.css              imports look/look.css, nothing else
    look/                  the v2 look: mockup CSS, palette engine, Giant, PosterCard, Stars,
                           toast, menus, motion (see app/src/look/README.md)
    db/                    Dexie (IndexedDB) schema and repos, the source of truth;
                           every synced write also adds an outbox row
    lib/                   TMDB client (through the proxy), dates, rating, routes, text, storage
    components/            app chrome: Layout, TabBar, Rail, Topbar, shortcuts, update prompt
    features/
      today/               Today: hero pick, tonight deck, this week, because you loved
      search/              the search overlay: ranking, chips, recent searches
      log/                 the log sheet overlay: pick, rate, TV units, edit mode
      detail/              film and show pages, seasons and episodes
      diary/               the diary calendar, swipe rows, filters
      shelf/               watched and want, posters and spines
      stats/               pure stats functions, the year card, the 9:16 share image
      discover/            Today's data hooks and watchlist actions
      data/                Letterboxd import/export, JSON backup, erase
      settings/            make it yours (pairs, volume, motion), about
      sync/                Supabase auth + the push/pull sync engine
      onboarding/          /welcome, the app icon
    screens/               thin route components
    settings/              the Settings type, applySettings, useSettings
  dev/tmdbProxy.ts         dev-server TMDB proxy (DNS-over-HTTPS, image cache)
  public/                  icons, favicon, the design mockups (not precached)
  CONTRACTS.md             the shared API every feature builds on
worker/                    Cloudflare Worker: the TMDB + image proxy (holds the key)
supabase/                  SQL migration + the setup guide
design-system/             DESIGN-LANGUAGE.md (the v1 spec) and the prototype
PLAN.md, PLAN-v2.md        the build plans this was made from
```

The rules the code keeps:

- **Dexie is the truth.** Screens read through `useLiveQuery` (local data) or TanStack Query (TMDB). Writes go through `src/db/*` repos, which add the outbox row in the same transaction. Nothing is ever hard-deleted; rows get `deletedAt`.
- **TMDB only through `src/lib/tmdb.ts`**, which only talks to the Worker.
- **Colours come from the palette engine.** Every surface uses `--paper --ink --pop --deep` (or a block's `--bg --fg`), which is why five pairs × calm and loud all just work.

---

## Known limits

- **Accession numbers are per device.** Two devices logging while both are offline can each hand out the same "No. 0414". Both entries survive the sync, since they have different ids; only the stamp number repeats. I'd rather keep the numbers you've already seen than renumber them behind your back.
- **The Letterboxd export skips TV** (Letterboxd has no TV), and leaves out entries that came *from* a Letterboxd import unless you switch that off, so you don't re-import your own history as duplicates.
- **The Year card's PNG** fetches a tiny Google Fonts subset at share time for lining numerals. Offline, the digits fall back to the default old-style figures.
- **Trakt, lists, social and push notifications** are out of scope for v1.
