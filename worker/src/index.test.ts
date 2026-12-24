import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import worker, { embeddedElsewhere, keepAwake, metaFrom, originAllowed, previewTags, refererAllowed, shortLine, wantsPreview, type Env } from './index'

// The Worker runs on Cloudflare, so the tests stand in for the three runtime pieces it touches outside plain
// fetch/Request/Response: the edge cache, TMDB (global fetch) and HTMLRewriter.

const SITE = 'https://lovecinema.example'
const LIST = 'https://app.example, https://*.app.example/'
const INDEX = '<!doctype html><html><head><title>Love, Cinema</title><meta name="description" content="a film diary" /></head><body></body></html>'

const MATRIX = { title: 'The Matrix', release_date: '1999-03-31', overview: 'A hacker learns the truth.', poster_path: '/matrix.jpg' }

let store: Map<string, Response>
let tmdbCalls: string[]
let slowTmdb: Promise<void> | null
let pending: Promise<unknown>[]

const ctx = { waitUntil: (p: Promise<unknown>) => void pending.push(p), passThroughOnException: () => {} } as unknown as ExecutionContext
const env: Env = {
  ASSETS: { fetch: async () => new Response(INDEX, { headers: { 'Content-Type': 'text/html; charset=utf-8', ETag: '"plain"' } }) } as unknown as Fetcher,
  TMDB_TOKEN: 'eyJ-test-token',
  ALLOWED_ORIGINS: LIST,
  REQUIRE_ORIGIN: '1',
}

/** A stand-in for HTMLRewriter covering the three handlers titlePage uses, escaping the way the real one does. */
class FakeRewriter {
  private ops: ((html: string) => string)[] = []
  on(_selector: string, handlers: { element: (e: unknown) => void }) {
    this.ops.push((html) => {
      let out = html
      const text = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      handlers.element({
        setInnerContent: (c: string) => void (out = out.replace(/<title>[\s\S]*?<\/title>/, `<title>${text(c)}</title>`)),
        setAttribute: (_n: string, v: string) => void (out = out.replace(/(<meta name="description" content=")[^"]*"/, `$1${text(v).replace(/"/g, '&quot;')}"`)),
        append: (c: string) => void (out = out.replace('</head>', `${c}</head>`)),
      })
      return out
    })
    return this
  }
  transform(res: Response) {
    const html = res.text().then((t) => this.ops.reduce((h, op) => op(h), t))
    const body = new ReadableStream({ async start(c) { c.enqueue(new TextEncoder().encode(await html)); c.close() } })
    return new Response(body, res)
  }
}

beforeEach(() => {
  store = new Map()
  tmdbCalls = []
  slowTmdb = null
  pending = []
  vi.stubGlobal('caches', {
    default: {
      match: async (req: Request) => store.get(req.url)?.clone(),
      put: async (req: Request, res: Response) => void store.set(req.url, res.clone()),
    },
  })
  vi.stubGlobal('HTMLRewriter', FakeRewriter)
  vi.stubGlobal('fetch', async (input: RequestInfo | URL) => {
    const u = new URL(input instanceof Request ? input.url : String(input))
    if (u.hostname === 'image.tmdb.org') return new Response(new Uint8Array([0xff, 0xd8]), { headers: { 'Content-Type': 'image/jpeg' } })
    tmdbCalls.push(u.pathname)
    if (slowTmdb) await slowTmdb
    if (u.pathname === '/3/movie/603') return Response.json(MATRIX)
    if (u.pathname === '/3/tv/1399') return Response.json({ name: 'Game of "Thrones" </title>', first_air_date: '2011-04-17', overview: 'Kings & <queens>.', poster_path: '/got.jpg' })
    if (u.pathname === '/3/movie/500') return new Response('{}', { status: 503 })
    return new Response('{"status_code":34}', { status: 404 })
  })
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const get = (path: string, headers: Record<string, string> = {}) => worker.fetch(new Request(SITE + path, { headers }), env, ctx)
const settle = () => Promise.all(pending)
const BROWSER = { 'User-Agent': 'Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 Safari/604.1', 'Sec-Fetch-Dest': 'document', 'Sec-Fetch-Mode': 'navigate' }

describe('originAllowed', () => {
  it('matches exact entries, ignoring spaces and trailing slashes in the list', () => {
    expect(originAllowed('https://app.example', LIST)).toBe(true)
    expect(originAllowed('https://app.example', 'https://app.example/')).toBe(true)
  })
  it('lets "*." entries match any subdomain, but not the bare domain', () => {
    expect(originAllowed('https://3f2a1c.app.example', LIST)).toBe(true)
    expect(originAllowed('https://a.b.app.example', LIST)).toBe(true)
    expect(originAllowed('https://app.example', 'https://*.app.example')).toBe(false)
  })
  it('refuses look-alikes, other schemes and other ports', () => {
    expect(originAllowed('https://evilapp.example', LIST)).toBe(false)
    expect(originAllowed('https://app.example.evil.example', LIST)).toBe(false)
    expect(originAllowed('http://app.example', LIST)).toBe(false)
    expect(originAllowed('http://3f2a1c.app.example', LIST)).toBe(false)
    expect(originAllowed('https://x.app.example:8443', LIST)).toBe(false)
    expect(originAllowed('https://evil.example/.app.example', LIST)).toBe(false)
    expect(originAllowed('http://localhost:5175', 'http://localhost:5174')).toBe(false)
  })
  it('refuses a missing or "null" origin, and a bare "*" entry allows nothing', () => {
    expect(originAllowed('', LIST)).toBe(false)
    expect(originAllowed('null', LIST)).toBe(false)
    expect(originAllowed('https://anyone.example', '*')).toBe(false)
    expect(originAllowed('https://anyone.example', '')).toBe(false)
  })
})

describe('refererAllowed', () => {
  const from = (referer?: string) => new Request(SITE + '/img/w92/a.jpg', { headers: referer === undefined ? {} : { Referer: referer } })
  it('accepts a page of this site or of a listed one', () => {
    expect(refererAllowed(from(`${SITE}/diary`), SITE, LIST)).toBe(true)
    expect(refererAllowed(from('https://app.example/film/603'), SITE, LIST)).toBe(true)
    expect(refererAllowed(from('https://pr-12.app.example/'), SITE, LIST)).toBe(true)
  })
  it('refuses other sites, look-alikes, and a missing or garbage Referer', () => {
    expect(refererAllowed(from('https://some-other-site.example/page'), SITE, LIST)).toBe(false)
    expect(refererAllowed(from('https://evilapp.example/'), SITE, LIST)).toBe(false)
    expect(refererAllowed(from(), SITE, LIST)).toBe(false)
    expect(refererAllowed(from('not a url'), SITE, LIST)).toBe(false)
  })
})

describe('embeddedElsewhere', () => {
  const req = (headers: Record<string, string>) => new Request(SITE + '/poster/movie/603', { headers })
  it('lets chat apps through: they send no Referer and no Sec-Fetch-Site', () => {
    expect(embeddedElsewhere(req({ 'User-Agent': 'WhatsApp/2.23' }), SITE, LIST)).toBe(false)
  })
  it('lets the app itself through', () => {
    expect(embeddedElsewhere(req({ Referer: `${SITE}/film/603`, 'Sec-Fetch-Site': 'same-origin' }), SITE, LIST)).toBe(false)
    expect(embeddedElsewhere(req({ Referer: 'https://app.example/', 'Sec-Fetch-Site': 'cross-site' }), SITE, LIST)).toBe(false)
  })
  it('catches an <img> on another site, with or without a Referer', () => {
    expect(embeddedElsewhere(req({ Referer: 'https://some-other-site.example/page' }), SITE, LIST)).toBe(true)
    expect(embeddedElsewhere(req({ 'Sec-Fetch-Site': 'cross-site' }), SITE, LIST)).toBe(true)
  })
})

describe('shortLine', () => {
  it('leaves a short line alone, tidying its spaces', () => {
    expect(shortLine('  A hacker\n learns   the truth. ')).toBe('A hacker learns the truth.')
  })
  it('cuts a long line at a word, without trailing punctuation', () => {
    const line = shortLine('word, '.repeat(60))
    expect(line.length).toBeLessThanOrEqual(201)
    expect(line).toMatch(/word…$/)
  })
  it('cuts hard when there is no space to cut at', () => {
    expect(shortLine('x'.repeat(300))).toBe(`${'x'.repeat(200)}…`)
  })
})

describe('previewTags', () => {
  it('escapes TMDB text so it cannot break out of the attribute or the head', () => {
    const html = previewTags('movie', '1', { title: 'He said "hi" </title><script>', year: '2001', overview: 'Tom & Jerry <3', poster: '/p.jpg' }, SITE, '/film/1')
    expect(html).toContain('content="He said &quot;hi&quot; &lt;/title&gt;&lt;script&gt; (2001)"')
    expect(html).toContain('content="Tom &amp; Jerry &lt;3"')
    expect(html).not.toMatch(/<\/title>|<script/)
  })
  it('points og:image at the poster route and asks for a large card', () => {
    const html = previewTags('movie', '603', { title: 'The Matrix', year: '1999', overview: '', poster: '/matrix.jpg' }, SITE, '/film/603')
    expect(html).toContain(`<meta property="og:image" content="${SITE}/poster/movie/603" />`)
    expect(html).toContain(`<meta property="og:url" content="${SITE}/film/603" />`)
    expect(html).toContain('content="video.movie"')
    expect(html).toContain('content="summary_large_image"')
    expect(html).not.toContain('og:description')
  })
  it('without a poster: no image tags and a small card', () => {
    const html = previewTags('tv', '9', { title: 'Show', year: '', overview: 'Line.', poster: null }, SITE, '/show/9')
    expect(html).not.toContain('og:image')
    expect(html).toContain('content="summary"')
    expect(html).toContain('content="video.tv_show"')
    expect(html).toContain('<meta property="og:title" content="Show" />')
  })
})

describe('metaFrom', () => {
  it('reads a film and a show', () => {
    expect(metaFrom(MATRIX)).toEqual({ title: 'The Matrix', year: '1999', overview: 'A hacker learns the truth.', poster: '/matrix.jpg' })
    expect(metaFrom({ name: 'Severance', first_air_date: '2022-02-18' })).toEqual({ title: 'Severance', year: '2022', overview: '', poster: null })
  })
  it('drops a poster path that is not a plain TMDB file name', () => {
    expect(metaFrom({ ...MATRIX, poster_path: '/../secret.jpg' })?.poster).toBeNull()
    expect(metaFrom({ ...MATRIX, poster_path: 'https://evil.example/x.jpg' })?.poster).toBeNull()
  })
  it('is null without a name', () => {
    expect(metaFrom({ overview: 'x' })).toBeNull()
    expect(metaFrom({ title: '   ' })).toBeNull()
    expect(metaFrom(null)).toBeNull()
  })
})

describe('wantsPreview', () => {
  const h = (init: Record<string, string>) => new Headers(init)
  it('is true for chat crawlers, even ones that look like browsers', () => {
    expect(wantsPreview(h({ 'User-Agent': 'WhatsApp/2.24.1 A' }))).toBe(true)
    expect(wantsPreview(h({ 'User-Agent': 'Mozilla/5.0 (Macintosh) AppleWebKit (KHTML, like Gecko) facebookexternalhit/1.1 Facebot Twitterbot/1.0', 'Sec-Fetch-Dest': 'document' }))).toBe(true)
    expect(wantsPreview(h({ 'User-Agent': 'Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)' }))).toBe(true)
  })
  it('is false for a browser opening the link, and true for anything it cannot place', () => {
    expect(wantsPreview(h(BROWSER))).toBe(false)
    expect(wantsPreview(h({ 'User-Agent': 'curl/8.4' }))).toBe(true)
    expect(wantsPreview(h({}))).toBe(true)
  })
})

describe('keepAwake', () => {
  const answer = (res: Response) => (async () => res) as unknown as typeof fetch
  it('does nothing without both secrets', async () => {
    expect(await keepAwake({ SUPABASE_URL: 'https://x.supabase.co' }, answer(new Response('')))).toMatchObject({ ok: false, status: 0 })
  })
  it('counts "permission denied" as awake, and says plainly when the project is paused', async () => {
    const env = { SUPABASE_URL: 'https://x.supabase.co/', SUPABASE_ANON_KEY: 'anon' }
    expect(await keepAwake(env, answer(Response.json({ code: '42501' }, { status: 401 })))).toMatchObject({ ok: true, status: 401 })
    expect(await keepAwake(env, answer(new Response('<html>', { status: 526 })))).toMatchObject({ ok: false, note: expect.stringContaining('paused') })
    expect(await keepAwake(env, answer(Response.json([])))).toMatchObject({ ok: true, note: 'awake' })
  })
})

describe('routes', () => {
  it('answers /health and refuses anything but GET', async () => {
    expect(await (await get('/api/health')).json()).toMatchObject({ ok: true, tmdbKeySet: true })
    expect((await worker.fetch(new Request(SITE + '/api/tmdb/movie/603', { method: 'POST' }), env, ctx)).status).toBe(405)
  })

  it('/tmdb: refuses scripts and other sites, serves the app, and caches', async () => {
    expect((await get('/api/tmdb/movie/603')).status).toBe(403)
    expect((await get('/api/tmdb/movie/603', { Origin: 'https://evilapp.example' })).status).toBe(403)
    expect((await get('/api/tmdb/account/1', { 'Sec-Fetch-Site': 'same-origin' })).status).toBe(403)
    const res = await get('/api/tmdb/movie/603', { Origin: 'https://app.example' })
    expect(res.status).toBe(200)
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('https://app.example')
    await settle()
    expect(await (await get('/api/tmdb/movie/603', { 'Sec-Fetch-Site': 'same-origin' })).json()).toMatchObject({ title: 'The Matrix' })
    expect(tmdbCalls).toEqual(['/3/movie/603'])
  })

  it('/img: refuses other sites and odd paths, serves the app', async () => {
    expect((await get('/api/img/w342/a.jpg', { Referer: 'https://some-other-site.example/' })).status).toBe(403)
    expect((await get('/api/img/w343/a.jpg', { 'Sec-Fetch-Site': 'same-origin' })).status).toBe(400)
    expect((await get('/api/img/w342/a%2F..%2Fb.jpg', { 'Sec-Fetch-Site': 'same-origin' })).status).toBe(400)
    const res = await get('/api/img/w342/a.jpg', { Referer: `${SITE}/diary` })
    expect(res.status).toBe(200)
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*')
  })

  it('/poster: serves chat apps, refuses other websites before asking TMDB', async () => {
    expect((await get('/poster/movie/603', { Referer: 'https://some-other-site.example/page', 'Sec-Fetch-Site': 'cross-site' })).status).toBe(403)
    expect((await get('/poster/movie/603', { 'Sec-Fetch-Site': 'cross-site' })).status).toBe(403)
    expect(tmdbCalls).toEqual([])
    const res = await get('/poster/movie/603', { 'User-Agent': 'WhatsApp/2.24' })
    expect(res.status).toBe(200)
    expect(res.headers.get('Content-Type')).toBe('image/jpeg')
    expect((await get('/poster/movie/603', { Referer: `${SITE}/film/603`, 'Sec-Fetch-Site': 'same-origin' })).status).toBe(200)
  })

  it('/poster: remembers an id TMDB does not know, but not a TMDB outage', async () => {
    expect((await get('/poster/movie/999999991')).status).toBe(404)
    await settle()
    expect((await get('/poster/movie/999999991')).status).toBe(404)
    expect(tmdbCalls).toEqual(['/3/movie/999999991'])
    expect(store.get('https://meta.cache/movie/999999991')?.headers.get('Cache-Control')).toBe('public, max-age=3600')

    await get('/poster/movie/500')
    await settle()
    await get('/poster/movie/500')
    // two requests, each trying both API hosts: nothing was cached
    expect(tmdbCalls.filter((p) => p === '/3/movie/500')).toHaveLength(4)
  })

  it('film page for a crawler: title, line and poster in the head, escaped', async () => {
    const res = await get('/show/1399', { 'User-Agent': 'TelegramBot (like TwitterBot)' })
    const html = await res.text()
    expect(res.headers.get('ETag')).toBeNull()
    expect(html).toContain('<title>Game of "Thrones" &lt;/title&gt; (2011) · Love, Cinema</title>')
    expect(html).toContain('<meta name="description" content="Kings &amp; &lt;queens&gt;."')
    expect(html).toContain(`<meta property="og:image" content="${SITE}/poster/tv/1399" />`)
    expect(html).toContain('content="Game of &quot;Thrones&quot; &lt;/title&gt; (2011)"')
  })

  it('film page for a person: the plain page at once, no TMDB call; the tags once a crawler has cached them', async () => {
    const plain = await (await get('/film/603', BROWSER)).text()
    expect(plain).toBe(INDEX)
    expect(tmdbCalls).toEqual([])
    await get('/film/603', { 'User-Agent': 'WhatsApp/2.24' })
    await settle()
    expect(await (await get('/film/603', BROWSER)).text()).toContain('og:title')
    expect(tmdbCalls).toEqual(['/3/movie/603'])
  })

  it('film page when TMDB is slow: the plain page after 3 s, and the late answer is kept for next time', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] })
    let release = () => {}
    slowTmdb = new Promise<void>((done) => (release = done))
    const first = get('/film/603', { 'User-Agent': 'Slackbot-LinkExpanding 1.0' })
    await vi.advanceTimersByTimeAsync(3000)
    expect(await (await first).text()).toBe(INDEX)
    release()
    await settle()
    const again = await (await get('/film/603', { 'User-Agent': 'Slackbot-LinkExpanding 1.0' })).text()
    expect(again).toContain('<title>The Matrix (1999) · Love, Cinema</title>')
    expect(tmdbCalls).toEqual(['/3/movie/603'])
  })

  it('other /film paths fall through to the app', async () => {
    expect(await (await get('/film/abc')).text()).toBe(INDEX)
  })
})
