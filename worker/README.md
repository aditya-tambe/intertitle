# intertitle: the Worker that serves the app and the TMDB proxy

A Cloudflare Worker of about a hundred lines, and the only server the app has. It exists for two reasons: **the TMDB key must never ship inside the app**, and **several Indian ISPs block TMDB's domains** (DNS sinkhole), so the browser must never talk to TMDB directly. The Worker runs on Cloudflare's edge, outside that block. Anything inside a web app can be read by anyone who opens DevTools. So the app asks this Worker, and the Worker adds the key and asks TMDB.

```
app  ──GET /tmdb/search/multi?query=ugetsu──▶  Worker  ──+ key──▶  api.themoviedb.org/3/search/multi
```

What it does:

- **Read-only, allow-listed.** It answers only `GET /tmdb/<path>` for the TMDB sections the app uses (`search`, `movie`, `tv`, `person`, `trending`, `discover`, `genre`, `configuration`, `collection`, `watch`, `find`). Anything else gets `403`.
- **Edge-caches** successful responses: search for an hour, everything else for a day. Repeat lookups are fast and don't count against TMDB.
- **CORS** only for the sites listed in `ALLOWED_ORIGINS`, and with `REQUIRE_ORIGIN = "1"` (the default) every `/tmdb/*` request from anywhere else, including scripts with no `Origin` header, gets `403`. Requests to `localhost` always pass, so local dev just works.
- **A best-effort rate limit:** `RATE_LIMIT_PER_MIN` (default 600) cache misses per minute per IP, then `429` with `Retry-After`. Images have their own count, `IMG_RATE_LIMIT_PER_MIN` (default 3000). Both are per Worker instance, and a refused request still counts toward Cloudflare's daily allowance, so for real protection also add a rule in the Cloudflare dashboard (your domain → Security → WAF → Rate limiting rules) on `/api/`. That needs your own domain; a workers.dev address can't have one.
- **Two API hosts.** It tries `api.themoviedb.org`, and on a network error or a 5xx retries once on `api.tmdb.org` (TMDB serves the same API on both).
- **Images too:** `GET /img/<size>/<file>` (for example `/img/w342/zaZFMNxJST0TtPd68yF7fNt1he8.jpg`) fetches from `image.tmdb.org`, edge-caches it for 30 days, refuses other websites the same way (by `Origin`, `Sec-Fetch-Site` or `Referer`) and sends `Access-Control-Allow-Origin: *` (the year card draws posters on a canvas). Sizes are allow-listed; file names must look like TMDB's.
- **Link previews for film and show pages.** `/film/<id>` and `/show/<id>` come through the Worker (`run_worker_first`), which serves the app's page with that title's name, year, a line from TMDB's overview and its poster in Open Graph tags, so a shared link shows them in WhatsApp, iMessage, Telegram and the rest. The poster is `GET /poster/<movie|tv>/<id>`: chat apps fetch it with no `Origin` or `Referer` and get it, but a browser showing it on some other website (a foreign `Referer`, or `Sec-Fetch-Site: cross-site`) gets `403`, and it only serves the poster of a real title at one size (`w500`). Lookups are edge-cached for a day (an id TMDB doesn't know, for an hour) and count toward the rate limit. Only crawlers wait for TMDB, up to 3 seconds; a person opening the link gets the page at once, with the tags if they're already cached. If TMDB is slower than that or doesn't know the title, the plain page goes out, so the page never breaks, and a late answer is still cached for the next request.
- **`GET /health`** returns `{ ok: true, tmdbKeySet: true|false, routes }`, so you can check the key is wired up without exposing it.

---

## Get a TMDB key (5 minutes, free)

1. Make an account at <https://www.themoviedb.org/signup>.
2. Go to **Settings → API** (<https://www.themoviedb.org/settings/api>) and request a **Developer** key. The form asks what the app is for; "a personal film journal" is fine.
3. Copy the **API Read Access Token**, the long one that starts with `eyJ`. The short "API Key" works too.

Keep it like a password. It goes in exactly two places: `worker/.dev.vars` on your machine, and Cloudflare's secret store in production.

---

## Run it locally

From this folder (`worker/`):

```bash
npm install
cp .dev.vars.example .dev.vars      # Windows PowerShell: Copy-Item .dev.vars.example .dev.vars
# open .dev.vars and paste your token after TMDB_TOKEN=
npm run dev                         # wrangler dev on http://localhost:8787
```

Check it:

- <http://localhost:8787/health> should say `"tmdbKeySet": true`.
- <http://localhost:8787/tmdb/search/multi?query=ugetsu> should return JSON with Ugetsu in it.

You usually don't need to run this locally. The app's dev server (`npm run dev` in `app/`, port 5174) has its own copy of the proxy (`app/dev/tmdbProxy.ts`): it reads the same `.dev.vars`, and resolves TMDB over DNS-over-HTTPS, so it works in India with no VPN. A Worker running on your own machine would hit the ISP block. To test this Worker locally anyway, run it and start the app with `DEV_USE_WORKER=1 npm run dev`.

`.dev.vars` is git-ignored. Never commit it, paste it into an issue or put it in the app's `.env` files.

---

## Deploy it

You need a free Cloudflare account (<https://dash.cloudflare.com/sign-up>). This one Worker serves the built app from `../app/dist` **and** the proxy under `/api` (see `[assets]` in `wrangler.toml`), so the app and its proxy share one URL.

```bash
npx wrangler login                  # opens the browser once to connect wrangler to your account
npx wrangler secret put TMDB_TOKEN  # paste the token when asked; it's stored encrypted, never in a file
npm run deploy                      # builds ../app, then deploys; prints https://intertitle.<your-subdomain>.workers.dev
```

Check it: open `https://intertitle.<your-subdomain>.workers.dev/api/health`. It should say `"tmdbKeySet":true`.

You only need `wrangler secret put` again if you change the key. Every code change: `npm run deploy`.

The app's own pages call `/api/*` on the same origin, so they need no `ALLOWED_ORIGINS` entry: the Worker recognises them by the browser's `Sec-Fetch-Site: same-origin` header. The list below matters only if you host the app somewhere else (then build it with `VITE_API_URL=https://intertitle.<your-subdomain>.workers.dev`).

---

## Keeping the sync project awake

Supabase pauses a free-plan project after about a week with no traffic. A paused project answers every sign-in and sync with a Cloudflare **526** page until someone clicks **Restore project** in the Supabase dashboard. The app copes: sign-in says it couldn't reach the sync server, and sync shows "Sync paused" while logs wait on the phone. To stop the pause from happening, the Worker pings the database once a day at 04:17 UTC (`[triggers]` in `wrangler.toml`, `keepAwake()` in `src/index.ts`). It asks for one row of `entries` as the anonymous role. Postgres refuses ("permission denied", since anon has no read grant), and that answer from the database counts as activity. The ping reads nothing and writes nothing.

It needs the same two values the app uses, set once as secrets:

```
npx wrangler secret put SUPABASE_URL        # = VITE_SUPABASE_URL
npx wrangler secret put SUPABASE_ANON_KEY   # = VITE_SUPABASE_ANON_KEY
```

`/api/health` shows `"keepAwakeSet": true` once both are there. Each run logs `keep-awake ping: awake` (or `paused`) to the Worker's logs.

## `ALLOWED_ORIGINS` in production

Browsers only let a site read the Worker's responses if the Worker says that site is allowed. The list lives in `wrangler.toml` under `[vars]`:

```toml
[vars]
ALLOWED_ORIGINS = "http://localhost:5174,https://intertitle.pages.dev,https://*.intertitle.pages.dev"
```

Rules:

- **Origins only:** scheme + host (+ port). `https://intertitle.pages.dev` is right; `https://intertitle.pages.dev/` and `https://intertitle.pages.dev/diary` are wrong.
- **`*.` matches any subdomain**, which is how Cloudflare Pages preview deploys (`https://3f2a1c.intertitle.pages.dev`) get in. It doesn't match the bare domain, so list that separately.
- **Your own domain?** Add it too: `https://films.example.com`.
- **Never a bare `*`.** Anyone could then use your TMDB quota from their own site.
- `http://localhost:5174` is only needed if you point a local app straight at the deployed Worker. It does no harm to keep.

After editing, run `npx wrangler deploy`. You can also edit it in the dashboard (Workers & Pages → intertitle → Settings → Variables), but the next deploy overwrites that with `wrangler.toml`, so keep the file as the source of truth.

---

## Troubleshooting

| You see | Fix |
|---|---|
| `TMDB_TOKEN is not set` (500) | Locally: `.dev.vars` is missing or the line is empty; restart `npm run dev`. Production: `npx wrangler secret put TMDB_TOKEN`. |
| `401` from TMDB | The token was pasted wrong (spaces, quotes, cut short). Paste it again. |
| `Endpoint not allowed` (403) | The app asked for a TMDB section outside the allow-list. Add it to `ALLOWED_PATHS` in `src/index.ts` only if it's read-only. |
| The app works locally but not when deployed, and the console says "CORS" | The deployed app's origin isn't in `ALLOWED_ORIGINS`, or `VITE_API_URL` is wrong or has a trailing `/tmdb`. |
| Search says you're offline when you're not | `VITE_API_URL` points at the wrong place. Open `<VITE_API_URL>/health` in a tab. |

Type-check: `npx tsc` (no output means clean). Tests: `npm test` (vitest, in `src/index.test.ts`: the origin and Referer checks, the preview tags and the routes, with the edge cache, TMDB and HTMLRewriter stood in). CI runs both.
