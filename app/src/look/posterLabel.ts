/**
 * The spoken name of a poster card. The card's link label replaces everything printed on it, so it has to
 * carry every fact the card shows: the flag ("tonight"), the stars, the marks and the sub line.
 */
export interface PosterLabelParts {
  title: string
  year?: string | number | null
  isTv?: boolean
  stars?: number
  liked?: boolean
  rewatch?: boolean
  flag?: string
  sub?: string
}

export function posterLabel({ title, year, isTv, stars, liked, rewatch, flag, sub }: PosterLabelParts): string {
  const bits = [title]
  if (year) bits.push(String(year))
  if (isTv) bits.push('series')
  if (flag) bits.push(flag)
  if (stars) bits.push(`rated ${stars} of 5`)
  if (liked) bits.push('loved')
  if (rewatch) bits.push('rewatch')
  if (sub) bits.push(sub)
  return bits.join(', ')
}
