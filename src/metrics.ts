import { supported, excluded, type Building } from './model.ts'
export const configFile =
  /(^|\/)(?:[tj]sconfig(?:\.[^/]+)?\.json|package\.json|lcov\.info|pyproject\.toml|Cargo\.toml|requirements\.txt|go\.mod|[^/]+\.csproj)$/
export const include = (p: string) => configFile.test(p) || supported.test(p)
export function selected(path: string) {
  return include(path) && !excluded.test(path.replace(/(^|\/)coverage\/lcov\.info$/, '$1lcov.info'))
}
export function attachCoverage(files: Building[], text: string) {
  let found = 0
  for (const record of text.split('end_of_record')) {
    const path = record
      .match(/^SF:(.+)$/m)?.[1]
      .trim()
      .replaceAll('\\', '/')
    if (!path) continue
    const f = files
      .filter((f) => path === f.path || path.endsWith('/' + f.path))
      .sort((a, b) => b.path.length - a.path.length)[0]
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
  const incoming = new Set(files.flatMap((f) => f.imports))
  const stack: string[] = [],
    active = new Set<string>(),
    index = new Map<string, number>(),
    low = new Map<string, number>()
  function visit(p: string) {
    low.set(p, index.size)
    index.set(p, index.size)
    stack.push(p)
    active.add(p)
    for (const to of map.get(p)!.imports) {
      if (!map.has(to)) continue
      if (!index.has(to)) {
        visit(to)
        low.set(p, Math.min(low.get(p)!, low.get(to)!))
      } else if (active.has(to)) low.set(p, Math.min(low.get(p)!, index.get(to)!))
    }
    if (index.get(p) !== low.get(p)) return
    const cycle: string[] = []
    do {
      const k = stack.pop()!
      active.delete(k)
      cycle.push(k)
    } while (cycle.at(-1) !== p)
    if (cycle.length > 1) for (const k of cycle) map.get(k)!.cycle = cycle
  }
  for (const f of files) {
    f.orphan = !incoming.has(f.path)
    delete f.cycle
  }
  for (const f of files) if (!index.has(f.path)) visit(f.path)
}
