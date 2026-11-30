/** The danger zone's typed confirmation. */
export const ERASE_WORD = 'ERASE'

/** Case and surrounding spaces don't matter. */
export const eraseConfirmed = (typed: string) => typed.trim().toUpperCase() === ERASE_WORD
