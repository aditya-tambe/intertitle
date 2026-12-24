/**
 * /settings/account → "account." in the look (v1 AccountView's logic, rebuilt). Three states:
 *  - not configured: why sync is off on this copy, and the setup steps;
 *  - signed out: Google, username + password (sign in / create), Apple (behind VITE_AUTH_APPLE);
 *  - signed in: who, last synced, waiting, sync now, sign out (keep a copy here / erase it).
 */
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router'
import { useMeta } from '../../db/meta'
import { pendingCount } from '../../db/outbox'
import { formatClock, formatFullDate, toLocalDate, today } from '../../lib/dates'
import { deviceWord } from '../../lib/device'
import { paths } from '../../lib/routes'
import { plural } from '../../lib/text'
import { useOnline } from '../../lib/useOnline'
import { Seg } from '../../look/Seg'
import { toast } from '../../look/toastStore'
import { SubHead, TextField } from '../settings/parts'
import { FieldError, isAppleEnabled, isSyncConfigured, signInWithApple, signInWithGoogle, signInWithUsername, signOut, signUpWithUsername } from './auth'
import { adoptForeignRows, META_SYNC_REJECTED, retryRejected, syncNow } from './engine'
import { countForeign, META_FOREIGN_ROWS, type ForeignRows } from './owners'
import { syncLine, useSyncStatus } from './status'
import { setRuntime, useSyncRuntime, type SyncUser } from './store'
import { PASSWORD_MIN } from './username'
import { needsHomeScreen, useLocalAccount, type LocalAccount } from './localAccount'

const Code = ({ children }: { children: ReactNode }) => <code>{children}</code>

const SETUP: ReactNode[] = [
  <>
    make a free project at <a href="https://supabase.com" target="_blank" rel="noopener noreferrer">supabase.com</a>.
  </>,
  <>
    in its sql editor, run <Code>supabase/migrations/0001_init.sql</Code>.
  </>,
  <>turn on google sign-in if you want it, and turn off "confirm email" so username accounts work.</>,
  <>
    add <Code>http://localhost:5174</Code> and your site's address to the allowed redirect urls.
  </>,
  <>
    put <Code>VITE_SUPABASE_URL</Code> and <Code>VITE_SUPABASE_ANON_KEY</Code> in <Code>app/.env.local</Code>, then restart the app.
  </>,
]

function NotConfigured() {
  return (
    <section className="blk dark" aria-labelledby="nc-h">
      <h2 className="disp sec-t" id="nc-h">
        sync isn't set up on this copy.
      </h2>
      <p className="set-p">everything you log lives on this device and works offline. to keep two devices in step, whoever runs this copy connects a free supabase project:</p>
      <ol className="set-steps">
        {SETUP.map((s, i) => (
          <li key={i}>
            <span>{s}</span>
          </li>
        ))}
      </ol>
      <p className="cap set-note">
        the full walk-through is in <Code>supabase/README.md</Code>.
      </p>
    </section>
  )
}

type Mode = 'signin' | 'signup'
interface FormErrors {
  username?: string
  password?: string
  form?: string
}

function SignedOut({ authError, local }: { authError: string | null; local: LocalAccount | null }) {
  const online = useOnline()
  const [mode, setMode] = useState<Mode>('signin')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState<null | 'google' | 'apple' | 'form'>(null)
  const [errors, setErrors] = useState<FormErrors>(() => (authError ? { form: authError } : {}))
  const errRef = useRef<HTMLParagraphElement>(null)
  const userRef = useRef<HTMLInputElement>(null)
  const passRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (authError) setRuntime({ authError: null })
  }, [authError])

  const fail = (e: unknown) => {
    const field = e instanceof FieldError ? e.field : null
    if (e instanceof FieldError) setErrors({ [e.field]: e.message })
    else setErrors({ form: e instanceof Error ? e.message : String(e) })
    setBusy(null)
    setTimeout(() => (field === 'username' ? userRef : field === 'password' ? passRef : errRef).current?.focus(), 0)
  }
  const oauth = async (provider: 'google' | 'apple') => {
    setErrors({})
    setBusy(provider)
    try {
      await (provider === 'google' ? signInWithGoogle() : signInWithApple())
      // the page now navigates away to the provider
    } catch (e) {
      fail(e)
    }
  }
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    setErrors({})
    setBusy('form')
    try {
      if (mode === 'signup') await signUpWithUsername(username, password)
      else await signInWithUsername(username, password)
      toast(mode === 'signup' ? 'account made. syncing your diary.' : 'signed in. syncing your diary.')
      // the auth listener swaps this view for the signed-in one
    } catch (err) {
      fail(err)
    }
  }
  const disabled = !online || busy != null

  return (
    <section className="blk dark" aria-labelledby="so-h">
      <h2 className="disp sec-t" id="so-h">
        {local ? 'back up your diary.' : 'sign in.'}
      </h2>
      {local ? (
        <>
          <p className="set-p">
            {local.name}, your diary lives only on this device. a lost {deviceWord()} or a cleared browser would take it with it. sign in and everything here uploads to your account, then stays in step on every device.
          </p>
          <p className="set-p">
            <Link to={`${paths.data}#backup`}>or download a backup file →</Link>
          </p>
          {needsHomeScreen() && <p className="set-p">on iphone, until you sign in: add love, cinema to your home screen (share → add to home screen) so safari doesn't clear it after a week away.</p>}
        </>
      ) : (
        <p className="set-p">sync your diary, shelf and watchlist between devices. logging still works offline; changes wait here until you're back.</p>
      )}
      {!online && <p className="set-err">you're offline. sign in when you're back.</p>}
      <div className="set-btns stack">
        <button className="btn primary wide" type="button" onClick={() => void oauth('google')} disabled={disabled}>
          {busy === 'google' ? 'opening google…' : 'continue with google'}
        </button>
        {isAppleEnabled() && (
          <button className="btn ghost wide" type="button" onClick={() => void oauth('apple')} disabled={disabled}>
            {busy === 'apple' ? 'opening apple…' : 'continue with apple'}
          </button>
        )}
      </div>
      <p className="set-or" role="separator" aria-label="or">
        <span aria-hidden="true">or</span>
      </p>
      <form className="set-form" onSubmit={submit} noValidate aria-label={mode === 'signup' ? 'Make an account' : 'Sign in with a username'}>
        <Seg<Mode>
          label="Username account"
          value={mode}
          onChange={(m) => {
            setMode(m)
            setErrors({})
          }}
          options={[
            { value: 'signin', label: 'sign in' },
            { value: 'signup', label: 'make an account' },
          ]}
        />
        <TextField
          inputRef={userRef}
          label="username"
          value={username}
          onChange={(v) => setUsername(v.toLowerCase())}
          error={errors.username}
          hint={mode === 'signup' ? '3–20 characters: a–z, 0–9 and _' : undefined}
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          maxLength={20}
          name="username"
        />
        <TextField
          inputRef={passRef}
          label="password"
          type="password"
          value={password}
          onChange={setPassword}
          error={errors.password}
          hint={mode === 'signup' ? `at least ${PASSWORD_MIN} characters` : undefined}
          autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
          name="password"
        />
        {errors.form && (
          <p ref={errRef} tabIndex={-1} role="alert" className="set-err">
            {errors.form}
          </p>
        )}
        <button className="btn popb wide" type="submit" disabled={disabled}>
          {busy === 'form' ? (mode === 'signup' ? 'making it…' : 'signing in…') : mode === 'signup' ? 'make my account' : 'sign in'}
        </button>
      </form>
      {mode === 'signup' && <p className="cap set-note">a username account has no email behind it, so a forgotten password can't be reset. keep it somewhere safe.</p>}
    </section>
  )
}

const METHOD: Record<SyncUser['method'], string> = { google: 'google', apple: 'apple', username: 'username', email: 'email' }

function lastSynced(ms: number | null): string {
  if (!ms) return 'not yet'
  const d = toLocalDate(new Date(ms))
  return d === today() ? `today · ${formatClock(ms)}` : `${formatFullDate(d).toLowerCase()} · ${formatClock(ms)}`
}

function SignedIn({ user, error }: { user: SyncUser; error: string | null }) {
  const status = useSyncStatus()
  const online = useOnline()
  const [asking, setAsking] = useState(false)
  const [leaving, setLeaving] = useState<null | 'keep' | 'erase'>(null)
  /** Changes still waiting after the last push before an erase: erasing would lose them. */
  const [unsent, setUnsent] = useState<number | null>(null)
  const syncing = status.state === 'syncing'
  const who = user.username ?? user.email ?? 'your account'
  const held = countForeign(useMeta<ForeignRows>(META_FOREIGN_ROWS, {}) ?? {})
  const heldN = held.entries + held.watchlist
  const refused = useMeta<string[]>(META_SYNC_REJECTED, [])?.length ?? 0
  const [moving, setMoving] = useState(false)
  const [heldAsk, setHeldAsk] = useState(false)

  const moveHeld = async () => {
    setMoving(true)
    try {
      const n = await adoptForeignRows()
      toast(n ? `moved ${plural(n, 'film')} into your account. syncing.` : 'nothing left to move.')
    } catch {
      toast("couldn't move them. try again.")
    } finally {
      setMoving(false)
      setHeldAsk(false)
    }
  }
  const retry = async () => {
    const n = await retryRejected()
    toast(n ? `trying ${plural(n, 'change')} again.` : 'those rows are gone from this device.')
  }

  const doSignOut = async (erase: boolean, force = false) => {
    setLeaving(erase ? 'erase' : 'keep')
    if (online && status.pending > 0) await syncNow()
    if (erase && !force) {
      const left = await pendingCount()
      if (left > 0) {
        setUnsent(left)
        setLeaving(null)
        return
      }
    }
    try {
      await signOut({ erase })
      toast(erase ? 'signed out and erased from this device.' : 'signed out. your films stay on this device.')
    } catch (e) {
      toast(e instanceof Error ? e.message : "couldn't sign out.")
    } finally {
      setLeaving(null)
      setAsking(false)
      setUnsent(null)
    }
  }

  return (
    <section className="blk dark" aria-labelledby="si-h">
      <h2 className="disp sec-t" id="si-h">
        {user.username ? `hello, ${user.username}.` : 'signed in.'}
      </h2>
      <p className="set-p">your diary, shelf and watchlist sync to your account. this device keeps a full copy and works offline.</p>
      <dl className="set-dl" aria-label="Account">
        <div>
          <dt>account</dt>
          <dd>{who}</dd>
        </div>
        <div>
          <dt>signed in with</dt>
          <dd>{METHOD[user.method]}</dd>
        </div>
        <div>
          <dt>last synced</dt>
          <dd>{lastSynced(status.lastSyncedAt)}</dd>
        </div>
        <div>
          <dt>waiting</dt>
          <dd>{status.pending ? plural(status.pending, 'change') : 'nothing'}</dd>
        </div>
        <div>
          <dt>status</dt>
          <dd aria-live="polite">{syncLine(status).toLowerCase()}</dd>
        </div>
      </dl>
      {error && (
        <p role="alert" className="set-err">
          {error} it tries again in a minute.
        </p>
      )}
      {!online && <p className="cap set-note">offline. changes wait on this device and sync when you're back.</p>}
      {refused > 0 && (
        <div className="set-confirm" role="status">
          <p className="set-p">
            your account turned down {plural(refused, 'change')} from this device, so {refused === 1 ? "it isn't" : "they aren't"} backed up. {refused === 1 ? "it's" : "they're"} still here.
          </p>
          <div className="set-btns">
            <button className="btn ghost" type="button" onClick={() => void retry()} disabled={!online || syncing}>
              try again
            </button>
          </div>
        </div>
      )}
      {heldN > 0 && (
        <div className="set-confirm" aria-labelledby="held-h">
          <h3 className="disp h4 set-k" id="held-h">
            kept for another account.
          </h3>
          <p className="set-p">
            this device also holds{' '}
            {[held.entries ? plural(held.entries, 'diary entry', 'diary entries') : '', held.watchlist ? plural(held.watchlist, 'watchlist film') : ''].filter(Boolean).join(' and ')} from an
            account that signed out here. they stay out of yours.
          </p>
          {heldAsk ? (
            <>
              <p className="set-p">only if they're yours: on a shared device they'd become part of your diary for good.</p>
              <div className="set-btns">
                <button className="btn primary" type="button" onClick={() => void moveHeld()} disabled={moving} autoFocus>
                  {moving ? 'moving…' : 'yes, move them here'}
                </button>
                <button className="btn ghost" type="button" onClick={() => setHeldAsk(false)} disabled={moving}>
                  cancel
                </button>
              </div>
            </>
          ) : (
            <div className="set-btns">
              <button className="btn ghost" type="button" onClick={() => setHeldAsk(true)}>
                they're mine, move them here
              </button>
            </div>
          )}
        </div>
      )}
      {!asking ? (
        <div className="set-btns">
          <button className="btn popb" type="button" onClick={() => void syncNow()} disabled={!online || syncing}>
            {syncing ? 'syncing…' : 'sync now'}
          </button>
          <button className="btn ghost" type="button" onClick={() => setAsking(true)} disabled={leaving != null}>
            sign out
          </button>
        </div>
      ) : (
        <div className="set-confirm" role="alertdialog" aria-labelledby="so-q" aria-describedby="so-d">
          <h3 className="disp h4 set-k" id="so-q">
            {unsent ? 'not everything was sent.' : 'sign out?'}
          </h3>
          <div id="so-d">
            {unsent ? (
              <p className="set-p">
                {plural(unsent, 'change')} couldn't be sent to your account. erasing this device now would lose {unsent === 1 ? 'it' : 'them'} for good. keep a copy here and sign out, or try again later.
              </p>
            ) : (
              <>
                <p className="set-p">your films stay in your account either way. keep a copy on this device, or erase it from here?</p>
                <p className="set-p">on a shared device, erase it: a copy kept here stays readable by whoever uses this browser next.</p>
                {status.pending > 0 && (
                  <p className="set-p">
                    {plural(status.pending, 'change')} {status.pending === 1 ? "hasn't" : "haven't"} synced yet. {online ? "they'll be sent first." : 'erasing now would lose them.'}
                  </p>
                )}
              </>
            )}
          </div>
          <div className="set-btns">
            <button className="btn primary" type="button" onClick={() => void doSignOut(false)} disabled={leaving != null} autoFocus>
              {leaving === 'keep' ? 'signing out…' : 'keep a copy here'}
            </button>
            <button className="btn ghost" type="button" onClick={() => void doSignOut(true, unsent != null)} disabled={leaving != null}>
              {leaving === 'erase' ? 'erasing…' : unsent ? 'erase anyway' : 'erase it here'}
            </button>
            <button
              className="btn ghost"
              type="button"
              onClick={() => {
                setAsking(false)
                setUnsent(null)
              }}
              disabled={leaving != null}
            >
              cancel
            </button>
          </div>
        </div>
      )}
    </section>
  )
}

export function AccountPage() {
  const configured = isSyncConfigured()
  const rt = useSyncRuntime()
  const status = useSyncStatus()
  const local = useLocalAccount() ?? null
  const cap = !configured
    ? 'everything stays on this device for now.'
    : rt.user
      ? syncLine(status).toLowerCase() + '.'
      : local
        ? `${local.name}'s diary · only on this device.`
        : 'one diary, every device.'
  return (
    <>
      <SubHead title="account." cap={cap} />
      {!configured ? (
        <NotConfigured />
      ) : !rt.authReady ? (
        <section className="blk dark" aria-busy="true">
          <p className="set-p">checking your sign-in…</p>
        </section>
      ) : rt.user ? (
        <SignedIn user={rt.user} error={rt.phase === 'error' ? rt.error : null} />
      ) : (
        <SignedOut authError={rt.authError} local={local} />
      )}
    </>
  )
}
