import test from 'node:test'
import assert from 'node:assert/strict'
import { gzipSync, zipSync, strToU8 } from 'fflate'
import { parseFile } from '../src/analyze.ts'
import { project } from '../src/project.ts'
import { attachCoverage, selected } from '../src/metrics.ts'
import { archive } from '../src/archive.ts'
import { tasks } from '../src/events.ts'
import { unpack } from '../src/catalog.ts'
import { shared } from '../src/islands.ts'

test('resolves JSONC aliases, workspace exports, transitive cycles and decisions', () => {
  const city = project(
    'App',
    new Map([
      ['tsconfig.json', '{"compilerOptions":{"paths":{"@/*":["src/*"],},},}'],
      ['src/a.ts', "import '@/b'; export const check=(a:boolean)=>a&&a?1:0"],
      ['src/b.ts', "import '@test/lib'"],
      [
        'pkgs/lib/package.json',
        '{"name":"@test/lib","exports":{".":{"import":"./src/index.js"}},"dependencies":{"three":"1"}}',
      ],
      ['pkgs/lib/src/index.ts', "import '@/a'"],
      ['src/helper.ts', 'export function helper(){}'],
    ]),
  )
  assert.equal(city.files.length, 4)
  assert.deepEqual(city.files[0].imports, ['src/b.ts'])
  assert.equal(city.files[0].cycle?.length, 3)
  assert.deepEqual(city.files[0].symbols, [{ name: 'check', line: 1, complexity: 3 }])
  assert.equal(city.files[3].orphan, true)
  assert.deepEqual(shared(city, city), ['three'])
  assert.equal(attachCoverage(city.files, 'SF:C:\\src\\a.ts\nDA:1,4\nDA:2,0\nend_of_record'), 1)
  assert.equal(city.files[0].coverage, 0.5)
  assert.equal(city.files[1].coverage, undefined)
})
test('keeps source line numbers and names across supported languages', () => {
  for (const [ext, source] of Object.entries({
    cs: 'public static int find(int id) { return id; }',
    py: 'async def find(key): pass',
    rs: 'pub fn find() -> usize { 3 }',
    go: 'func (m Store) find(x string) int { return 1 }',
    java: 'private static String find(int i) {return null;}',
    sql: 'CREATE OR REPLACE FUNCTION find() RETURNS INT',
    vue: '<script lang="ts">const find=(a:string)=>a</script>',
    svelte: '<script>export function find(){}</script>',
  })) {
    const f = parseFile('sample.' + ext, '\n' + source)
    assert.equal(f.symbols?.[0]?.name, 'find', ext)
    assert.equal(f.symbols[0].line, 2, ext)
  }
})
test('matches namespaces, local Python modules and Rust submodules', () => {
  const c = project(
    'test',
    new Map([
      ['a.cs', 'using Demo.Models;'],
      ['b.cs', 'namespace Demo.Models;'],
      ['pkg/main.py', 'from .model import find'],
      ['pkg/model.py', 'def find(): pass'],
      ['src/lib.rs', 'mod core;'],
      ['src/core.rs', 'pub fn check() {}'],
    ]),
  )
  assert.deepEqual(
    c.files.map((f) => f.imports),
    [['b.cs'], [], ['pkg/model.py'], [], ['src/core.rs'], []],
  )
})
test('imports repository archives without source and rejects malformed maps', () => {
  const zip = zipSync({
    'folder/a.ts': strToU8("export const a='hidden local data'"),
    'folder/.env': strToU8('A=hidden'),
    'folder/vendor/app.py': strToU8('hidden'),
    'folder/coverage/lcov.info': strToU8('SF:a.ts\nDA:1,1\nend_of_record'),
  })
  assert.ok(!selected('.env'))
  const c = archive('repo', zip)
  assert.equal(c.files.length, 1)
  assert.equal(c.files[0].coverage, 1)
  const encoded = JSON.stringify({ version: 1, owner: 'user', cities: [c] })
  assert.ok(!encoded.includes('hidden'))
  assert.deepEqual(unpack(gzipSync(strToU8(encoded))).cities[0], c)
  c.files[0].imports.push('bad.ts')
  assert.throws(() =>
    unpack(gzipSync(strToU8(JSON.stringify({ version: 1, owner: 'x', cities: [c] })))),
  )
})
test('normalizes agent dispatches, changed paths, permits and project-wide CI errors', () => {
  const events = [{ kind: 'user_message', threadId: 'a', payload: { mode: 'write', to: 'Ada' } }]
  assert.equal(tasks({ events })[0].state, 'work')
  const result = tasks({
    events: [
      ...events,
      {
        kind: 'agent_message',
        threadId: 'a',
        actor: 'agent:Ada',
        payload: { changes: [{ path: 'app\\foo.ts', added: 4 }] },
      },
    ],
  })
  assert.equal(result.length, 1)
  assert.deepEqual(result[0].paths, ['app/foo.ts'])
  assert.equal(result[0].actor, 'Ada')
  assert.equal(tasks({ pull_request: { number: 4, state: 'open' } })[0].state, 'proposal')
  assert.equal(tasks({ number: 5, merged_at: '2025-03-01' })[0].state, 'merged')
  const failure = tasks({ workflow_runs: [{ name: 'Tests', conclusion: 'failure' }] })[0]
  assert.equal(failure.state, 'failed')
  assert.deepEqual(failure.paths, [])
})
