import test from 'node:test'
import assert from 'node:assert/strict'
import { gzipSync, strToU8 } from 'fflate'
import { metropolis, unpack } from '../src/catalog.ts'
import { markGraph } from '../src/metrics.ts'
import { isTest, volume, pack, radius, skyline, withoutTests } from '../src/scale.ts'
import type { Building } from '../src/model.ts'

test('area follows physical line count and packing leaves every coastline clear', () => {
  const radii = [0, 1, 100, 1000, 10000, 100000, 1000000].map(radius)
  assert.ok(radii.every((r, i) => !i || r > radii[i - 1]))
  assert.ok(Math.abs((radii[6] / radii[4]) ** 2 - 100) < 0.00001)
  const projects = Array.from({ length: 116 }, (_, i) => radii[i % 7])
  const spots = pack(projects)
  assert.deepEqual(spots, pack(projects))
  for (const [i, p] of spots.entries()) {
    assert.equal(p.r, projects[i])
    for (const q of spots.slice(0, i)) assert.ok(Math.hypot(p.x - q.x, p.z - q.z) > p.r + q.r + 1.5)
  }
})
test('test naming rules cover common folders, extensions and language conventions', () => {
  for (const path of [
    'test/data.cs',
    'Foo.IntegrationTests/Test.cs',
    'src/test/java/x.java',
    'ItemTests.cs',
    'tests/foo.rs',
    'test_sum.py',
    'auth_test.go',
    'a.spec.ts',
    'lib/__tests__/b.jsx',
    'src\\MyService.Tests\\Transport.cs',
  ])
    assert.ok(isTest(path), path)
  for (const path of [
    'Latest.cs',
    'src/Protests.ts',
    'context_testimonials.py',
    'src/Fixture.go',
    'Testament.java',
  ])
    assert.ok(!isTest(path), path)
})
test('a million-line snapshot round trips without losing tests, counts or file edges', () => {
  const city = metropolis()
  const { cities } = unpack(
    gzipSync(strToU8(JSON.stringify({ version: 1, owner: 'Demo', cities: [city] }))),
  )
  const actual = cities[0]
  assert.equal(actual.files.length, 5000)
  assert.deepEqual(volume(actual), { total: 1000000, tests: 300000, testFiles: 1500 })
  const model = skyline(actual.files, radius(1000000))
  assert.ok(model.length <= 290 && model.length > 21)
  assert.equal(
    model.reduce((n, f) => n + f.lines, 0),
    1000000,
  )
  assert.equal(
    model.reduce((n, f) => n + f.tests, 0),
    300000,
  )
  assert.equal(
    model.reduce((n, f) => n + f.files, 0),
    5000,
  )
  const reduced = withoutTests(actual)
  assert.equal(volume(reduced).total, 700000)
  assert.equal(reduced.files.length, 3500)
  assert.equal(volume(actual).total, 1000000)
  const paths = new Set(reduced.files.map((f) => f.path))
  assert.ok(reduced.files.every((f) => f.imports.every((p) => paths.has(p))))
})
test('a long graph does not rely on recursion or duplicate giant cycle lists', () => {
  const files: Building[] = Array.from({ length: 15000 }, (_, i) => ({
    path: String(i),
    imports: [String((i + 1) % 15000)],
    lines: 1,
    functions: 0,
  }))
  markGraph(files)
  assert.equal(files[0].cycleSize, 15000)
  assert.equal(files[14999].cycleSize, 15000)
  assert.ok(JSON.stringify(files).length < 2500000)
  files[14999].imports = []
  markGraph(files)
  assert.ok(files.every((f) => !f.cycle && !f.cycleSize))
  assert.equal(files[0].orphan, true)
})
