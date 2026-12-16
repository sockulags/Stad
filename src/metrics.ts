import { supported, excluded, type Building } from './model.ts'
export const configFile =
  /(^|\/)(?:[tj]sconfig(?:\.[^/]+)?\.json|package\.json|lcov\.info|pyproject\.toml|Cargo\.toml|requirements\.txt|go\.mod|[^/]+\.csproj)$/
export const include = (p: string) => configFile.test(p) || supported.test(p)
export function selected(path: string) {
  return include(path) && !excluded.test(path.replace(/(^|\/)coverage\/lcov\.info$/, '$1lcov.info'))
}
export function attachCoverage(files: Building[], text: string) {
  const paths = new Map(files.map((f) => [f.path, f]))
  let found = 0
  for (const record of text.split('end_of_record')) {
    const path = record
      .match(/^SF:(.+)$/m)?.[1]
      .trim()
      .replaceAll('\\', '/')
    if (!path) continue
    let key = path
    while (!paths.has(key) && key.includes('/')) key = key.slice(key.indexOf('/') + 1)
    const f = paths.get(key)
    if (!f) continue
    const lines = [...record.matchAll(/^DA:\d+,(\d+)/gm)]
    if (lines.length) {
      f.coverage = lines.filter((m) => Number(m[1]) > 0).length / lines.length
      found++
    }
  }
  return found
}

// Tarjan's algorithm identifies entire cycles, including indirect imports.
export function markGraph(files: Building[]) {
  const map = new Map(files.map((f) => [f.path, f]))
  for (const f of files) {
    f.orphan = true
    delete f.cycle
    delete f.cycleSize
  }
  for (const f of files)
    for (const path of f.imports) {
      const target = map.get(path)
      if (target) target.orphan = false
    }
  const stack: Building[] = [],
    active = new Set<Building>(),
    index = new Map<Building, number>(),
    low = new Map<Building, number>()
  // A generated dependency chain may be deeper than the JS call stack.
  const calls: { file: Building; next: number }[] = []
  function start(file: Building) {
    low.set(file, index.size)
    index.set(file, index.size)
    stack.push(file)
    active.add(file)
    calls.push({ file, next: 0 })
  }
  for (const root of files) {
    if (index.has(root)) continue
    start(root)
    while (calls.length) {
      const frame = calls.at(-1)!
      const file = frame.file
      if (frame.next < file.imports.length) {
        const to = map.get(file.imports[frame.next++])
        if (to && !index.has(to)) start(to)
        else if (to && active.has(to)) low.set(file, Math.min(low.get(file)!, index.get(to)!))
        continue
      }
      calls.pop()
      const parent = calls.at(-1)?.file
      if (parent) low.set(parent, Math.min(low.get(parent)!, low.get(file)!))
      if (index.get(file) !== low.get(file)) continue
      const group: Building[] = []
      do {
        const item = stack.pop()!
        active.delete(item)
        group.push(item)
      } while (group.at(-1) !== file)
      if (group.length > 1) {
        // Avoid quadratic JSON expansion when exporting a large SCC.
        const names = group.length <= 64 ? group.map((f) => f.path) : undefined
        for (const member of group) {
          if (names) member.cycle = names
          else member.cycleSize = group.length
        }
      }
    }
  }
}
