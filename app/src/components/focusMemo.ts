/**
 * Where focus was on each page (A2). Going back to a list (browser back, edge swipe) put focus on the page title
 * while the scroll came back to the row you opened, so the next Tab jumped to the top of the page. The Layout
 * remembers the last focused or pressed control per page and focuses it again when you come back.
 * A control is found again by what it is, not by its node: the page re-renders from scratch on the way back.
 */
export interface FocusFacts {
  tag: string
  id?: string | null
  href?: string | null
  label?: string | null
  dataKey?: string | null
}

const quote = (v: string) => `"${v.replace(/["\\]/g, '\\$&')}"`

/** A selector that finds the same control on the re-rendered page, or null when nothing names it reliably. */
export function focusSelector(f: FocusFacts): string | null {
  const tag = f.tag.toLowerCase()
  if (f.id) return `[id=${quote(f.id)}]`
  if (tag === 'a' && f.href) return `a[href=${quote(f.href)}]${f.label ? `[aria-label=${quote(f.label)}]` : ''}`
  if (f.label) return `${tag}[aria-label=${quote(f.label)}]`
  if (f.dataKey) return `${tag}[data-key=${quote(f.dataKey)}]`
  return null
}

export const factsOf = (el: Element): FocusFacts => ({
  tag: el.tagName,
  id: el.id || null,
  href: el.getAttribute('href'),
  label: el.getAttribute('aria-label'),
  dataKey: el.getAttribute('data-key'),
})
