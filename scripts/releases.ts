// Regenerate the offline demo from verified npm release archives on a maintainer machine.
// Needs curl, tar and Node. No code from a downloaded package is executed.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Chronicle } from '../src/history.ts'
import { describe } from './source.ts'

const registry = JSON.parse(
  execFileSync('curl', ['-fsSL', 'https://registry.npmjs.org/three'], {
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
  }),
)
const history: Chronicle = { name: 'three.js', kind: 'releases', frames: [] }
const modules = ['core', 'math', 'animation', 'lights', 'loaders', 'objects']
const releases = [...Array.from({ length: 22 }, (_, i) => 80 + 5 * i), 187]
for (const release of releases) {
  const version = '0.' + release + '.0'
  const { gitHead, dist } = registry.versions[version]
  const tmp = mkdtempSync('.three-')
  try {
    const archive = join(tmp, 'source.tgz')
    execFileSync('curl', [
      '-fsSL',
      '--retry',
      '2',
      'https://registry.npmjs.org/three/-/three-' + version + '.tgz',
      '-o',
      archive,
    ])
    const [algo, integrity] = dist.integrity.split('-')
    if (createHash(algo).update(readFileSync(archive)).digest('base64') !== integrity)
      throw Error('Integrity mismatch for ' + version)
    execFileSync('tar', ['xzf', archive, '-C', tmp, ...modules.map((dir) => 'package/src/' + dir)])
    const root = join(tmp, 'package')
    const paths = new Set(
      readdirSync(join(root, 'src'), { recursive: true, encoding: 'utf8' })
        .filter((f) => f.endsWith('.js'))
        .map((f) => 'src/' + f.replaceAll('\\', '/'))
        .sort(),
    )
    const files = [...paths].map((p) => describe(p, readFileSync(join(root, p)), paths))
    if (!files.length || files.some((f) => f.functions === null))
      throw Error('Could not parse ' + version)
    history.frames.push({
      id: gitHead,
      title: 'Three.js r' + release,
      date: registry.time[version],
      files,
      skipped: 0,
    })
    console.log(version, files.length)
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
}
writeFileSync('public/releases.json', JSON.stringify(history) + '\n')
