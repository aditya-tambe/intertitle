/** What to call the thing the app is running on: "phone" for touch, "computer" for a mouse or trackpad. */
export const deviceWord = (): 'phone' | 'computer' =>
  typeof matchMedia === 'function' && matchMedia('(hover: hover) and (pointer: fine)').matches ? 'computer' : 'phone'

/** iPhone or iPad (an iPad says it's a Mac, but a Mac has no touch screen). */
export const isIOS = (): boolean =>
  typeof navigator !== 'undefined' && (/iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1))
