/** The portal monogram (spec §4.2): a 2:3 arch outline on an overhanging baseline. Never a dot over a stem. */
export function Monogram({ size = 14, className = '' }: { size?: number; className?: string }) {
  return (
    <svg className={`mono ${className}`} viewBox="0 0 12 12" width={size} height={size} aria-hidden="true" focusable="false">
      <path d="M3 10.5V6a3 3 0 0 1 6 0v4.5" />
      <path d="M1.8 10.5H10.2" />
    </svg>
  )
}
