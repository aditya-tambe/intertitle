/**
 * Dev-server TMDB proxy (a Vite plugin). Serves, on the app's own origin:
 *
 *   GET /api/tmdb/<v3 path>?…   → api.themoviedb.org/3/…  (fallback host: api.tmdb.org)
 *   GET /api/img/<size>/<file>  → image.tmdb.org/t/p/<size>/<file>
 *
 * Why it exists: several Indian ISPs block TMDB by poisoning DNS (themoviedb.org resolves to a
 * sinkhole). The browser never talks to TMDB at all, and this proxy resolves TMDB's hosts over
 * DNS-over-HTTPS (Cloudflare 1.1.1.1, then Google 8.8.8.8) instead of the ISP's resolver, then
 * connects to the real address with the right TLS name. So `npm run dev` works with no VPN, also
 * for a phone on the same Wi-Fi.
 *
 * In production the same two routes are served by the Cloudflare Worker (worker/src/index.ts),
 * which runs outside India and needs none of this.
 *
 * The TMDB key stays on the server: it comes from $TMDB_TOKEN, or worker/.dev.vars (the Worker's
 * local secrets file), and is never sent to the browser.
 *
 * Escape hatch: if an ISP ever blocks by IP or TLS name too, deploy the Worker and set
 * INTERTITLE_API_URL=https://intertitle-api.<you>.workers.dev; this proxy then forwards there.
 */
import type { Plugin, Connect } from 'vite'
import type { IncomingMessage, ServerResponse } from 'node:http'
import https from 'node:https'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import type { LookupFunction } from 'node:net'

const API_HOSTS = ['api.themoviedb.org', 'api.tmdb.org']
const IMG_HOST = 'image.tmdb.org'
const ALLOWED_PATHS = /^\/(search|movie|tv|person|trending|discover|genre|configuration|collection|watch|find)\b/
const IMG_SIZES = /^(w45|w92|w154|w185|w300|w342|w500|w780|w1280|h632|original)$/
const IMG_FILE = /^\/[A-Za-z0-9_-]+\.(jpe?g|png|webp|svg)$/
const DAY = 86_400

/* ---------------- key ---------------- */
function readToken(): string {
  if (process.env.TMDB_TOKEN) return process.env.TMDB_TOKEN.trim()
  try {
    const file = fileURLToPath(new URL('../../worker/.dev.vars', import.meta.url))
    const line = readFileSync(file, 'utf8').split(/\r?\n/).find((l) => /^\s*TMDB_TOKEN\s*=/.test(l))
    return line ? line.replace(/^\s*TMDB_TOKEN\s*=\s*/, '').replace(/^["']|["']$/g, '').trim() : ''
  } catch {
    return ''
  }
}

/* ---------------- DNS over HTTPS ---------------- */
const dnsCache = new Map<string, { ip: string; until: number }>()
const DOH = [
  (name: string) => `https://1.1.1.1/dns-query?name=${name}&type=A`,
  (name: string) => `https://8.8.8.8/resolve?name=${name}&type=A`,
]

async function resolve(host: string): Promise<string> {
  const hit = dnsCache.get(host)
  if (hit && hit.until > Date.now()) return hit.ip
  for (const url of DOH) {
    try {
      const res = await fetch(url(host), { headers: { accept: 'application/dns-json' }, signal: AbortSignal.timeout(4000) })
      const body = (await res.json()) as { Answer?: { type: number; data: string; TTL: number }[] }
      const a = body.Answer?.filter((r) => r.type === 1) ?? []
      if (a.length) {
        const pick = a[Math.floor(Math.random() * a.length)]
        dnsCache.set(host, { ip: pick.data, until: Date.now() + Math.max(60, pick.TTL) * 1000 })
        return pick.data
      }
    } catch {
      // try the next resolver
    }
  }
  throw new Error(`could not resolve ${host} over DNS-over-HTTPS`)
}

const dohLookup: LookupFunction = (hostname, options, callback) => {
  resolve(hostname).then(
    (ip) => {
      if (options.all) (callback as unknown as (e: null, a: { address: string; family: number }[]) => void)(null, [{ address: ip, family: 4 }])
      else callback(null, ip, 4)
    },
    (err: Error) => callback(Object.assign(err, { code: 'ENOTFOUND' }) as NodeJS.ErrnoException, '', 4),
  )
}

const agent = new https.Agent({ keepAlive: true, maxSockets: 16, lookup: dohLookup })

interface Upstream { status: number; type: string; body: Buffer }

function get(url: string, headers: Record<string, string> = {}): Promise<Upstream> {
  return new Promise((ok, fail) => {
    const req = https.get(url, { agent, headers: { 'User-Agent': 'intertitle-dev-proxy', ...headers }, timeout: 12_000 }, (res) => {
      const chunks: Buffer[] = []
      res.on('data', (c: Buffer) => chunks.push(c))
      res.on('end', () => ok({ status: res.statusCode ?? 502, type: String(res.headers['content-type'] ?? ''), body: Buffer.concat(chunks) }))
      res.on('error', fail)
    })
    req.on('timeout', () => req.destroy(new Error('timeout')))
    req.on('error', fail)
  })
}

/* ---------------- tiny LRU cache ---------------- */
class Lru {
  private map = new Map<string, { v: Upstream; until: number }>()
  private bytes = 0
  private readonly budget: number
  constructor(budget: number) { this.budget = budget }
  get(k: string): Upstream | undefined {
    const e = this.map.get(k)
    if (!e) return undefined
    if (e.until < Date.now()) { this.drop(k); return undefined }
    this.map.delete(k); this.map.set(k, e)
    return e.v
  }
  set(k: string, v: Upstream, ttlS: number) {
    this.drop(k)
    this.map.set(k, { v, until: Date.now() + ttlS * 1000 })
    this.bytes += v.body.length
    for (const key of this.map.keys()) { if (this.bytes <= this.budget) break; this.drop(key) }
  }
  private drop(k: string) { const e = this.map.get(k); if (e) { this.bytes -= e.v.body.length; this.map.delete(k) } }
}
const apiCache = new Lru(40 * 1024 * 1024)
const imgCache = new Lru(200 * 1024 * 1024)

/* ---------------- handlers ---------------- */
function send(res: ServerResponse, status: number, type: string, body: Buffer | string, extra: Record<string, string> = {}) {
  res.writeHead(status, { 'Content-Type': type, ...extra })
  res.end(body)
}
const json = (res: ServerResponse, status: number, data: unknown) => send(res, status, 'application/json', JSON.stringify(data), { 'Cache-Control': 'no-store' })

async function api(path: string, search: URLSearchParams, res: ServerResponse) {
  if (!ALLOWED_PATHS.test(path)) return json(res, 403, { error: 'Endpoint not allowed' })
  const token = readToken()
  if (!token) return json(res, 500, { error: 'TMDB_TOKEN is not set. Add it to worker/.dev.vars' })
  const key = path + '?' + search.toString()
  const hit = apiCache.get(key)
  if (hit) return send(res, hit.status, 'application/json', hit.body, { 'X-Proxy-Cache': 'hit' })
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (token.startsWith('eyJ')) headers.Authorization = `Bearer ${token}`
  let last: Upstream | null = null
  for (const host of API_HOSTS) {
    const u = new URL(`https://${host}/3${path}`)
    search.forEach((v, k) => u.searchParams.set(k, v))
    if (!token.startsWith('eyJ')) u.searchParams.set('api_key', token)
    try {
      const r = await get(u.toString(), headers)
      if (r.status < 500) {
        if (r.status === 200) apiCache.set(key, r, path.startsWith('/search') ? 3600 : DAY)
        return send(res, r.status, 'application/json', r.body, { 'X-Proxy-Upstream': host })
      }
      last = r
    } catch {
      // unreachable: try the next host
    }
  }
  if (last) return send(res, last.status, 'application/json', last.body)
  return json(res, 502, { error: 'TMDB is unreachable from this machine' })
}

async function img(rest: string, res: ServerResponse) {
  const slash = rest.indexOf('/')
  const size = slash > 0 ? rest.slice(0, slash) : ''
  const file = slash > 0 ? rest.slice(slash) : ''
  const open = { 'Access-Control-Allow-Origin': '*' }
  if (!IMG_SIZES.test(size) || !IMG_FILE.test(file)) return send(res, 400, 'application/json', '{"error":"Bad image path"}', open)
  const key = size + file
  const cached = imgCache.get(key)
  const headers = { ...open, 'Cache-Control': `public, max-age=${365 * DAY}, immutable` }
  if (cached) return send(res, 200, cached.type, cached.body, headers)
  try {
    const r = await get(`https://${IMG_HOST}/t/p/${size}${file}`)
    if (r.status !== 200) return send(res, r.status, 'text/plain', '', open)
    imgCache.set(key, r, 30 * DAY)
    return send(res, 200, r.type || 'image/jpeg', r.body, headers)
  } catch {
    return send(res, 502, 'text/plain', 'image host unreachable', open)
  }
}

/** Forward to a deployed Worker (INTERTITLE_API_URL), which fetches TMDB from outside the country. */
async function forward(base: string, path: string, res: ServerResponse) {
  try {
    const r = await fetch(base.replace(/\/+$/, '') + path, { headers: { Origin: 'http://localhost:5174' }, signal: AbortSignal.timeout(15_000) })
    const body = Buffer.from(await r.arrayBuffer())
    const extra: Record<string, string> = {}
    const cc = r.headers.get('cache-control'); if (cc) extra['Cache-Control'] = cc
    const ao = r.headers.get('access-control-allow-origin'); if (ao) extra['Access-Control-Allow-Origin'] = ao
    send(res, r.status, r.headers.get('content-type') ?? 'application/octet-stream', body, extra)
  } catch {
    json(res, 502, { error: 'INTERTITLE_API_URL is unreachable' })
  }
}

function middleware(): Connect.NextHandleFunction {
  return (req: IncomingMessage, res: ServerResponse, next) => {
    const url = new URL(req.url ?? '/', 'http://x')
    const p = url.pathname
    if (req.method !== 'GET' && req.method !== 'HEAD') return next()
    const remote = process.env.INTERTITLE_API_URL
    if (p === '/health') return json(res, 200, { ok: true, tmdbKeySet: Boolean(readToken()), via: remote || 'doh' })
    if (p.startsWith('/tmdb/')) {
      if (remote) return void forward(remote, p + url.search, res)
      return void api(p.slice('/tmdb'.length), url.searchParams, res)
    }
    if (p.startsWith('/img/')) {
      if (remote) return void forward(remote, p, res)
      return void img(p.slice('/img/'.length), res)
    }
    return next()
  }
}

export function tmdbProxy(): Plugin {
  return {
    name: 'intertitle-tmdb-proxy',
    configureServer(server) { server.middlewares.use('/api', middleware()) },
    configurePreviewServer(server) { server.middlewares.use('/api', middleware()) },
  }
}
