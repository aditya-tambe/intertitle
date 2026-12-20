/**
 * Deterministic UUIDs. The same input string always gives the same v4-shaped UUID (FNV-1a, four seeds), so
 * two devices that import the same Letterboxd row make the same entry id, and the server stores it once.
 */
export function uuidFromString(s: string): string {
  const words: number[] = []
  for (let seed = 0; seed < 4; seed++) {
    let h = (0x811c9dc5 ^ Math.imul(seed + 1, 0x9e3779b1)) >>> 0
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0
    words.push(h)
  }
  const hex = words.map((w) => w.toString(16).padStart(8, '0')).join('').split('')
  hex[12] = '4'
  hex[16] = ((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16)
  const h = hex.join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}
