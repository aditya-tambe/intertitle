/** Saving files: downloads, the Web Share sheet, and reading picked files. */
import { isIOS } from './device'

/** Trigger a browser download for a Blob. */
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const a = Object.assign(document.createElement('a'), { href: url, download: filename, rel: 'noopener' })
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** Download text (CSV, JSON). */
export function downloadText(text: string, filename: string, type = 'text/plain;charset=utf-8'): void {
  downloadBlob(new Blob([text], { type }), filename)
}

/**
 * Share a file via navigator.share when the device can share files,
 * otherwise download it. Resolves to how it was delivered ('cancelled' if the user dismissed the sheet).
 */
export async function shareOrDownload(file: File, opts: { title?: string; text?: string } = {}): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean }
  const data: ShareData = { files: [file], title: opts.title, text: opts.text }
  if (typeof nav.share === 'function' && nav.canShare?.(data)) {
    try {
      await nav.share(data)
      return 'shared'
    } catch (err) {
      if ((err as DOMException)?.name === 'AbortError') return 'cancelled'
    }
  }
  downloadBlob(file, file.name)
  return 'downloaded'
}

/**
 * Save text as a file. iPhone and iPad get the share sheet ("save to files"): a download link is unreliable in an app
 * opened from the home screen there. Everything else downloads.
 */
export async function saveText(text: string, filename: string, type: string): Promise<'shared' | 'downloaded' | 'cancelled'> {
  if (isIOS()) return shareOrDownload(new File([text], filename, { type }))
  downloadText(text, filename, type)
  return 'downloaded'
}

/** Read a picked file as text. */
export const readFileText = (file: File) => file.text()

/** Read a picked file as bytes (zip import). */
export async function readFileBytes(file: File): Promise<Uint8Array> {
  return new Uint8Array(await file.arrayBuffer())
}

/** "intertitle-2026-11-30" style stamp for filenames. */
export function fileStamp(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}
