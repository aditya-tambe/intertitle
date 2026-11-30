// Rebuilds letterboxd-sample.zip from the CSVs in ./letterboxd-sample (run from app/):
//   node src/features/data/__fixtures__/make-zip.mjs
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { zipSync } from 'fflate'

const here = fileURLToPath(new URL('.', import.meta.url))
const root = join(here, 'letterboxd-sample')
const files = {}
const walk = (dir) => {
  for (const name of readdirSync(dir).sort()) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p)
    else files[relative(root, p).split(sep).join('/')] = [new Uint8Array(readFileSync(p)), { mtime: new Date('2026-11-30T12:00:00Z') }]
  }
}
walk(root)
writeFileSync(join(here, 'letterboxd-sample.zip'), zipSync(files, { level: 6 }))
console.log('wrote letterboxd-sample.zip:', Object.keys(files).join(', '))
