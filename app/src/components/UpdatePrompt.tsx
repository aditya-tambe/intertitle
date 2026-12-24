/**
 * Service-worker registration and updates (v2 port of features/onboarding/UpdatePrompt).
 * vite.config.ts uses registerType 'prompt': a new build's worker installs in the background and waits. An installed
 * app is rarely reloaded, so waiting for a tap left it on an old build while the browser tab showed the new one
 * (AUDIT-PLAN D15). Now the waiting build takes over by itself at a moment nobody is reading:
 *   - while the app is in the background (you switched away), unless a log sheet is open or long work holds it
 *     (an import, an erase: updateHold.ts; it then goes as soon as that work ends, if you are still away), or
 *   - in the first seconds after launch, before you've started doing anything.
 * The app comes back on the same URL and says "updated." While you're using it, the toast still offers "reload".
 * Theme-color is look/statusBar.ts's job.
 */
import { useEffect } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { toast } from '../look/toastStore'
import { onUpdatesReleased, updatesHeld } from './updateHold'

/** Look for a new build once an hour while the app is open and visible. */
const UPDATE_CHECK_MS = 60 * 60 * 1000
/** The update toast stays up for an hour (another toast may replace it; it comes back when the tab does). */
const UPDATE_TOAST_MS = 60 * 60 * 1000
/** A build that's ready this soon after launch takes over at once (nothing on screen has been touched yet). */
const LAUNCH_WINDOW_MS = 4000
const FLAG = 'intertitle-updated'

/** A log or edit sheet holds an unsaved draft, or an import or erase is running: never reload under it. */
const busy = () => updatesHeld() || /^\/(log|entry)(\/|$)/.test(location.pathname)

export function UpdatePrompt() {
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      if (!registration) return
      const check = () => {
        if (!navigator.onLine || registration.installing) return
        registration.update().catch(() => {
          /* offline or the server is down: try again later */
        })
      }
      setInterval(() => document.visibilityState === 'visible' && check(), UPDATE_CHECK_MS)
      // coming back to an installed app is its "launch": look for a build then too
      document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && check())
    },
    onRegisterError() {
      /* no service worker (private mode, unsupported browser): the app still runs online */
    },
  })

  // after an automatic update: say so once
  useEffect(() => {
    try {
      if (sessionStorage.getItem(FLAG)) {
        sessionStorage.removeItem(FLAG)
        toast('updated. fresh print.', { speak: 'Love, Cinema was updated.' })
      }
    } catch {
      /* storage blocked */
    }
  }, [])

  useEffect(() => {
    if (!needRefresh) return
    const apply = () => {
      try {
        sessionStorage.setItem(FLAG, '1')
      } catch {
        /* storage blocked: update without the note */
      }
      void updateServiceWorker(true)
    }
    if (performance.now() < LAUNCH_WINDOW_MS && !busy()) {
      apply()
      return
    }
    const show = () =>
      toast('a new print just came in.', {
        action: { label: 'reload', onClick: apply },
        ms: UPDATE_TOAST_MS,
        speak: 'A new version of Love, Cinema is ready. Reload to use it.',
      })
    show()
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        if (!busy()) apply()
      } else show()
    }
    document.addEventListener('visibilitychange', onVisibility)
    // the import that held us back has finished while you were away: take the new build now
    const offRelease = onUpdatesReleased(() => document.visibilityState === 'hidden' && !busy() && apply())
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      offRelease()
    }
  }, [needRefresh, updateServiceWorker])

  return null
}
