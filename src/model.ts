export type SymbolInfo = { name: string; line: number; complexity: number }
export type Building = {
  namespace?: string
  complexity?: number
  symbols?: SymbolInfo[]
  coverage?: number
  cycle?: string[]
  cycleSize?: number
  limitedImports?: boolean
  orphan?: boolean

  digest?: string
  path: string
  lines: number
  functions: number | null
  imports: string[]
}

export type City = {
  name: string
  files: Building[]
  skipped: number
  demo?: boolean
  sample?: boolean
  localFolder?: boolean
  dependencies?: string[]
  updated?: string
  private?: boolean
  primary?: string
  agentEvents?: import('./events.ts').Task[]
  size?: number
  issue?: string
}

export const palette = [
  '#41e2cc',
  '#a38bff',
  '#ffae62',
  '#62afff',
  '#ff7ba0',
  '#bddf70',
  '#f0d166',
  '#78dafa',
]

export const supported = /\.(?:[cm]?[jt]sx?|java|cs|py|rs|go|sql|vue|svelte)$/i
export const excluded =
  /(^|\/)(node_modules|dist|build|coverage|vendor|out|target|obj|bin|venv|__pycache__|\.[^/]+)\/|\.min\.js$|\.d\.[cm]?ts$/

export function parent(path: string) {
  return path.slice(0, Math.max(0, path.lastIndexOf('/')))
}

// Remove shared wrappers like src/ before grouping by the first distinct folder.
export function districts(files: Building[]) {
  const paths = files.map((f) => f.path.split('/'))
  let i = 0
  while (paths.length && paths.every((p) => p.length > i + 1 && p[i] === paths[0][i])) i++
  const groups = new Map<string, Building[]>()
  files.forEach((f, j) => {
    const key = paths[j].length > i + 1 ? paths[j][i] : '.'
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key)!.push(f)
  })
  let entries = [...groups].sort(([a], [b]) => a.localeCompare(b, 'en'))
  if (entries.length > palette.length) {
    entries.sort((a, b) => b[1].length - a[1].length)
    const rest = entries.splice(palette.length - 1)
    entries.push(['Övriga mappar', rest.flatMap(([, items]) => items)])
  }
  return entries.map(([name, items], id) => ({
    name: name === '.' ? 'Rotfiler' : name,
    color: palette[id],
    items,
    id,
  }))
}
export type District = ReturnType<typeof districts>[number]
