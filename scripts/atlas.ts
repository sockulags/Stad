import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { homedir } from 'node:os'
import { gzipSync } from 'node:zlib'
import type { City } from '../src/model.ts'
import { listRepos, readCity } from './github.ts'
if (process.argv.includes('--login'))
  execFileSync('gh', ['auth', 'login', '--web', '--hostname', 'github.com'], { stdio: 'inherit' })
const { owner, list } = listRepos()
const selection = process.argv.slice(2).filter((a) => !a.startsWith('--'))
const repos = list.filter((r: { name: string }) => !selection.length || selection.includes(r.name))
if (!repos.length) throw Error('Inga matchande repon.')
const cities: City[] = []
for (const repo of repos) {
  const city = readCity(repo, process.argv.includes('--activity'))
  cities.push(city)
  console.log(cities.length + '/' + repos.length, city.files.length, city.issue ?? '')
}
const out = resolve(process.env.STAD_OUTPUT ?? join(homedir(), owner + '.stad'))
writeFileSync(out, gzipSync(JSON.stringify({ version: 1, owner, cities })), {
  flag: 'wx',
  mode: 0o600,
})
console.log(
  out,
  cities.length,
  'repon',
  cities.reduce((n, c) => n + c.files.length, 0),
  'filer',
)
