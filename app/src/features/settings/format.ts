/** "1,284 entries": plural() with thousands separators, for the settings pages' counts. */
export const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-GB')} ${n === 1 ? one : many}`
