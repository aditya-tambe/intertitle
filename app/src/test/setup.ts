// Gives Dexie a real IndexedDB in Node (fake-indexeddb). Each test file can
// call resetDb() from ./db to start clean.
import 'fake-indexeddb/auto'
