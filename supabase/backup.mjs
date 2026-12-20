/**
 * Backs up the sync database to this computer, and puts a backup back. How to use it: README.md, "Backups".
 *
 *   npm run backup                           save backups/love-cinema-<time>.json.gz, keep the newest 30
 *   npm run restore -- <file>                say what the file holds and what is missing from the database
 *   npm run restore -- <file> --yes          add the missing rows
 *
 * A restore only ever adds rows that aren't there. It never changes or deletes one, so it can't make things worse.
 * Files hold everyone's diary, email and password hash: keep them private (backups/ is git-ignored).
 */
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync, gzipSync } from 'node:zlib'
import postgres from 'postgres'

const HERE = import.meta.dirname
const KEEP = 30
/** In the order a restore needs them: accounts before the rows that point at them. */
const TABLES = ['auth.users', 'auth.identities', 'public.profiles', 'public.entries', 'public.watchlist']

const stop = (msg) => {
  console.error(msg)
  process.exit(1)
}

try {
  process.loadEnvFile(join(HERE, '.env'))
} catch {
  /* no .env: the variable may be set in the shell */
}
const DIR = process.env.BACKUP_DIR || join(HERE, 'backups')
const url = process.env.SUPABASE_DB_URL
if (!url) stop('SUPABASE_DB_URL is not set. Copy supabase/.env.example to supabase/.env and fill it in.')
const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url)
const sql = postgres(url, { max: 1, ssl: local ? false : 'require', connect_timeout: 20, onnotice: () => {} })

const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`

async function save() {
  // one snapshot, so a diary written to meanwhile can't be half in the file
  const tables = await sql.begin('isolation level repeatable read read only', async (tx) => {
    const out = {}
    for (const t of TABLES) out[t] = (await tx.unsafe(`select to_jsonb(t) as row from ${t} t`)).map((r) => r.row)
    return out
  })
  mkdirSync(DIR, { recursive: true })
  const at = new Date().toISOString()
  const file = join(DIR, `love-cinema-${at.slice(0, 19).replaceAll(':', '-')}.json.gz`)
  // written aside first: a run cut short never leaves half a backup under a good name
  writeFileSync(`${file}.part`, gzipSync(JSON.stringify({ app: 'love-cinema', version: 1, at, tables })))
  renameSync(`${file}.part`, file)
  const old = readdirSync(DIR).filter((f) => /^love-cinema-.*\.json\.gz$/.test(f)).sort().slice(0, -KEEP)
  for (const f of old) rmSync(join(DIR, f))
  console.log(`saved ${file}`)
  for (const t of TABLES) console.log(`  ${t}: ${plural(tables[t].length, 'row')}`)
}

async function restore(file, yes) {
  if (!file) stop('Which file? npm run restore -- backups/<file>')
  const b = JSON.parse(gunzipSync(readFileSync(file)).toString('utf8'))
  if (b.app !== 'love-cinema' || b.version !== 1) stop(`${file} is not a backup made by this script.`)
  console.log(`backup from ${b.at}`)
  const ROLLBACK = new Error('dry run')
  // all or nothing. Without --yes the same work runs and is rolled back, so the counts are real.
  await sql
    .begin(async (tx) => {
      for (const t of TABLES) {
        const rows = b.tables[t] ?? []
        const [schema, name] = t.split('.')
        // generated columns can't be written; columns the file doesn't know keep their defaults
        const known = new Set(rows.flatMap((r) => Object.keys(r)))
        const cols = (await tx`
          select column_name as c from information_schema.columns
          where table_schema = ${schema} and table_name = ${name} and is_generated = 'NEVER'
          order by ordinal_position`).map((r) => r.c).filter((c) => known.has(c))
        let added = 0
        for (let i = 0; i < rows.length; i += 500) {
          const list = cols.map((c) => `"${c.replaceAll('"', '""')}"`).join(', ')
          const res = await tx.unsafe(
            `insert into ${t} (${list}) select ${list} from jsonb_populate_recordset(null::${t}, $1::text::jsonb) on conflict do nothing`,
            [JSON.stringify(rows.slice(i, i + 500))],
          )
          added += res.count
        }
        console.log(`  ${t}: ${rows.length} in the file, ${added} ${yes ? 'added' : 'missing from the database'}`)
      }
      if (!yes) throw ROLLBACK
    })
    .catch((e) => {
      if (e !== ROLLBACK) throw e
      console.log('nothing was changed. Run it again with --yes to add the missing rows.')
    })
}

const [cmd, ...args] = process.argv.slice(2)
try {
  if (cmd === 'save') await save()
  else if (cmd === 'restore') await restore(args.find((a) => !a.startsWith('--')), args.includes('--yes'))
  else stop('Use: npm run backup, or npm run restore -- <file>')
} catch (e) {
  // the message only: the error object can carry the connection details
  console.error(`failed: ${e.message}`)
  process.exitCode = 1
} finally {
  await sql.end({ timeout: 5 })
}
