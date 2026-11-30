/**
 * Service-worker registration + the update prompt (PLAN §5 F9).
 * Mounted once inside the providers by main.tsx (Root).
 *
 * vite.config.ts uses registerType 'prompt': a new build's worker installs in
 * the background and waits. When it's ready we show the toast
 * "A new edition is ready · Reload"; Reload tells the waiting worker to take
 * over and reloads the page. Nothing reloads under the reader's thumb.
 *
 * Also keeps <meta name="theme-color"> on the edition's paper.
 */
import { useEffect } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { useToast } from '../../ui/Toast'
import { useThemeColorMeta } from './themeColor'

/** Look for a new build once an hour while the app is open and visible. */
const UPDATE_CHECK_MS = 60 * 60 * 1000
/** The update toast stays up for an hour (other toasts may replace it; it comes back on the next visit to the tab). */
const UPDATE_TOAST_MS = 60 * 60 * 1000

export function UpdatePrompt() {
  const toast = useToast()
  useThemeColorMeta()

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
      /* No service worker (private mode, unsupported browser): the app still runs online. */
    },
  })

  useEffect(() => {
    if (!needRefresh) return
    let shown: number | null = null
    const show = () => {
      if (shown != null) toast.dismiss(shown)
      shown = toast.show({
        text: 'A new edition is ready',
        action: { label: 'Reload', onClick: () => void updateServiceWorker(true) },
        duration: UPDATE_TOAST_MS,
      })
    }
    show()
    // If it timed out or another toast replaced it, offer it again when the reader comes back.
    const onVisible = () => {
      if (document.visibilityState === 'visible') show()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [needRefresh, toast, updateServiceWorker])

  return null
}
