import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs'
import { markGraph } from '../src/metrics.ts'
import { project } from '../src/project.ts'
import { analyze } from '../src/analyze.ts'
import type { City } from '../src/model.ts'

const root = 'node_modules/three/'
const modules = ['core', 'math', 'animation', 'lights', 'loaders', 'objects']
const paths = new Set(
  modules
    .flatMap((name) =>
      readdirSync(root + 'src/' + name, { recursive: true, encoding: 'utf8' })
        .filter((f) => f.endsWith('.js'))
        .map((f) => 'src/' + name + '/' + f.replaceAll('\\', '/')),
    )
    .sort(),
)
const files = [...paths].map((path) => analyze(path, readFileSync(root + path, 'utf8'), paths))
if (!files.length || files.some((f) => f.functions === null))
  throw Error('Kontrollera Three.js-källan')
markGraph(files)
const demo: City = { name: 'three.js', files, skipped: 0, demo: true }
mkdirSync('public', { recursive: true })
writeFileSync('public/demo.json', JSON.stringify(demo))
console.log(
  'Three.js:',
  files.length,
  'filer,',
  files.flatMap((f) => f.imports).length,
  'lokala beroenden',
)

const local = new Map(
  readdirSync('src')
    .filter((p) => p.endsWith('.ts'))
    .map((p) => ['src/' + p, readFileSync('src/' + p, 'utf8')]),
)
local.set('package.json', readFileSync('package.json', 'utf8'))
writeFileSync('public/stad.json', JSON.stringify(project('Stad', local)))
