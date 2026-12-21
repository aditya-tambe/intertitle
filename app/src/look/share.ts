/**
 * Share a film or show: a link to its page here, which opens for anyone (components/Layout.tsx lets a film page in
 * before the welcome). Phones get the share sheet; a computer, or a browser without one, gets the link copied.
 */
import { deviceWord } from '../lib/device'
import { detailPathForKey } from '../lib/routes'
import { toast } from './toastStore'

/** "The Matrix (1999)" */
export const titleLine = (m: { title: string; year?: number | null }): string => `${m.title}${m.year ? ` (${m.year})` : ''}`

export const titleUrl = (mediaKey: string): string => window.location.origin + detailPathForKey(mediaKey)

export async function shareTitle(mediaKey: string, title: string): Promise<'shared' | 'copied' | 'cancelled' | 'failed'> {
  const url = titleUrl(mediaKey)
  if (deviceWord() === 'phone' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title, text: title, url })
      return 'shared'
    } catch (e) {
      if ((e as DOMException)?.name === 'AbortError') return 'cancelled'
      // no sheet after all: copy instead
    }
  }
  try {
    await navigator.clipboard.writeText(url)
    toast('link copied.')
    return 'copied'
  } catch {
    toast("couldn't copy the link. try again?")
    return 'failed'
  }
}
