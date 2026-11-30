/** The like heart (spec §12.10). Decorative; pair it with text or a visually hidden "Liked". */
export const HEART_PATH = 'M12 20s-7.5-4.6-7.5-10.2A4.2 4.2 0 0 1 12 7.4a4.2 4.2 0 0 1 7.5 2.4C19.5 15.4 12 20 12 20z'

export function Heart({ filled = true, size = 14, className = '' }: { filled?: boolean; size?: number; className?: string }) {
  return (
    <svg className={`heart${filled ? '' : ' is-off'} ${className}`} viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" focusable="false">
      <path d={HEART_PATH} />
    </svg>
  )
}
