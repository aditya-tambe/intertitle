/**
 * Service-worker registration + the update toast (v2 port of features/onboarding/UpdatePrompt).
 * vite.config.ts uses registerType 'prompt': a new build's worker installs in the background and waits; when it's
 * ready we say so in the one toast, with "reload" (tells the waiting worker to take over and reloads). Nothing
 * reloads under the reader's thumb. Theme-color is the palette engine's job now (look/palette.ts).
 */
import { useEffect } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { toast } from '../look/toastStore'

/** Look for a new build once an hour while the app is open and visible. */
const UPDATE_CHECK_MS = 60 * 60 * 1000
/** The update toast stays up for an hour (another toast may replace it; it comes back when the tab does). */
const UPDATE_TOAST_MS = 60 * 60 * 1000

export function UpdatePrompt() {
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      if (!registration) return
      setInterval(() => {
        if (document.visibilityState !== 'visible' || !navigator.onLine || registration.installing) return
        registration.update().catch(() => {
          /* offline or the server is down: try again next hour */
        })
      }, UPDATE_CHECK_MS)
    },
    onRegisterError() {
      /* no service worker (private mode, unsupported browser): the app still runs online */
    },
  })

  useEffect(() => {
    if (!needRefresh) return
    const show = () =>
      toast('a new print just came in.', {
        action: { label: 'reload', onClick: () => void updateServiceWorker(true) },
        ms: UPDATE_TOAST_MS,
        speak: 'A new version of Intertitle is ready. Reload to use it.',
      })
    show()
    const onVisible = () => {
      if (document.visibilityState === 'visible') show()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [needRefresh, updateServiceWorker])

  return null
}
