/** What to call the thing the app is running on: "phone" for touch, "computer" for a mouse or trackpad. */
export const deviceWord = (): 'phone' | 'computer' =>
  typeof matchMedia === 'function' && matchMedia('(hover: hover) and (pointer: fine)').matches ? 'computer' : 'phone'
