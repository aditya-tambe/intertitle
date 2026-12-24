# Love, Cinema

**A film journal, printed for one.**

I wanted Letterboxd without the feed. No followers, no likes from strangers, no review that's really written for an audience. Just a private archive of what I watched: when, how much I liked it, and what I thought, kept like a library keeps its books. Every film you log gets an accession number and a stamp. *Accessioned · No. 0413.* That's the whole idea.

So this is opinionated on purpose:

- **Logging is two taps.** Search, tap a star. It's saved before you've thought about it. Undo is right there for five seconds. Everything else (date, rewatch, tags, review) is optional and can wait.
- **Local-first, for real.** Your archive lives in your browser's IndexedDB. It works on a plane, in a basement cinema or with sync switched off forever. A server is a convenience, never a requirement.
- **Films and TV.** Shows, seasons and single episodes, with "Continue watching" picking up where you left off.
- **It looks like a printed thing**, not an app template. Five two-ink pairs (matinee, night bus, technicolor, last reel, drive-in), two volumes (calm, the default, and loud), and film pages that can print in their poster's own pair. The mockups in `app/public/mockups` (`e-app` loud, `f-calm` calm) are the law the code follows.
- **Your data is yours.** Import your whole Letterboxd history, export back to Letterboxd CSV whenever you like, or download a full JSON backup.
- **No social features. No ads. No tracking.** The only outside calls are TMDB (film data, via a tiny proxy you own), Google Fonts, and Supabase if you switch sync on.

What's in v1: the Log sheet, Diary, Shelf (posters or book spines), film and show pages with where-to-watch, Watchlist with "Spin the reel", Today ("Tonight", continue watching, suggestions from what you loved, because-you-liked), Stats, a Year card that exports a 1080×1920 "Programme" PNG, Letterboxd import/export, settings ("Make it yours", account, data, about), a six-step welcome, optional sync with sign-in (username + password, Google, Apple behind a flag), and an installable offline PWA.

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
| **Cloudflare Workers** | No, but it's the easy way to host | Puts the app and the proxy on the internet | below |

### 1. TMDB

Follow [worker/README.md](worker/README.md): get the key, put it in `worker/.dev.vars` for local use, and later in Cloudflare as a secret. The key never goes into the app or any `.env` file in `app/`.

### 2. Supabase (optional sync)

Without it, the app works on a single device, and that's a perfectly good way to use it. Settings → Account then says *"Sync isn't set up on this copy"* and lists the steps. Nothing errors.

With it, you sign in on each device and your archive follows you. [supabase/README.md](supabase/README.md) walks through it for someone who has never used Supabase:

1. create the project
2. run `supabase/migrations/0001_init.sql` in the SQL editor
3. turn off **Confirm email** (username accounts use a synthetic email, so they can't confirm)
4. optionally enable Google (an OAuth client in Google Cloud, with Supabase's callback URL)
5. set the Site URL and redirect URLs (`http://localhost:5174/**` and your deployed URL)
6. copy the Project URL and anon key into `app/.env.local` (below)
7. set up [backups](supabase/README.md#backups), since the free plan has none


```bash
cd app
cp .env.example .env.local
# VITE_SUPABASE_URL=https://<project>.supabase.co
# VITE_SUPABASE_ANON_KEY=eyJ...
```

Restart `npm run dev` and open **Settings → Account**: you'll see sign-in instead of the setup steps. **Sign in with Apple** needs a paid Apple Developer account, so it's hidden unless `VITE_AUTH_APPLE=1` (guide, step 7).

How sync works, briefly: every change is written locally first along with an "outbox" row. Every 60 seconds (and on start, on reconnect and 2 s after a change) the app pushes the outbox and pulls whatever changed on the server. Conflicts resolve last-write-wins per entry. Deletes are soft (tombstones), so they sync too. Signing out asks whether to keep this device's copy or erase it.

### 3. Deploy: one Worker serves the app and the proxy

You need a free Cloudflare account. One Worker serves the built app (static files from `app/dist`) and the TMDB proxy under `/api`, on one URL. The app calls `/api/tmdb/*` and `/api/img/*` on its own origin, exactly as it does in development, so there's no `VITE_API_URL` and no CORS to set up.

```bash
cd worker
npx wrangler login                     # once: opens the browser to authorise
npx wrangler secret put TMDB_TOKEN     # once: paste your TMDB token
npm run deploy                         # builds ../app, then deploys
```

It prints your URL, `https://intertitle.<you>.workers.dev`. Run `npm run deploy` again after every change. Deep links such as `/film/603` work because unknown paths fall back to `index.html` (`not_found_handling` in `wrangler.toml`).

**Sync in production.** `VITE_*` values are baked in at build time, so put `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `app/.env.local` (git-ignored; used by `npm run dev` and by builds) before `npm run deploy`. Then add the deployed URL to Supabase → Authentication → URL Configuration (Site URL, plus `https://intertitle.<you>.workers.dev/**` under redirect URLs), and to the Google OAuth client's authorised origins.

**Hosting the app somewhere else?** Set `VITE_API_URL` to the Worker's URL when building, and add the app's origin to `ALLOWED_ORIGINS` in `worker/wrangler.toml` ([more](worker/README.md#allowed_origins-in-production)).

Open the site on your phone and **Add to Home Screen**. It installs like an app and opens offline.


