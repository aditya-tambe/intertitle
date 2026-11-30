/**
 * Intertitle API Worker: a tiny server that sits between the app and TMDB.
 *
 *   app  →  GET /tmdb/search/multi?query=ugetsu  →  this Worker
 *   Worker adds the secret TMDB key  →  api.themoviedb.org/3/search/multi?...
 *
 * The key lives only here (in .dev.vars locally, and as a Cloudflare secret
 * in production), so it never ships inside the app where anyone could copy it.
 * Poster images don't need a key: the app loads them straight from image.tmdb.org.
 */

export interface Env {
  /** Either TMDB's long "API Read Access Token" or the short "API Key". Both work. */
  TMDB_TOKEN: string
  /**
   * Comma-separated list of sites allowed to call this Worker from a browser,
   * e.g. "https://intertitle.pages.dev,https://*.intertitle.pages.dev".
   * A "*." entry matches any subdomain (Cloudflare Pages preview deploys).
   */
  ALLOWED_ORIGINS: string
  /**
   * "1" (the default in wrangler.toml): refuse /tmdb/* requests whose Origin is
   * not on ALLOWED_ORIGINS, including requests with no Origin at all (curl,
   * scripts). Requests to localhost are always let through, because the Vite
   * dev proxy calls the local Worker without an Origin. "0" turns it off.
   */
  REQUIRE_ORIGIN?: string
  /** Upstream (cache-miss) requests per minute per IP before 429. Default 600. */
  RATE_LIMIT_PER_MIN?: string
}

// Only read-only TMDB endpoints the app actually needs. Anything else is refused.
const ALLOWED_PATHS = /^\/(search|movie|tv|person|trending|discover|genre|configuration|collection|watch|find)\b/

const DAY = 60 * 60 * 24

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

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url)
    const origin = request.headers.get('Origin') ?? ''
    const cors: Record<string, string> = originAllowed(origin, env.ALLOWED_ORIGINS ?? '')
      ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' }
      : {}

    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: { ...cors, 'Access-Control-Allow-Methods': 'GET', 'Access-Control-Max-Age': '86400' } })
    }
    if (request.method !== 'GET') return json({ error: 'Only GET is allowed' }, 405, cors)

    if (url.pathname === '/health') {
      return json({ ok: true, tmdbKeySet: Boolean(env.TMDB_TOKEN) }, 200, cors)
    }

    if (!url.pathname.startsWith('/tmdb/')) return json({ error: 'Not found' }, 404, cors)
    // CORS only stops browsers; this stops scripts that call without an allowed Origin.
    if (env.REQUIRE_ORIGIN !== '0' && !cors['Access-Control-Allow-Origin'] && !isLocalHost(url.hostname)) {
      return json({ error: 'Origin not allowed' }, 403, cors)
    }
    const tmdbPath = url.pathname.slice('/tmdb'.length)
    if (!ALLOWED_PATHS.test(tmdbPath)) return json({ error: 'Endpoint not allowed' }, 403, cors)
    if (!env.TMDB_TOKEN) return json({ error: 'TMDB_TOKEN is not set. Add it to worker/.dev.vars' }, 500, cors)

    // Serve from Cloudflare's edge cache when we can: faster, and fewer TMDB calls.
    const cache = caches.default
    const cacheKey = new Request(url.toString(), { method: 'GET' })
    const hit = await cache.match(cacheKey)
    if (hit) return withHeaders(hit, cors)

    const limit = Number(env.RATE_LIMIT_PER_MIN) > 0 ? Number(env.RATE_LIMIT_PER_MIN) : 600
    const wait = overLimit(request.headers.get('CF-Connecting-IP') ?? 'local', limit)
    if (wait) return json({ error: 'Too many requests' }, 429, { ...cors, 'Retry-After': String(wait) })

    const upstream = new URL(`https://api.themoviedb.org/3${tmdbPath}`)
    url.searchParams.forEach((v, k) => upstream.searchParams.set(k, v))
    const headers: Record<string, string> = { Accept: 'application/json' }
    // The Read Access Token is a long JWT (starts "eyJ"); the short API key goes in the URL instead.
    if (env.TMDB_TOKEN.startsWith('eyJ')) headers.Authorization = `Bearer ${env.TMDB_TOKEN}`
    else upstream.searchParams.set('api_key', env.TMDB_TOKEN)

    const res = await fetch(upstream, { headers })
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

/** Exact match, or a "scheme://*.domain" entry matching any subdomain of domain. */
function originAllowed(origin: string, list: string): boolean {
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
