import { canStand, Walker } from '../src/walk.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { analyze } from '../src/analyze.ts'
import { districts, excluded, palette, type Building } from '../src/model.ts'
import { layout } from '../src/layout.ts'

test('resolves relative imports, barrel files, re-exports, dynamic import and require only once', () => {
  const paths = new Set([
    'src/ui/index.ts',
    'src/main.ts',
    'src/util.mts',
    'src/model.ts',
    'lib/index.js',
    'src/color.tsx',
  ])
  const f = analyze(
    'src/main.ts',
    `
 import './ui'
 import './ui/index.js'
 import type {User} from './model.js'
 import 'external'
 export {red} from './color'
 const load=()=>import('./util.mjs')
 require('../lib')
 import './missing'
 // import './fake'
 `,
    paths,
  )
  assert.deepEqual(f.imports, [
    'lib/index.js',
    'src/color.tsx',
    'src/model.ts',
    'src/ui/index.ts',
    'src/util.mts',
  ])
  assert.equal(f.functions, 1)
})

test('counts lines, implementations and JSX callbacks without executing code', () => {
  const f = analyze(
    'src/App.tsx',
    'throw Error("must not execute")\r\nfunction App(){return <button onClick={()=>1}/> }\r\nclass C{ f():void{} }\r\n',
    new Set(),
  )
  assert.equal(f.lines, 3)
  assert.equal(f.functions, 3)
  assert.equal(analyze('empty.js', '', new Set()).lines, 0)
})

test('syntax errors retain the file with explicitly missing statistics', () => {
  assert.deepEqual(analyze('error.ts', 'const = ', new Set()), {
    path: 'error.ts',
    lines: 1,
    functions: null,
    imports: [],
  })
})
test('excludes common generated code, declarations and hidden folders', () => {
  for (const path of [
    'build/app.js',
    'abc/node_modules/src/a.ts',
    'lib/file.min.js',
    '.git/app.js',
    'src/a.d.ts',
  ])
    assert.ok(excluded.test(path))
  assert.ok(!excluded.test('src/building/index.ts'))
})
function file(path: string, lines = 1): Building {
  return { path, lines, functions: 0, imports: [] }
}
test('the first distinct directory determines each district', () => {
  const groups = districts([file('src/a/foo.js'), file('src/b/index.js')])
  assert.deepEqual(
    groups.map((g) => g.name),
    ['a', 'b'],
  )
})
test('deterministic layout keeps every file and prevents overlapping towers', () => {
  const files = Array.from({ length: 150 }, (_, i) => file('dir' + (i % 12) + '/' + i + '.js', i))
  const blocks = layout(districts(files))
  assert.equal(blocks.length, palette.length)
  const lots = blocks.flatMap((b) => b.lots)
  assert.deepEqual(new Set(lots.map((l) => l.file)), new Set(files))
  assert.deepEqual(layout(districts(files)), blocks)
  for (const a of lots)
    for (const b of lots) {
      if (a === b) continue
      if (a.file.lines > b.file.lines) assert.ok(a.h > b.h)
      assert.ok(Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z)) > (a.w + b.w) / 2)
    }
})

test('the street camera spawns on a road and cannot enter buildings or leave the map', () => {
  const blocks = layout(districts([file('a/main.ts'), file('b/other.ts')]))
  const walker = new Walker()
  walker.start(blocks)
  const p = walker.camera.position
  assert.ok(canStand(blocks, p.x, p.z))
  const lot = blocks[0].lots[0]
  assert.ok(!canStand(blocks, lot.x, lot.z))
  assert.ok(!canStand(blocks, 1000, 0))
  const initial = p.clone()
  walker.keys.add('KeyW')
  for (let i = 0; i < 200; i++) {
    walker.step(0.08)
    assert.ok(canStand(blocks, p.x, p.z))
  }
  assert.ok(p.distanceTo(initial) > 1)
})
