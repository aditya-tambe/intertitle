/** The line-arrow (spec §4.3): a 1px line with an open chevron head. Back = reversed. */
export function LineArrow({ length = 56, back = false, className = '' }: { length?: 28 | 40 | 56 | 96; back?: boolean; className?: string }) {
  const w = length + 10
  const head = `M${length - 5.73} 2 L${length} 6 L${length - 5.73} 10`
  return (
    <svg
      className={`la${back ? ' is-back' : ''} ${className}`}
      width={w}
      height={12}
      viewBox={`0 0 ${w} 12`}
      aria-hidden="true"
      focusable="false"
      style={{ ['--la-grow' as string]: ((length + 8) / length).toFixed(3) }}
    >
      <path className="la-line" d={`M0 6H${length}`} />
      <path className="la-head" d={head} />
    </svg>
  )
}
