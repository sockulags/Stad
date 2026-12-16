import test from 'node:test'
import assert from 'node:assert/strict'
import { profile } from '../src/profile.ts'

test('stack pairs respect direction, longest matching path and recursion', () => {
  const nodes = [
    'node:main',
    'file:///repo/src/a.ts',
    'file:///repo/src/b%20b.ts?dev',
    'file:///repo/src/a.ts',
    'file:///repo/src/b%20b.ts?dev',
  ].map((url, id) => ({ id, callFrame: { url }, children: id < 4 ? [id + 1] : [] }))
  const paths = new Set(['src/a.ts', 'src/b b.ts', 'a.ts'])
  const result = profile({ nodes, samples: [0, 1, 2, 4, 4] }, paths)
  assert.deepEqual(result, {
    matched: 3,
    total: 5,
    flows: [
      { from: 'src/a.ts', to: 'src/b b.ts', count: 3 },
      { from: 'src/b b.ts', to: 'src/a.ts', count: 2 },
    ],
  })
})
test('unmatched frames are not bridged and malformed profiles are rejected', () => {
  const nodes = ['a.js', 'ext.js', 'b.js'].map((url, id) => ({
    id,
    callFrame: { url },
    children: id < 2 ? [id + 1] : [],
  }))
  const paths = new Set(['a.js', 'b.js'])
  assert.equal(profile({ nodes, samples: [2] }, paths).matched, 0)
  assert.throws(() => profile({}, paths))
  nodes[2].children = [0]
  assert.throws(() => profile({ nodes, samples: [1] }, paths))
})
