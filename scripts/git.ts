import { execFileSync } from 'node:child_process'
import { basename, join, resolve } from 'node:path'
import { lstatSync, readFileSync, realpathSync } from 'node:fs'
import { digest, limit, maxBytes } from './source.ts'
import { selected as accept, configFile } from '../src/metrics.ts'
import { linkProject } from '../src/project.ts'
import { parseFile } from '../src/analyze.ts'
import type { Building } from '../src/model.ts'
import type { Chronicle, Revision } from '../src/history.ts'

type Entry = { path: string; key: string; size: number }
function parse(path: string, content: Buffer) {
  // Git can check out platform-specific line endings.
  const text = content.toString('utf8').replaceAll('\r\n', '\n')
  if (configFile.test(path)) return text
  return { ...parseFile(path, text), digest: digest(text) }
}

function link(entries: Entry[], get: (e: Entry) => Building | string) {
  const files: Building[] = [],
    configs = new Map<string, string>()
  for (const entry of entries) {
    const value = get(entry)
    if (typeof value === 'string') configs.set(entry.path, value)
    else files.push(value)
  }
  return linkProject(files, configs).files
}
export function repository(directory: string, count = 24) {
  const root = realpathSync(directory)
  function git(args: string[], input?: string) {
    return execFileSync(
      'git',
      ['--no-optional-locks', '-c', 'core.fsmonitor=false', '-C', root, ...args],
      {
        input,
        stdio: ['pipe', 'pipe', 'pipe'],
        maxBuffer: 48 * 1024 * 1024,
        timeout: 30000,
        env: { ...process.env, GIT_NO_LAZY_FETCH: '1', GIT_TERMINAL_PROMPT: '0' },
      },
    )
  }
  if (realpathSync(git(['rev-parse', '--show-toplevel']).toString().trimEnd()) !== root)
    throw Error('Välj rotmappen i ett Git-repo.')
  const tracked = new Map<string, Building | string>()
  const local = new Map<string, { key: string; parsed: Building | string }>()
  let commits: Revision[] = []
  let cached: { history: Chronicle; tag: string } | undefined

  function revision(id: string): Revision {
    const [date, title] = git(['show', '--no-patch', '--format=%cI%x00%s', id])
      .toString()
      .trimEnd()
      .split('\0')
    const all: Entry[] = []
    for (const line of git(['ls-tree', '-rlz', id]).toString().split('\0')) {
      const tab = line.indexOf('\t')
      if (tab < 0) continue
      const path = line.slice(tab + 1)
      const [mode, , key, size] = line.slice(0, tab).split(/\s+/)
      if (mode.startsWith('100') && accept(path)) all.push({ path, key, size: Number(size) })
    }
    const selected = all
      .filter((e) => e.size <= maxBytes)
      .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
      .slice(0, limit)

    const keyOf = (e: Entry) => e.key + ' ' + e.path
    // Read only previously unseen blobs, bounded batches, no worktree checkouts.
    const pending = selected.filter((e) => !tracked.has(keyOf(e)))
    for (let start = 0; start < pending.length; start += 32) {
      const batch = pending.slice(start, start + 32)
      const buffer = git(['cat-file', '--batch'], batch.map((e) => e.key + '\n').join(''))
      let offset = 0
      for (const entry of batch) {
        const header = buffer.indexOf(10, offset)
        if (
          header < 0 ||
          buffer.toString('ascii', offset, header) !== entry.key + ' blob ' + entry.size
        )
          throw Error('Git kunde inte läsa ' + entry.path)
        const content = buffer.subarray(header + 1, header + 1 + entry.size)
        tracked.set(keyOf(entry), parse(entry.path, content))
        offset = header + 2 + entry.size
      }
    }
    const files = link(selected, (e) => tracked.get(keyOf(e))!)
    return {
      id,
      title: (title || 'Utan rubrik').slice(0, 180),
      date,
      files,
      skipped: all.length - selected.length,
    }
  }

  return function read() {
    const head = git(['rev-parse', '--verify', 'HEAD']).toString().trim()
    if (commits.at(-1)?.id !== head) {
      const ids = git(['rev-list', '--first-parent', '--max-count=' + count, head])
        .toString()
        .trim()
        .split('\n')
        .reverse()
      commits = ids.map((id) => commits.find((rev) => rev.id === id) ?? revision(id))
      tracked.clear()
    }
    const entries: Entry[] = []
    let skipped = 0
    const names = git(['ls-files', '--cached', '--others', '--exclude-standard', '-z'])
      .toString()
      .split('\0')
    for (const path of [...new Set(names)].sort()) {
      if (!accept(path)) continue
      try {
        const file = join(root, path)
        const info = lstatSync(file)
        if (!info.isFile() || resolve(realpathSync(file)) !== file) continue
        if (info.size > maxBytes || entries.length >= limit) {
          skipped++
          continue
        }
        entries.push({
          path,
          key: [info.mtimeMs, info.ctimeMs, info.size, info.ino].join('/'),
          size: info.size,
        })
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') skipped++
      }
    }
    const tag = digest(JSON.stringify([head, entries, skipped]))
    if (cached?.tag === tag) return cached
    const paths = new Set(entries.map((e) => e.path))
    for (const path of local.keys()) if (!paths.has(path)) local.delete(path)
    const files = link(entries, ({ path, key }) => {
      if (local.get(path)?.key !== key)
        local.set(path, { key, parsed: parse(path, readFileSync(join(root, path))) })
      return local.get(path)!.parsed
    })
    const current = {
      id: 'live',
      title: 'Arbetsmapp',
      date: new Date().toISOString(),
      files,
      skipped,
    }
    const history: Chronicle = { name: basename(root), kind: 'git', frames: [...commits, current] }
    cached = { history, tag }
    return cached
  }
}
