import { defineConfig } from 'vitest/config'

// Unit tests run in Node (pure logic + Dexie on fake-indexeddb). No DOM.
export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify('test'), __APP_BUILT__: JSON.stringify('test') },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
    setupFiles: ['src/test/setup.ts'],
  },
})
