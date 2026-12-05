# intertitle-api: the TMDB proxy Worker

A Cloudflare Worker of about a hundred lines, and the only server Intertitle has. It exists for two reasons: **the TMDB key must never ship inside the app**, and **several Indian ISPs block TMDB's domains** (DNS sinkhole), so the browser must never talk to TMDB directly. The Worker runs on Cloudflare's edge, outside that block. Anything inside a web app can be read by anyone who opens DevTools. So the app asks this Worker, and the Worker adds the key and asks TMDB.

```
app  ──GET /tmdb/search/multi?query=ugetsu──▶  Worker  ──+ key──▶  api.themoviedb.org/3/search/multi
```

What it does:

- **Read-only, allow-listed.** It answers only `GET /tmdb/<path>` for the TMDB sections the app uses (`search`, `movie`, `tv`, `person`, `trending`, `discover`, `genre`, `configuration`, `collection`, `watch`, `find`). Anything else gets `403`.
- **Edge-caches** successful responses: search for an hour, everything else for a day. Repeat lookups are fast and don't count against TMDB.
- **CORS** only for the sites listed in `ALLOWED_ORIGINS`, and with `REQUIRE_ORIGIN = "1"` (the default) every `/tmdb/*` request from anywhere else, including scripts with no `Origin` header, gets `403`. Requests to `localhost` always pass, so local dev just works.
- **A best-effort rate limit:** `RATE_LIMIT_PER_MIN` (default 600) cache misses per minute per IP, then `429` with `Retry-After`. It is per Worker instance, so for real protection also add a rule in the Cloudflare dashboard (your domain → Security → WAF → Rate limiting rules) on `/tmdb/`.
- **Two API hosts.** It tries `api.themoviedb.org`, and on a network error or a 5xx retries once on `api.tmdb.org` (TMDB serves the same API on both).
- **Images too:** `GET /img/<size>/<file>` (for example `/img/w342/zaZFMNxJST0TtPd68yF7fNt1he8.jpg`) fetches from `image.tmdb.org`, edge-caches it for 30 days and sends `Access-Control-Allow-Origin: *` (the year card draws posters on a canvas). Sizes are allow-listed; file names must look like TMDB's.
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

You need a free Cloudflare account (<https://dash.cloudflare.com/sign-up>).

```bash
npx wrangler login                  # opens the browser once to connect wrangler to your account
npx wrangler secret put TMDB_TOKEN  # paste the token when asked; it's stored encrypted, never in a file
npx wrangler deploy                 # prints your URL: https://intertitle-api.<your-subdomain>.workers.dev
```

Then:

1. **Check it:** open `https://intertitle-api.<your-subdomain>.workers.dev/health`.
2. **Point the app at it:** set `VITE_API_URL=https://intertitle-api.<your-subdomain>.workers.dev` with no trailing slash and no `/tmdb`. Put it in Cloudflare Pages → your project → Settings → Variables (and in `app/.env.local` if you build locally for production). Vite bakes it in at build time, so redeploy the app after changing it.
3. **Allow the app's origin** (next section), then `npx wrangler deploy` again.

You only need `wrangler secret put` again if you change the key. Code changes need only `npx wrangler deploy`.

---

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

After editing, run `npx wrangler deploy`. You can also edit it in the dashboard (Workers & Pages → intertitle-api → Settings → Variables), but the next deploy overwrites that with `wrangler.toml`, so keep the file as the source of truth.

---

## Troubleshooting

| You see | Fix |
|---|---|
| `TMDB_TOKEN is not set` (500) | Locally: `.dev.vars` is missing or the line is empty; restart `npm run dev`. Production: `npx wrangler secret put TMDB_TOKEN`. |
| `401` from TMDB | The token was pasted wrong (spaces, quotes, cut short). Paste it again. |
| `Endpoint not allowed` (403) | The app asked for a TMDB section outside the allow-list. Add it to `ALLOWED_PATHS` in `src/index.ts` only if it's read-only. |
| The app works locally but not when deployed, and the console says "CORS" | The deployed app's origin isn't in `ALLOWED_ORIGINS`, or `VITE_API_URL` is wrong or has a trailing `/tmdb`. |
| Search says you're offline when you're not | `VITE_API_URL` points at the wrong place. Open `<VITE_API_URL>/health` in a tab. |

Type-check: `npx tsc` (no output means clean).
