/**
 * Auth (Supabase, PLAN §3.3). Sync and auth are OPTIONAL at runtime: with
 * either env var missing, nothing here touches the network and the app is
 * 100% local. The Supabase client is created lazily (and code-split) on the
 * first call that needs it.
 *
 * Methods: Google (OAuth), username + password (synthetic email, see
 * username.ts), Apple (OAuth, only when VITE_AUTH_APPLE=1).
 */
import type { AuthError, Session, SupabaseClient, User } from '@supabase/supabase-js'
import { eraseLocalData } from '../../db/backup'
import { deleteMeta, getMeta, pullCursorKey, setMeta } from '../../db/meta'
import { setOutboxEnabled } from '../../db/outbox'
import { holdForOwner, META_FOREIGN_ROWS } from './owners'
import { paths } from '../../lib/routes'
import { getRuntime, setRuntime, type AuthMethod, type SyncUser } from './store'
import { emailToUsername, normaliseUsername, passwordError, usernameError, usernameToEmail } from './username'

/** true when both VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are set. */
export function isSyncConfigured(): boolean {
  return !!import.meta.env.VITE_SUPABASE_URL && !!import.meta.env.VITE_SUPABASE_ANON_KEY
}

/** "Sign in with Apple" renders only when VITE_AUTH_APPLE=1. */
export function isAppleEnabled(): boolean {
  return import.meta.env.VITE_AUTH_APPLE === '1'
}

/** Meta key: the account this device last synced with (first-sign-in detection). */
export const META_SYNC_USER = 'sync.userId'
/**
 * The account whose rows this device holds. Unlike sync.userId it survives a
 * "Keep here" sign-out, so a different account signing in next does not get
 * the previous person's diary uploaded into it (engine prepareForUser).
 */
export const META_LOCAL_OWNER = 'sync.localOwner'
/**
 * Set when someone signs out here. Signing out is a choice, so the first-run gate doesn't ask for an account again.
 * The `onboarding.` prefix keeps it through an erase (db/backup.ts PREFERENCE_META).
 */
export const META_SIGNED_OUT = 'onboarding.signedOut'
const SYNC_META = [META_SYNC_USER, 'sync.lastPulledAt', pullCursorKey('entries'), pullCursorKey('watchlist'), 'sync.lastSyncedAt', 'sync.mergeOnPull']

/* ---------- Client ------------------------------------------------------------ */

let clientPromise: Promise<SupabaseClient | null> | null = null

/** The Supabase client, or null when sync isn't configured. Created once, on demand. */
export function getSupabase(): Promise<SupabaseClient | null> {
  if (!isSyncConfigured()) return Promise.resolve(null)
  clientPromise ??= import('@supabase/supabase-js')
    .then(({ createClient }) =>
      createClient(import.meta.env.VITE_SUPABASE_URL!, import.meta.env.VITE_SUPABASE_ANON_KEY!, {
        auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'intertitle-auth' },
      }),
    )
    .catch(() => {
      clientPromise = null // offline before the chunk was cached: try again later
      return null
    })
  return clientPromise
}

/* ---------- Session -> SyncUser ------------------------------------------------- */

export function toSyncUser(user: User): SyncUser {
  const provider = String(user.app_metadata?.provider ?? 'email')
  const fromEmail = emailToUsername(user.email)
  const metaName = typeof user.user_metadata?.username === 'string' ? (user.user_metadata.username as string) : null
  const method: AuthMethod = provider === 'google' ? 'google' : provider === 'apple' ? 'apple' : fromEmail ? 'username' : 'email'
  return { id: user.id, email: fromEmail ? null : (user.email ?? null), username: fromEmail ?? metaName, method }
}

function applySession(session: Session | null) {
  const cur = getRuntime().user
  const next = session?.user ? toSyncUser(session.user) : null
  if (cur?.id === next?.id && cur?.username === next?.username && cur?.email === next?.email) {
    setRuntime({ authReady: true })
    return
  }
  setRuntime({ authReady: true, user: next })
}

/** Pull `error_description` out of an OAuth redirect URL, and clean the URL. */
function takeUrlAuthError(): string | null {
  if (typeof window === 'undefined') return null
  const url = new URL(window.location.href)
  const hash = new URLSearchParams(url.hash.replace(/^#/, ''))
  const desc = url.searchParams.get('error_description') ?? hash.get('error_description')
  const code = url.searchParams.get('error') ?? hash.get('error')
  if (!desc && !code) return null
  for (const k of ['error', 'error_code', 'error_description']) url.searchParams.delete(k)
  if (hash.has('error')) url.hash = ''
  window.history.replaceState(window.history.state, '', url.toString())
  return friendlyAuthError(desc ?? code ?? '')
}

let authInit: Promise<() => void> | null = null

/**
 * Read the stored session (finishing an OAuth redirect if there is one) and
 * keep the runtime store in step with auth changes. Idempotent. Resolves to
 * an unsubscribe function.
 */
export function initAuth(): Promise<() => void> {
  if (!isSyncConfigured()) {
    setRuntime({ configured: false, authReady: true })
    return Promise.resolve(() => {})
  }
  setRuntime({ configured: true })
  authInit ??= (async () => {
    const urlError = takeUrlAuthError()
    if (urlError) setRuntime({ authError: urlError })
    const client = await getSupabase()
    if (!client) {
      setRuntime({ authReady: true })
      authInit = null
      return () => {}
    }
    // Never await Supabase calls inside this callback (supabase-js deadlock note).
    const { data } = client.auth.onAuthStateChange((_event, session) => applySession(session))
    try {
      const { data: s } = await client.auth.getSession()
      applySession(s.session)
    } catch {
      setRuntime({ authReady: true })
    }
    return () => data.subscription.unsubscribe()
  })()
  return authInit
}

/* ---------- Errors ------------------------------------------------------------- */

/** Supabase auth error -> one plain sentence for the Account screen. */
export function friendlyAuthError(e: unknown): string {
  const err = e as Partial<AuthError> & { message?: string; code?: string; status?: number }
  const msg = String(err?.message ?? e ?? '')
  const code = String(err?.code ?? '')
  if (code === 'invalid_credentials' || /invalid login credentials/i.test(msg)) return "That username and password don't match."
  if (code === 'user_already_exists' || code === 'email_exists' || /already registered|already exists/i.test(msg)) return 'That username is taken.'
  if (code === 'email_not_confirmed' || /email not confirmed/i.test(msg))
    return 'This Supabase project still asks accounts to confirm an email. Turn off "Confirm email" (see supabase/README.md).'
  if (code === 'weak_password' || /password should be/i.test(msg)) return 'That password is too weak. Try a longer one.'
  if (code === 'over_request_rate_limit' || code === 'over_email_send_rate_limit' || err?.status === 429) return 'Too many tries. Wait a minute and try again.'
  if (code === 'signup_disabled' || /signups not allowed/i.test(msg)) return 'New accounts are turned off on this Supabase project.'
  if (/provider is not enabled|unsupported provider/i.test(msg)) return 'That sign-in method isn’t enabled on this Supabase project yet.'
  if (/failed to fetch|network|load failed/i.test(msg) || err?.status === 0)
    return typeof navigator !== 'undefined' && !navigator.onLine ? "You're offline. Try again when you're back online." : "Couldn't reach the sync server. Try again in a moment."
  return msg ? msg.replace(/\.?$/, '.') : 'Something went wrong. Try again.'
}

async function requireClient(): Promise<SupabaseClient> {
  const c = await getSupabase()
  if (!c) throw new Error(isSyncConfigured() ? "Couldn't load sign-in. Check your connection." : "Sync isn't set up on this copy.")
  return c
}

/* ---------- Sign in / up ------------------------------------------------------- */

/** Where the provider sends the browser back to: an in-app path (default settings → account). */
function redirectTo(path: string = paths.account): string {
  const safe = path.startsWith('/') && !path.startsWith('//') ? path : paths.account
  return `${window.location.origin}${safe}`
}

async function signInWithProvider(provider: 'google' | 'apple', returnTo?: string): Promise<void> {
  const client = await requireClient()
  setRuntime({ authError: null })
  const { error } = await client.auth.signInWithOAuth({ provider, options: { redirectTo: redirectTo(returnTo) } })
  if (error) throw new Error(friendlyAuthError(error))
  // The browser now leaves for the provider; we come back to returnTo (default /settings/account).
}

/** Google sign-in. returnTo: the in-app path to come back to (onboarding passes its account step). */
export function signInWithGoogle(returnTo?: string): Promise<void> {
  return signInWithProvider('google', returnTo)
}

export function signInWithApple(): Promise<void> {
  if (!isAppleEnabled()) return Promise.reject(new Error('Sign in with Apple is not enabled.'))
  return signInWithProvider('apple')
}

/** Thrown for a field-level problem, so the form can put the message under the field. */
export class FieldError extends Error {
  field: 'username' | 'password'
  constructor(field: 'username' | 'password', message: string) {
    super(message)
    this.field = field
  }
}

function check(username: string, password: string) {
  const u = usernameError(username)
  if (u) throw new FieldError('username', u)
  const p = passwordError(password)
  if (p) throw new FieldError('password', p)
}

/**
 * Create a username account: signs up with the synthetic email, then writes
 * the profile row. Needs "Confirm email" OFF in Supabase (README).
 */
export async function signUpWithUsername(username: string, password: string): Promise<void> {
  check(username, password)
  const client = await requireClient()
  const name = normaliseUsername(username)
  const { data, error } = await client.auth.signUp({ email: usernameToEmail(name), password, options: { data: { username: name } } })
  if (error) {
    const msg = friendlyAuthError(error)
    throw msg === 'That username is taken.' ? new FieldError('username', msg) : new Error(msg)
  }
  // With "Confirm email" on, Supabase returns a user but no session (and an
  // empty identities list when the address already exists).
  if (data.user && data.user.identities && data.user.identities.length === 0) throw new FieldError('username', 'That username is taken.')
  if (!data.session) throw new Error(friendlyAuthError({ code: 'email_not_confirmed' }))
  if (data.user) {
    // Best effort: the account works without its profile row.
    try {
      await client.from('profiles').upsert({ id: data.user.id, username: name }, { onConflict: 'id' })
    } catch {
      /* ignore: the profile is cosmetic */
    }
  }
}

/** Sign in with a username: maps it to the same synthetic email. */
export async function signInWithUsername(username: string, password: string): Promise<void> {
  const u = usernameError(username)
  if (u) throw new FieldError('username', u)
  if (!password) throw new FieldError('password', 'Enter your password.')
  const client = await requireClient()
  const { error } = await client.auth.signInWithPassword({ email: usernameToEmail(username), password })
  if (error) throw new Error(friendlyAuthError(error))
}

/* ---------- Sign out ----------------------------------------------------------- */

/**
 * Sign out of THIS device only; other devices stay signed in. Local data stays unless `erase` (then entries, watchlist, media
 * cache and outbox are wiped on THIS device only; the account keeps them).
 * The device forgets its sync cursor, so the next sign-in pushes and pulls fresh.
 */
export async function signOut(opts: { erase?: boolean } = {}): Promise<void> {
  // first: the gate watches these keys, and sync.userId goes away below
  await setMeta(META_SIGNED_OUT, true)
  const client = await getSupabase()
  // 'local' forgets the session here before it tells the server, so it works offline too
  if (client) await client.auth.signOut({ scope: 'local' }).catch(() => undefined)
  await Promise.all(SYNC_META.map((k) => deleteMeta(k)))
  // Nothing drains the outbox while signed out; the next sign-in seeds it from every row instead.
  setOutboxEnabled(false)
  if (opts.erase) {
    await eraseLocalData({ keepMeta: true })
    await deleteMeta(META_LOCAL_OWNER)
    await deleteMeta(META_FOREIGN_ROWS)
  } else {
    // Keep a copy here: what is here now is the leaving account's. Anything logged from now on belongs to
    // nobody yet, so the next account to sign in adopts it (owners.ts holdForOwner).
    const owner = await getMeta<string>(META_LOCAL_OWNER)
    if (owner) await holdForOwner(owner)
    await deleteMeta(META_LOCAL_OWNER)
  }
  setRuntime({ user: null, phase: 'idle', error: null })
}
