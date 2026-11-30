import { db } from '../db/db'

/** Clear every table (call in beforeEach). */
export async function resetDb() {
  await Promise.all(db.tables.map((t) => t.clear()))
}
