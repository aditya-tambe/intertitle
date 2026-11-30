/**
 * Settings → Account and sync (PLAN §5 F7). Three states:
 *  - not configured: why sync is off on this copy, and the setup steps;
 *  - signed out: Google, username + password (sign in / create), Apple (flag);
 *  - signed in: who, last synced, waiting count, Sync now, Sign out (keep / erase).
 * The status line sits under the header (§12.9).
 */
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { SyncStatusLine } from '../../components/SyncStatusLine'
import { useIsDesktop } from '../../lib/useMedia'
import { formatFullDate, toLocalDate, today, formatClock } from '../../lib/dates'
import { plural } from '../../lib/text'
import { useOnline } from '../../lib/useOnline'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { EmptyState } from '../../ui/EmptyState'
import { Icon } from '../../ui/Icon'
import { Segmented } from '../../ui/Segmented'
import { TextField } from '../../ui/TextField'
import { useToast } from '../../ui/Toast'
import { ChapterMark, LeaderRing, Ledger, LedgerRow, Marker, SectionHeader } from '../../ui/bits'
import { FieldError, isAppleEnabled, isSyncConfigured, signInWithApple, signInWithGoogle, signInWithUsername, signOut, signUpWithUsername } from './auth'
import { syncNow } from './engine'
import { pendingCount } from '../../db/outbox'
import { syncLine, useSyncStatus } from './status'
import { setRuntime, useSyncRuntime, type SyncUser } from './store'
import { PASSWORD_MIN } from './username'

export function AccountView() {
  const configured = isSyncConfigured()
  const rt = useSyncRuntime()
  const desktop = useIsDesktop()
  return (
    <div className="px-gutter pt-2 pb-8 lg:px-8">
      {/* On desktop the rail's line is the live one. */}
      <SyncStatusLine live={!desktop} />
      <div className="mt-8 max-w-[560px]">
        <h2 className="type-headline text-ink">Account and sync</h2>
        <ChapterMark />
        {!configured ? (
          <NotConfigured />
        ) : !rt.authReady ? (
          <div className="mt-10">
            <LeaderRing label="Checking your sign-in" />
          </div>
        ) : rt.user ? (
          <SignedIn user={rt.user} error={rt.phase === 'error' ? rt.error : null} />
        ) : (
          <SignedOut authError={rt.authError} />
        )}
      </div>
    </div>
  )
}

/* ---------- Not configured ------------------------------------------------------ */

const SETUP_STEPS: ReactNode[] = [
  <>
    Create a free project at <span className="text-ink">supabase.com</span>.
  </>,
  <>
    In its SQL editor, run <Code>supabase/migrations/0001_init.sql</Code>.
  </>,
  <>Turn on Google sign-in if you want it, and turn off “Confirm email” so username accounts work.</>,
  <>
    Add <Code>http://localhost:5174</Code> and your site’s address to the allowed redirect URLs.
  </>,
  <>
    Put <Code>VITE_SUPABASE_URL</Code> and <Code>VITE_SUPABASE_ANON_KEY</Code> in <Code>app/.env.local</Code>, then restart the app.
  </>,
]

function Code({ children }: { children: ReactNode }) {
  return <code className="font-ui text-[0.8125rem] break-all text-ink">{children}</code>
}

function NotConfigured() {
  return (
    <>
      <EmptyState
        className="mt-6"
        plate={6}
        title="Sync isn't set up on this copy."
        marker="copy"
        body="Everything you log lives on this device and works offline. To sync between devices, whoever runs this copy connects a free Supabase project."
      />
      <SectionHeader as="h3" label="Setting it up" className="mt-8" />
      <ol>
        {SETUP_STEPS.map((s, i) => (
          <li key={i} className="grid grid-cols-[32px_minmax(0,1fr)] items-baseline gap-x-3 border-b border-rule py-3">
            <span className="type-label tnum text-ink-2" aria-hidden="true">
              {String(i + 1).padStart(2, '0')}
            </span>
            <span className="type-body text-ink-2">{s}</span>
          </li>
        ))}
      </ol>
      <p className="type-caption mt-4 text-ink-2">
        The full walk-through, step by step, is in <Code>supabase/README.md</Code>.
      </p>
    </>
  )
}

/* ---------- Signed out ---------------------------------------------------------- */

type Mode = 'signin' | 'signup'
interface FormErrors {
  username?: string
  password?: string
  form?: string
}

function SignedOut({ authError }: { authError: string | null }) {
  const online = useOnline()
  const toast = useToast()
  const [mode, setMode] = useState<Mode>('signin')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState<null | 'google' | 'apple' | 'form'>(null)
  const [errors, setErrors] = useState<FormErrors>(() => (authError ? { form: authError } : {}))
  const formId = useId()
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
    // After the re-render: focus the field at fault, or the form-level message.
    setTimeout(() => (field === 'username' ? userRef : field === 'password' ? passRef : errRef).current?.focus(), 0)
  }

  const oauth = async (provider: 'google' | 'apple') => {
    setErrors({})
    setBusy(provider)
    try {
      await (provider === 'google' ? signInWithGoogle() : signInWithApple())
      // The page now navigates away to the provider.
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
      toast.show({ text: mode === 'signup' ? 'Account created · Syncing your archive' : 'Signed in · Syncing your archive' })
      // The auth listener swaps this view for the signed-in one.
    } catch (err) {
      fail(err)
    }
  }

  const disabled = !online || busy != null

  return (
    <div className="mt-8">
      <p className="type-quote text-ink">
        Keep your archive in two <Marker>places</Marker>.
      </p>
      <p className="type-body mt-4 max-w-[46ch] text-ink-2">
        Sign in to sync your diary, shelf and watchlist between devices. Logging still works offline; changes wait here until you’re back.
      </p>

      {!online && (
        <p className="type-caption mt-4 flex items-center gap-2 text-ink-2">
          <Icon name="offline" size={16} />
          You’re offline. Sign in when you’re back online.
        </p>
      )}

      <div className="mt-8 grid gap-3">
        <Button variant="secondary" block onClick={() => void oauth('google')} disabled={disabled}>
          {busy === 'google' ? 'Opening Google…' : 'Continue with Google'}
        </Button>
        {isAppleEnabled() && (
          <Button variant="secondary" block onClick={() => void oauth('apple')} disabled={disabled}>
            {busy === 'apple' ? 'Opening Apple…' : 'Continue with Apple'}
          </Button>
        )}
      </div>

      <div className="type-label my-8 flex items-center gap-3 text-ink-2" role="separator" aria-label="or">
        <span className="h-px flex-1 bg-rule" aria-hidden="true" />
        <span aria-hidden="true">or</span>
        <span className="h-px flex-1 bg-rule" aria-hidden="true" />
      </div>

      <Segmented<Mode>
        label="Username account"
        value={mode}
        onChange={(m) => {
          setMode(m)
          setErrors({})
        }}
        options={[
          { value: 'signin', label: 'Sign in' },
          { value: 'signup', label: 'Create account' },
        ]}
      />

      <form id={formId} className="mt-6 grid gap-6" onSubmit={submit} noValidate aria-label={mode === 'signup' ? 'Create an account' : 'Sign in with a username'}>
        <TextField
          ref={userRef}
          label="Username"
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
          ref={passRef}
          label="Password"
          type="password"
          value={password}
          onChange={setPassword}
          error={errors.password}
          hint={mode === 'signup' ? `At least ${PASSWORD_MIN} characters` : undefined}
          autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
          name="password"
        />
        {errors.form && (
          <p ref={errRef} tabIndex={-1} role="alert" className="field-error outline-none">
            <Icon name="error" size={16} />
            {errors.form}
          </p>
        )}
        <Button type="submit" variant="primary" block disabled={disabled}>
          {busy === 'form' ? (mode === 'signup' ? 'Creating account…' : 'Signing in…') : mode === 'signup' ? 'Create account' : 'Sign in'}
        </Button>
      </form>

      {mode === 'signup' && (
        <p className="type-caption mt-4 max-w-[46ch] text-ink-2">
          A username account has no email behind it, so a forgotten password can’t be reset. Keep it somewhere safe.
        </p>
      )}
    </div>
  )
}

/* ---------- Signed in ----------------------------------------------------------- */

const METHOD_LABEL: Record<SyncUser['method'], string> = { google: 'Google', apple: 'Apple', username: 'Username', email: 'Email' }

function lastSyncedText(ms: number | null): string {
  if (!ms) return 'Not yet'
  const d = toLocalDate(new Date(ms))
  return d === today() ? `Today · ${formatClock(ms)}` : `${formatFullDate(d)} · ${formatClock(ms)}`
}

function SignedIn({ user, error }: { user: SyncUser; error: string | null }) {
  const status = useSyncStatus()
  const online = useOnline()
  const toast = useToast()
  const [asking, setAsking] = useState(false)
  const [leaving, setLeaving] = useState<null | 'keep' | 'erase'>(null)
  /** Changes still waiting after the last push before an erase: erasing would lose them. */
  const [unsent, setUnsent] = useState<number | null>(null)
  const syncing = status.state === 'syncing'
  const who = user.username ?? user.email ?? 'Your account'

  const doSignOut = async (erase: boolean, force = false) => {
    setLeaving(erase ? 'erase' : 'keep')
    // Last chance to send waiting changes before the session goes.
    if (online && status.pending > 0) await syncNow()
    // syncNow never throws (a failure only sets the phase), so check what is still
    // waiting: erasing must never drop changes the server hasn't got.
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
      toast.show({ text: erase ? 'Signed out · Erased from this device' : 'Signed out · Your films stay on this device' })
    } catch (e) {
      toast.show({ text: e instanceof Error ? e.message : 'Couldn’t sign out' })
    } finally {
      setLeaving(null)
      setAsking(false)
      setUnsent(null)
    }
  }

  return (
    <div className="mt-8">
      <p className="type-quote text-ink">
        {user.username ? (
          <>
            Signed in as <Marker>{user.username}</Marker>.
          </>
        ) : (
          'Signed in.'
        )}
      </p>
      <p className="type-body mt-4 max-w-[46ch] text-ink-2">
        Your diary, shelf and watchlist sync to your account. This device keeps a full copy and works offline.
      </p>

      <Ledger className="mt-8" label="Account">
        <LedgerRow label="Account">
          <span className="block truncate">{who}</span>
        </LedgerRow>
        <LedgerRow label="Signed in with">{METHOD_LABEL[user.method]}</LedgerRow>
        <LedgerRow label="Last synced">
          <span className="tnum">{lastSyncedText(status.lastSyncedAt)}</span>
        </LedgerRow>
        <LedgerRow label="Waiting">
          <span className="tnum">{status.pending ? plural(status.pending, 'change') : 'Nothing waiting'}</span>
        </LedgerRow>
        <LedgerRow label="Status">{syncLine(status)}</LedgerRow>
      </Ledger>

      {error && (
        <p role="alert" className="field-error mt-4">
          <Icon name="error" size={16} />
          {error} It will try again in a minute.
        </p>
      )}

      <div className="mt-8 grid gap-3 sm:grid-cols-2">
        <Button variant="primary" block onClick={() => void syncNow()} disabled={!online || syncing} aria-describedby={!online ? 'acct-offline' : undefined}>
          {syncing ? 'Syncing…' : 'Sync now'}
        </Button>
        <Button variant="secondary" block onClick={() => setAsking(true)} disabled={leaving != null}>
          Sign out
        </Button>
      </div>
      {!online && (
        <p id="acct-offline" className="type-caption mt-3 flex items-center gap-2 text-ink-2">
          <Icon name="offline" size={16} />
          Offline. Changes wait on this device and sync when you’re back.
        </p>
      )}

      <Dialog
        open={asking}
        onClose={() => {
          if (leaving != null) return
          setAsking(false)
          setUnsent(null)
        }}
        title={unsent ? 'Not everything was sent' : 'Sign out?'}
        role="alertdialog"
        actions={
          <>
            <Button
              variant="secondary"
              onClick={() => {
                setAsking(false)
                setUnsent(null)
              }}
              disabled={leaving != null}
            >
              Cancel
            </Button>
            <Button variant="danger" onClick={() => void doSignOut(true, unsent != null)} disabled={leaving != null}>
              {leaving === 'erase' ? 'Erasing…' : unsent ? 'Erase anyway' : 'Erase here'}
            </Button>
            <Button variant="primary" onClick={() => void doSignOut(false)} disabled={leaving != null} data-autofocus>
              {leaving === 'keep' ? 'Signing out…' : 'Keep here'}
            </Button>
          </>
        }
      >
        {unsent ? (
          <p className="text-ink">
            {plural(unsent, 'change')} couldn’t be sent to your account. Erasing this device now would lose {unsent === 1 ? 'it' : 'them'} for good. Keep a copy here and sign out, or try again
            later.
          </p>
        ) : (
          <>
            <p>Your films stay in your account either way. Keep a copy on this device, or erase it from here?</p>
            <p className="type-caption mt-3 text-ink-2">On a shared device, erase it: a copy kept here stays readable by whoever uses this browser next. It is never added to another account that signs in.</p>
          </>
        )}
        {!unsent && status.pending > 0 && (
          <p className="mt-3 text-ink">
            {plural(status.pending, 'change')} {status.pending === 1 ? 'hasn’t' : 'haven’t'} synced yet.{' '}
            {online ? 'They’ll be sent first.' : 'Erasing now would lose them.'}
          </p>
        )}
      </Dialog>
    </div>
  )
}
