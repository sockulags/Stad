import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { repository } from '../scripts/git.ts'
import { plan, changes } from '../src/history.ts'

test('a read-only snapshot of first-parent history resolves imports per revision and detects edits', (t) => {
  const root = mkdtempSync('.git-fixture-')
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const git = (...args: string[]) =>
    execFileSync('git', ['-C', root, ...args], { encoding: 'utf8' }).trim()
  git('init', '-q', '-b', 'main')
  git('config', 'user.name', 'Test')
  git('config', 'user.email', 'test@localhost')
  const write = (path: string, body: string) => writeFileSync(join(root, path), body)
  write('main.ts', "import './new file'")
  write('.gitignore', 'ignore.ts')
  write('ignore.ts', 'throw Error("ignored")')
  const commit = (name: string) => {
    git('add', '.')
    git('commit', '-qm', name)
  }
  commit('Start')
  write('new file.ts', 'const secret = "secret-marker"')
  commit('Lägg till')
  const read = repository(root)
  const [first, second, working] = read().history.frames
  assert.deepEqual(first.files[0].imports, [])
  assert.deepEqual(second.files[0].imports, ['new file.ts'])
  assert.deepEqual(changes(second.files, working.files), [])
  assert.deepEqual(changes(first.files, second.files), [
    { path: 'new file.ts', kind: 'added', delta: 1 },
  ])
  assert.ok(!JSON.stringify(read()).includes('secret-marker'))
  write('new file.ts', 'export const x=3')
  const live = read().history.frames.at(-1)!
  assert.deepEqual(changes(second.files, live.files), [
    { path: 'new file.ts', kind: 'changed', delta: 0 },
  ])
  rmSync(join(root, 'new file.ts'))
  write('tall.ts', '// line\n'.repeat(50))
  const status = git('status', '--porcelain')
  const { history } = read()
  assert.equal(git('status', '--porcelain'), status)
  const diff = changes(second.files, history.frames.at(-1)!.files)
  assert.deepEqual(
    diff.map((c) => c.kind),
    ['added', 'removed'],
  )
  const map = plan(history.frames)
  const positions = history.frames.map((frame) =>
    map
      .at(frame)
      .flatMap((b) => b.lots)
      .find((l) => l.file.path === 'main.ts')!,
  )
  assert.equal(new Set(positions.map((l) => [l.x, l.z, l.h].join(','))).size, 1)
  commit('Tredje')
  assert.equal(read().history.frames.at(-2)?.title, 'Tredje')
  assert.equal(repository(root, 1)().history.frames.length, 2)
})

test('live edits rescale unusually tall files without changing addresses', () => {
  const frame = {
    id: 'live',
    title: 'Worktree',
    date: '',
    skipped: 0,
    files: ['a.ts', 'b.ts', 'c.ts', 'd.ts'].map((path, i) => ({
      path,
      lines: 1 + i,
      imports: [],
      functions: 1,
    })),
  }
  const map = plan([frame])
  const original = map.blocks[0].lots.find((l) => l.file.path === 'a.ts')!
  frame.files[0].lines = 10000
  const current = plan([frame], map.blocks).at(frame)[0].lots[0]
  assert.equal(current.file.path, 'a.ts')
  assert.deepEqual([current.x, current.z], [original.x, original.z])
  assert.ok(current.h > original.h && current.h < 9)
})
