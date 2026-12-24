/**
 * Love, Cinema API Worker: a tiny server that sits between the app and TMDB.
 *
 *   app  →  GET /tmdb/search/multi?query=ugetsu  →  this Worker
 *   Worker adds the secret TMDB key  →  api.themoviedb.org/3/search/multi?...
 *
 * The key lives only here (in .dev.vars locally, and as a Cloudflare secret
 * in production), so it never ships inside the app where anyone could copy it.
 * Images go through here too (GET /img/<size>/<file> → image.tmdb.org), because several
 * Indian ISPs block TMDB's domains outright. This Worker runs on Cloudflare's edge, so the
 * block never applies: the browser only ever talks to this origin.
 *
 * It also serves the built app itself (wrangler.toml [assets] → app/dist), so one deploy puts
 * the app and its proxy on one URL: pages are static files, and /api/* reaches this code.
 *
 * Film and show pages (/film/<id>, /show/<id>) come through here too, to carry link-preview tags: a shared link
 * shows the title, a line about it and its poster in WhatsApp, iMessage and the rest (titlePage below).
 */

export interface Env {
  /** The built app's files (wrangler.toml [assets] binding). */
  ASSETS: Fetcher
  /** Either TMDB's long "API Read Access Token" or the short "API Key". Both work. */
  TMDB_TOKEN: string
  /**
   * Optional, for the daily keep-awake ping (scheduled() below): the sync project's URL and its public
   * anon key, the same two values as the app's VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY. Set as
   * secrets (npx wrangler secret put SUPABASE_URL / SUPABASE_ANON_KEY). Without them the ping does nothing.
   */
  SUPABASE_URL?: string
  SUPABASE_ANON_KEY?: string
  /**
   * Comma-separated list of sites allowed to call this Worker from a browser,
   * e.g. "https://intertitle.pages.dev,https://*.intertitle.pages.dev".
   * A "*." entry matches any subdomain (Cloudflare Pages preview deploys).
   */
  ALLOWED_ORIGINS: string
  /**
   * "1" (the default in wrangler.toml): refuse /tmdb/* and /img/* requests whose Origin is
   * not on ALLOWED_ORIGINS, including requests with no Origin at all (curl,
   * scripts). Requests to localhost are always let through, because the Vite
   * dev proxy calls the local Worker without an Origin. "0" turns it off.
   */
  REQUIRE_ORIGIN?: string
  /** Upstream (cache-miss) requests per minute per IP before 429. Default 600. */
  RATE_LIMIT_PER_MIN?: string
  /** The same for images, counted separately: one screen can hold a hundred posters. Default 3000. */
  IMG_RATE_LIMIT_PER_MIN?: string
}

// Only read-only TMDB endpoints the app actually needs. Anything else is refused.
const ALLOWED_PATHS = /^\/(search|movie|tv|person|trending|discover|genre|configuration|collection|watch|find)\b/

const DAY = 60 * 60 * 24

// TMDB serves the same API on two hostnames; if the first is unreachable or failing, try the other.
const API_HOSTS = ['api.themoviedb.org', 'api.tmdb.org']
// Poster/backdrop/profile/logo sizes TMDB publishes, plus original. Anything else is refused.
const IMG_SIZES = /^(w45|w92|w154|w185|w300|w342|w500|w780|w1280|h632|original)$/
const IMG_FILE = /^\/[A-Za-z0-9_-]+\.(jpe?g|png|webp|svg)$/

/*
 * A best-effort rate limit: per Worker isolate, per client IP, counting only
 * cache misses (edge-cache hits cost TMDB nothing). Isolates are not shared
 * across Cloudflare's network, so this stops a runaway script, not a
 * determined attacker; for that, add a Cloudflare rate-limiting rule (see
 * README.md). Normal browsing stays well below it, but importing a large
 * Letterboxd export can reach it: the app then honours Retry-After (one shared
 * pause for every request) and retries, rather than treating a 429 as a failure.
 */
const WINDOW_MS = 60_000
const hits = new Map<string, { start: number; count: number }>()
function overLimit(ip: string, limit: number, now = Date.now()): number {
  if (hits.size > 5000) for (const [k, v] of hits) if (now - v.start > WINDOW_MS) hits.delete(k)
  const cur = hits.get(ip)
  if (!cur || now - cur.start > WINDOW_MS) {
    hits.set(ip, { start: now, count: 1 })
    return 0
  }
  cur.count++
  return cur.count > limit ? Math.ceil((cur.start + WINDOW_MS - now) / 1000) : 0
}

const isLocalHost = (host: string) => host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || host.endsWith('.localhost')

/**
 * Keep the sync project awake. Supabase pauses a free-plan project after about a week with no
 * activity, and a paused project refuses every sign-in and sync (a Cloudflare 526 page) until
 * someone restores it by hand. Once a day (wrangler.toml [triggers]) this asks the database for one
 * row of `entries` as the anonymous role. The anon role has no read grant on it (by design), so
 * Postgres answers "permission denied" (42501): an answer from the database itself, which counts as
 * activity. It reads nothing and writes nothing.
 */
export async function keepAwake(env: Pick<Env, 'SUPABASE_URL' | 'SUPABASE_ANON_KEY'>, fetcher: typeof fetch = fetch): Promise<{ ok: boolean; status: number; note: string }> {
  const base = (env.SUPABASE_URL ?? '').replace(/\/+$/, '')
  const key = env.SUPABASE_ANON_KEY ?? ''
  if (!base || !key) return { ok: false, status: 0, note: 'SUPABASE_URL or SUPABASE_ANON_KEY is not set' }
  try {
    const res = await fetcher(`${base}/rest/v1/entries?select=id&limit=1`, {
      headers: { apikey: key, Authorization: `Bearer ${key}`, Accept: 'application/json' },
    })
    if (res.ok) return { ok: true, status: res.status, note: 'awake' }
    // a paused project answers 526/540 with an HTML page; say so plainly in the log
    if (res.status === 526 || res.status === 540) return { ok: false, status: res.status, note: 'paused: restore it in the Supabase dashboard' }
    const body = (await res.json().catch(() => null)) as { code?: string } | null
    if (body?.code === '42501') return { ok: true, status: res.status, note: 'awake (anon has no read access, as intended)' }
    return { ok: false, status: res.status, note: `HTTP ${res.status}${body?.code ? ` (${body.code})` : ''}` }
  } catch (e) {
    return { ok: false, status: 0, note: `unreachable: ${(e as Error).message}` }
  }
}

export default {
  async scheduled(_event: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(
      keepAwake(env).then((r) => {
        const line = `keep-awake ping: ${r.note} (${r.status})`
        if (r.ok) console.log(line)
        else console.error(line)
      }),
    )
  },

  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url)
    // A film or show page: the app, plus that title's link-preview tags.
    const page = /^\/(film|show)\/(\d{1,9})\/?$/.exec(url.pathname)
    if (page && request.method === 'GET') return titlePage(request, url, env, ctx, page[1] === 'film' ? 'movie' : 'tv', page[2])
    if (url.pathname.startsWith('/film/') || url.pathname.startsWith('/show/')) return env.ASSETS.fetch(request)
    // Deployed together with the app (wrangler.toml [assets]), the app calls /api/tmdb/* and
    // /api/img/* on its own origin, exactly like the dev server. Strip the prefix; the bare
    // /tmdb, /img and /health routes keep working for a separately hosted app.
    if (url.pathname === '/api' || url.pathname.startsWith('/api/')) url.pathname = url.pathname.slice(4) || '/'
    const origin = request.headers.get('Origin') ?? ''
    const cors: Record<string, string> = originAllowed(origin, env.ALLOWED_ORIGINS ?? '')
      ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' }
      : {}
    // The app's own pages: browsers send no Origin on a same-origin GET, but do send
    // Sec-Fetch-Site (or an Origin equal to ours).
    const sameOrigin = request.headers.get('Sec-Fetch-Site') === 'same-origin' || origin === url.origin

    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: { ...cors, 'Access-Control-Allow-Methods': 'GET', 'Access-Control-Max-Age': '86400' } })
    }
    if (request.method !== 'GET') return json({ error: 'Only GET is allowed' }, 405, cors)

    if (url.pathname === '/health') {
      return json({ ok: true, tmdbKeySet: Boolean(env.TMDB_TOKEN), keepAwakeSet: Boolean(env.SUPABASE_URL && env.SUPABASE_ANON_KEY), routes: ['/tmdb/*', '/img/<size>/<file>'] }, 200, cors)
    }

    const ip = request.headers.get('CF-Connecting-IP') ?? 'local'

    // A title's poster for link previews. It only ever serves the poster of a real title, at one size.
    const poster = /^\/poster\/(movie|tv)\/(\d{1,9})$/.exec(url.pathname)
    if (poster) {
      if (env.REQUIRE_ORIGIN !== '0' && !sameOrigin && embeddedElsewhere(request, url.origin, env.ALLOWED_ORIGINS ?? '')) {
        return json({ error: 'Origin not allowed' }, 403, {})
      }
      const meta = await titleMeta(poster[1] as Kind, poster[2], env, ctx, ip)
      if (!meta?.poster) return json({ error: 'No poster' }, 404, {})
      return image(new URL(`/img/${PREVIEW_SIZE}${meta.poster}`, url), ctx, () => overLimit(`img ${ip}`, positive(env.IMG_RATE_LIMIT_PER_MIN, 3000)))
    }

    const known = env.REQUIRE_ORIGIN === '0' || Boolean(cors['Access-Control-Allow-Origin']) || sameOrigin || isLocalHost(url.hostname)

    if (url.pathname.startsWith('/img/')) {
      // A plain <img> sends no Origin, and older Safari no Sec-Fetch-Site: there the Referer says whose page it is.
      if (!known && !refererAllowed(request, url.origin, env.ALLOWED_ORIGINS ?? '')) return json({ error: 'Origin not allowed' }, 403, {})
      return image(url, ctx, () => overLimit(`img ${ip}`, positive(env.IMG_RATE_LIMIT_PER_MIN, 3000)))
    }

    if (!url.pathname.startsWith('/tmdb/')) return json({ error: 'Not found' }, 404, cors)
    // CORS only stops browsers; this stops scripts that call without an allowed Origin.
    if (!known) return json({ error: 'Origin not allowed' }, 403, cors)
    const tmdbPath = url.pathname.slice('/tmdb'.length)
    if (!ALLOWED_PATHS.test(tmdbPath)) return json({ error: 'Endpoint not allowed' }, 403, cors)
    if (!env.TMDB_TOKEN) return json({ error: 'TMDB_TOKEN is not set. Add it to worker/.dev.vars' }, 500, cors)

    // Serve from Cloudflare's edge cache when we can: faster, and fewer TMDB calls.
    const cache = caches.default
    const cacheKey = new Request(url.toString(), { method: 'GET' })
    const hit = await cache.match(cacheKey)
    if (hit) return withHeaders(hit, cors)

    const wait = overLimit(ip, positive(env.RATE_LIMIT_PER_MIN, 600))
    if (wait) return json({ error: 'Too many requests' }, 429, { ...cors, 'Retry-After': String(wait) })

    const res = await upstreamApi(tmdbPath, url.searchParams, env.TMDB_TOKEN)
    const body = await res.text()
    const out = new Response(body, {
      status: res.status,
      headers: {
        'Content-Type': 'application/json',
        // Search results change often; film details rarely.
        'Cache-Control': res.ok ? `public, max-age=${tmdbPath.startsWith('/search') ? 3600 : DAY}` : 'no-store',
      },
    })
    if (res.ok) ctx.waitUntil(cache.put(cacheKey, out.clone()))
    return withHeaders(out, cors)
  },
}

type Kind = 'movie' | 'tv'
type Meta = { title: string; year: string; overview: string; poster: string | null }
/** 500 × 750: big enough for a large preview, small enough for WhatsApp (it skips images over about 600 KB). */
const PREVIEW_SIZE = 'w500'

/** How long a link-preview crawler's page waits for TMDB before it goes out without the tags. */
const META_WAIT_MS = 3000

/**
 * A title's name, year, overview and poster path, for link previews. Edge-cached for a day, and an id TMDB doesn't
 * know for an hour, so a made-up id can't send every request on to TMDB. Null when TMDB doesn't know it, is slower
 * than `waitMs`, or this IP is over the rate limit: the page then opens without the tags. A slow answer is still
 * cached when it comes, so the next request has it. With `waitMs` 0 it only reads the cache.
 */
async function titleMeta(kind: Kind, id: string, env: Env, ctx: ExecutionContext, ip: string, waitMs = META_WAIT_MS): Promise<Meta | null> {
  if (!env.TMDB_TOKEN) return null
  const cacheKey = new Request(`https://meta.cache/${kind}/${id}`, { method: 'GET' })
  const hit = await caches.default.match(cacheKey)
  if (hit) {
    const cached = (await hit.json().catch(() => null)) as Meta | null
    return cached?.title ? cached : null // an empty title marks an id TMDB doesn't know
  }
  if (waitMs <= 0 || overLimit(ip, positive(env.RATE_LIMIT_PER_MIN, 600))) return null
  const store = (meta: Meta, maxAge: number) =>
    caches.default.put(cacheKey, new Response(JSON.stringify(meta), { headers: { 'Content-Type': 'application/json', 'Cache-Control': `public, max-age=${maxAge}` } }))
  const answer = upstreamApi(`/${kind}/${id}`, new URLSearchParams({ language: 'en-US' }), env.TMDB_TOKEN)
    .then(async (res): Promise<{ meta: Meta | null; saved: Promise<void> }> => {
      // Only a plain "not found" is worth remembering; a 5xx or 429 may be fine a minute later.
      if (res.status === 404) return { meta: null, saved: store(UNKNOWN, 60 * 60) }
      const meta = res.ok ? metaFrom(await res.json().catch(() => null)) : null
      return { meta, saved: meta ? store(meta, DAY) : Promise.resolve() }
    })
    .catch(() => ({ meta: null, saved: Promise.resolve() }))
  const first = await Promise.race([answer, new Promise<null>((done) => setTimeout(() => done(null), waitMs))])
  // Too slow for this request: let the answer land in the cache after the response has gone.
  ctx.waitUntil(answer.then((a) => a.saved).catch(() => {}))
  return first?.meta ?? null
}

const UNKNOWN: Meta = { title: '', year: '', overview: '', poster: null }

/** The preview fields from TMDB's /movie/<id> or /tv/<id> answer. Null when it has no name. */
export function metaFrom(d: unknown): Meta | null {
  const o = (d && typeof d === 'object' ? d : {}) as Record<string, unknown>
  const str = (v: unknown) => (typeof v === 'string' ? v : '')
  const meta: Meta = {
    title: (str(o.title) || str(o.name)).trim(),
    year: (str(o.release_date) || str(o.first_air_date)).slice(0, 4),
    overview: str(o.overview),
    poster: IMG_FILE.test(str(o.poster_path)) ? str(o.poster_path) : null,
  }
  return meta.title ? meta : null
}

// Link-preview crawlers that say who they are. iMessage's says "facebookexternalhit … Twitterbot"; Signal's "WhatsApp".
const PREVIEW_BOTS = /facebookexternalhit|facebot|twitterbot|whatsapp|slackbot|telegrambot|discordbot|linkedinbot|skypeuripreview|microsoftpreview|redditbot|pinterest|embedly|iframely|mastodon|bluesky|cardyb|vkshare|googlebot|bingbot|applebot|duckduckbot|yandex/i

/**
 * Is this page request likely a link-preview crawler, which needs the tags in the HTML? A person's browser opening
 * the link says so with Sec-Fetch-Dest: document, and the app draws the page itself, so it needn't wait on TMDB.
 * Anything else (a crawler we don't know, an old browser) gets the wait, so previews don't go missing.
 */
export function wantsPreview(headers: Headers): boolean {
  if (PREVIEW_BOTS.test(headers.get('User-Agent') ?? '')) return true
  return headers.get('Sec-Fetch-Dest') !== 'document'
}

/** "A family saga about…", cut at a word to about 200 characters. */
export function shortLine(text: string, max = 200): string {
  const t = text.replace(/\s+/g, ' ').trim()
  if (t.length <= max) return t
  const cut = t.slice(0, max)
  return `${cut.slice(0, cut.lastIndexOf(' ') > max / 2 ? cut.lastIndexOf(' ') : max).replace(/[\s,;:.-]+$/, '')}…`
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** The preview tags for a title, as HTML for the page's <head>. */
export function previewTags(kind: Kind, id: string, meta: Meta, origin: string, path: string): string {
  const name = `${meta.title}${meta.year ? ` (${meta.year})` : ''}`
  const og: [string, string][] = [
    ['og:site_name', 'Love, Cinema'],
    ['og:type', kind === 'movie' ? 'video.movie' : 'video.tv_show'],
    ['og:title', name],
    ['og:url', origin + path],
  ]
  if (meta.overview) og.push(['og:description', shortLine(meta.overview)])
  if (meta.poster) {
    og.push(['og:image', `${origin}/poster/${kind}/${id}`], ['og:image:type', 'image/jpeg'], ['og:image:width', '500'], ['og:image:height', '750'], ['og:image:alt', `Poster for ${name}`])
  }
  const tags = og.map(([p, c]) => `<meta property="${p}" content="${esc(c)}" />`)
  tags.push(`<meta name="twitter:card" content="${meta.poster ? 'summary_large_image' : 'summary'}" />`)
  return `\n    ${tags.join('\n    ')}\n  `
}

/**
 * The app's page with this title's name, line and poster in its head. If TMDB can't say, the plain page. Only
 * crawlers wait for TMDB; a person gets the page at once, with the tags only if they're already cached.
 */
async function titlePage(request: Request, url: URL, env: Env, ctx: ExecutionContext, kind: Kind, id: string): Promise<Response> {
  const ip = request.headers.get('CF-Connecting-IP') ?? 'local'
  const waitMs = wantsPreview(request.headers) ? META_WAIT_MS : 0
  const [app, meta] = await Promise.all([env.ASSETS.fetch(new Request(new URL('/', url), { headers: { Accept: 'text/html' } })), titleMeta(kind, id, env, ctx, ip, waitMs).catch(() => null)])
  if (!meta || !app.ok || !(app.headers.get('Content-Type') ?? '').includes('text/html')) return app
  const name = `${meta.title}${meta.year ? ` (${meta.year})` : ''}`
  const out = new HTMLRewriter()
    .on('title', { element: (e) => void e.setInnerContent(`${name} · Love, Cinema`) })
    .on('meta[name="description"]', { element: (e) => void (meta.overview && e.setAttribute('content', shortLine(meta.overview))) })
    .on('head', { element: (e) => void e.append(previewTags(kind, id, meta, url.origin, url.pathname), { html: true }) })
    .transform(app)
  const res = new Response(out.body, out)
  res.headers.delete('ETag') // this page differs from the plain one the tag names
  res.headers.delete('Content-Length')
  return res
}

/** GET the TMDB API, trying each hostname in turn on a network error or a 5xx. */
async function upstreamApi(path: string, params: URLSearchParams, token: string): Promise<Response> {
  const headers: Record<string, string> = { Accept: 'application/json' }
  // The Read Access Token is a long JWT (starts "eyJ"); the short API key goes in the URL instead.
  if (token.startsWith('eyJ')) headers.Authorization = `Bearer ${token}`
  let last: Response | null = null
  for (const host of API_HOSTS) {
    const upstream = new URL(`https://${host}/3${path}`)
    params.forEach((v, k) => upstream.searchParams.set(k, v))
    if (!token.startsWith('eyJ')) upstream.searchParams.set('api_key', token)
    try {
      const res = await fetch(upstream, { headers })
      if (res.status < 500) return res
      last = res
    } catch {
      // unreachable host: try the next one
    }
  }
  return last ?? new Response(JSON.stringify({ error: 'TMDB is unreachable' }), { status: 502 })
}

/**
 * GET /img/<size>/<file>: a poster, backdrop or profile picture from image.tmdb.org, cached at the
 * edge for 30 days. The caller has checked that the request comes from the app; Allow-Origin is * because the app
 * draws posters on a canvas (the year card's share image). `limit` runs only on a cache miss: seconds to wait, or 0.
 */
async function image(url: URL, ctx: ExecutionContext, limit: () => number): Promise<Response> {
  const rest = url.pathname.slice('/img/'.length)
  const slash = rest.indexOf('/')
  const size = slash > 0 ? rest.slice(0, slash) : ''
  const file = slash > 0 ? rest.slice(slash) : ''
  const open = { 'Access-Control-Allow-Origin': '*' }
  if (!IMG_SIZES.test(size) || !IMG_FILE.test(file)) return json({ error: 'Bad image path' }, 400, open)
  const cache = caches.default
  const cacheKey = new Request(`https://img.cache${url.pathname}`, { method: 'GET' })
  const hit = await cache.match(cacheKey)
  if (hit) return hit
  const wait = limit()
  if (wait) return json({ error: 'Too many requests' }, 429, { ...open, 'Retry-After': String(wait) })
  let res: Response
  try {
    res = await fetch(`https://image.tmdb.org/t/p/${size}${file}`, { cf: { cacheEverything: true, cacheTtl: 30 * DAY } } as RequestInit)
  } catch {
    return json({ error: 'Image host unreachable' }, 502, open)
  }
  if (!res.ok) return new Response(null, { status: res.status, headers: open })
  const out = new Response(res.body, {
    status: 200,
    headers: {
      'Content-Type': res.headers.get('Content-Type') ?? 'image/jpeg',
      'Cache-Control': `public, max-age=${365 * DAY}, immutable`,
      ...open,
    },
  })
  ctx.waitUntil(cache.put(cacheKey, out.clone()))
  return out
}

/**
 * Is this poster request an <img> on some other website? Chat apps fetch the poster with no Referer and no
 * Sec-Fetch-Site, so they pass. A browser loading it inside someone else's page sends a Referer, or with a
 * no-referrer policy at least Sec-Fetch-Site: cross-site, and every such view would be a Worker request we pay for.
 */
export function embeddedElsewhere(request: Request, self: string, list: string): boolean {
  const site = request.headers.get('Sec-Fetch-Site')
  const fromBrowserPage = request.headers.has('Referer') || site === 'cross-site' || site === 'same-site'
  return fromBrowserPage && !refererAllowed(request, self, list)
}

/** Does the Referer name a page of this site, or of one on ALLOWED_ORIGINS? */
export function refererAllowed(request: Request, self: string, list: string): boolean {
  try {
    const from = new URL(request.headers.get('Referer') ?? '').origin
    return from === self || originAllowed(from, list)
  } catch {
    return false // none, or not a URL
  }
}

const positive = (v: string | undefined, fallback: number) => (Number(v) > 0 ? Number(v) : fallback)

/** Exact match, or a "scheme://*.domain" entry matching any subdomain of domain. */
export function originAllowed(origin: string, list: string): boolean {
  if (!origin) return false
  return list
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean)
    .some((entry) => {
      const star = entry.indexOf('://*.')
      if (star < 0) return entry === origin
      const scheme = entry.slice(0, star + 3) // "https://"
      const domain = entry.slice(star + 4) // ".example.com"
      if (!origin.startsWith(scheme) || !origin.endsWith(domain)) return false
      const sub = origin.slice(scheme.length, origin.length - domain.length)
      return sub.length > 0 && !/[/:]/.test(sub)
    })
}

function json(data: unknown, status: number, extra: Record<string, string>) {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', ...extra } })
}

function withHeaders(res: Response, extra: Record<string, string>) {
  const r = new Response(res.body, res)
  Object.entries(extra).forEach(([k, v]) => r.headers.set(k, v))
  return r
}
