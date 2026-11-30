/**
 * The custom icon set (spec §8): 24 grid, 1.25 stroke (1.2 at 20, 1.1 at 16),
 * caps and joins follow the corner style (--icon-cap / --icon-join).
 * Port of ICONS in design-system/_source/core.js.
 */
import type { SVGProps } from 'react'

// oxlint-disable-next-line react/only-export-components -- the raw path table is part of the kit (ui/index.ts) for non-React SVG uses
export const ICON_PATHS = {
  log: '<path d="M6 20V11a6 6 0 0 1 12 0v9"/><path d="M12 10v6M9 13h6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  search: '<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/><path d="M7.6 9.2a3.2 3.2 0 0 1 2.2-1.9" stroke-width=".9"/>',
  shelf: '<path d="M3 20h18"/><path d="M5 20V6h3v14M10 20V9h3v11"/><path d="M15.2 8.4l2.9-.6 2.5 11.6"/>',
  diary: '<path d="M6 3h12v18H6z"/><path d="M9 8h6M9 12h6M9 16h4"/>',
  stats: '<path d="M4 7h16M4 12h9M4 17h13"/>',
  today: '<path d="M5 20v-8a7 7 0 0 1 14 0v8"/><path d="M3 20h18"/><path d="M12 9v3"/>',
  watchlist: '<path d="M7 3h10v18l-5-4-5 4z"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11"/><path d="M4.5 6h.5M4.5 12h.5M4.5 18h.5"/>',
  grid: '<path d="M4 4h6.5v6.5H4zM13.5 4H20v6.5h-6.5zM4 13.5h6.5V20H4zM13.5 13.5H20V20h-6.5z"/>',
  like: '<path d="M12 20s-7.5-4.6-7.5-10.2A4.2 4.2 0 0 1 12 7.4a4.2 4.2 0 0 1 7.5 2.4C19.5 15.4 12 20 12 20z"/>',
  rewatch: '<path d="M4 12a8 8 0 0 1 14-5.3"/><path d="M18.5 3v4h-4"/><path d="M20 12a8 8 0 0 1-14 5.3"/><path d="M5.5 21v-4h4"/>',
  review: '<path d="M13 4v16M17 4v16M19 4h-8a4 4 0 0 0 0 8h2"/>',
  settings: '<path d="M5 20v-8a7 7 0 0 1 14 0v8"/><path d="M3 20h18"/><circle cx="12" cy="15" r="1.2"/><path d="M12.8 14.2l2.6-3"/>',
  filter: '<path d="M4 6h16M7 12h10M10 18h4"/>',
  sort: '<path d="M8 4v16M5 17l3 3 3-3M16 20V4M13 7l3-3 3 3"/>',
  calendar: '<path d="M4 6h16v14H4zM4 10h16M8 3v5M16 3v5"/>',
  share: '<path d="M12 3v12M8 7l4-4 4 4M5 12v8h14v-8"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  back: '<path d="M21 12H3M8.7 8L3 12l5.7 4"/>',
  forward: '<path d="M3 12h18M15.3 8L21 12l-5.7 4"/>',
  chevron: '<path d="M9 6l6 6-6 6"/>',
  chevleft: '<path d="M15 6l-6 6 6 6"/>',
  chevdown: '<path d="M6 9l6 6 6-6"/>',
  chevup: '<path d="M6 15l6-6 6 6"/>',
  more: '<circle cx="6" cy="12" r=".9"/><circle cx="12" cy="12" r=".9"/><circle cx="18" cy="12" r=".9"/>',
  offline: '<path d="M5 20v-8a7 7 0 0 1 5.6-6.9M13.4 5.1A7 7 0 0 1 19 12v8"/><path d="M3 20h18"/>',
  synced: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2.2"/>',
  pending: '<circle cx="12" cy="12" r="8"/><path d="M12 8v4l2.5 1.5"/>',
  error: '<circle cx="12" cy="12" r="8"/><path d="M6.4 17.6L17.6 6.4"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
  moon: '<path d="M19.5 14.5A8 8 0 1 1 9.5 4.5a6.4 6.4 0 0 0 10 10z"/>',
  grain: '<path d="M6 6h.4M12 5h.4M18 7h.4M8 11h.4M15 10h.4M5 15h.4M11 15h.4M18 14h.4M8 19h.4M14 19h.4"/>',
  density: '<path d="M4 5h16M4 9.7h16M4 14.3h16M4 19h16"/>',
  original: '<path d="M3.5 5h8M7.5 3v2M5 8.5c1.4 2.6 3.7 4.5 6.5 5.5M10 5c-.8 4-2.6 6.8-6 8.6"/><path d="M13.5 21l3.6-9 3.6 9M14.7 18h4.8"/>',
  star: '<path d="M12 3.6l2.5 5.3 5.8.7-4.3 4 1.1 5.7L12 16.5l-5.1 2.8 1.1-5.7-4.3-4 5.8-.7z"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13 7l4 4"/>',
  external: '<path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"/>',
  upload: '<path d="M12 16V4M8 8l4-4 4 4M4 15v5h16v-5"/>',
  download: '<path d="M12 4v12M8 12l4 4 4-4M4 15v5h16v-5"/>',
  shuffle: '<path d="M4 7h3.5c4 0 5 10 9 10H20M4 17h3.5c1.6 0 2.7-1.6 3.6-3.6M13 10.6C13.9 8.6 15 7 16.5 7H20"/><path d="M17.5 4.5L20 7l-2.5 2.5M17.5 14.5L20 17l-2.5 2.5"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
  user: '<circle cx="12" cy="8.5" r="3.5"/><path d="M5 20a7 7 0 0 1 14 0"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v6M12 7.6v.4"/>',
  warning: '<path d="M12 4l9 16H3z"/><path d="M12 10v4.5M12 17.2v.3"/>',
  tv: '<path d="M3.5 7h17v11h-17z"/><path d="M8.5 3.5L12 7l3.5-3.5"/>',
  film: '<path d="M4 4h16v16H4z"/><path d="M8 4v16M16 4v16M4 8h4M4 12h4M4 16h4M16 8h4M16 12h4M16 16h4"/>',
} as const

export type IconName = keyof typeof ICON_PATHS

export interface IconProps extends Omit<SVGProps<SVGSVGElement>, 'children'> {
  name: IconName
  /** 16 (inline meta), 20 (tab bar, list actions), 24 (header). */
  size?: 16 | 20 | 24 | 28 | 40
  /** When set, the icon is meaningful (role="img"); otherwise it's aria-hidden. */
  label?: string
}

export function Icon({ name, size = 24, label, className = '', ...rest }: IconProps) {
  const stroke = size <= 16 ? 1.1 : size <= 20 ? 1.2 : 1.25
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      className={`ic ${className}`}
      strokeWidth={stroke}
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
      focusable="false"
      {...rest}
      dangerouslySetInnerHTML={{ __html: ICON_PATHS[name] }}
    />
  )
}
