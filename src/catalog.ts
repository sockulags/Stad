import { snapshotLimits } from './scale.ts'
import { markGraph } from './metrics.ts'
import { gunzipSync } from 'fflate'
import type { City } from './model.ts'
import { language } from './languages.ts'
import { hash } from './layout.ts'

export type Catalog = { owner: string; cities: City[] }
export function unpack(bytes: Uint8Array): Catalog {
  if (bytes.byteLength < 18 || bytes.byteLength > 25 * 1024 * 1024) throw Error('Storlek')
  const size = new DataView(bytes.buffer, bytes.byteOffset).getUint32(bytes.length - 4, true)
  if (!size || size > 80 * 1024 * 1024) throw Error('Storlek')
  const doc = JSON.parse(new TextDecoder().decode(gunzipSync(bytes, { out: new Uint8Array(size) })))
  const { owner, cities } = doc as Catalog
  if (
    doc.version !== 1 ||
    typeof owner !== 'string' ||
    !Array.isArray(cities) ||
    !cities.length ||
    cities.length > 1000
  )
    throw Error('Karta')
  for (const city of cities) {
    if (city?.primary != null && typeof city.primary !== 'string') throw Error('Språk')
    if (
      !city ||
      typeof city.name !== 'string' ||
      !Array.isArray(city.files) ||
      city.files.length > snapshotLimits.files ||
      !Number.isSafeInteger(city.skipped)
    )
      throw Error('Projekt')
    const paths = new Set(city.files.map((f) => f.path))
    if (
      paths.size !== city.files.length ||
      city.files.some(
        (f) =>
          !f.path ||
          typeof f.path !== 'string' ||
          !Number.isSafeInteger(f.lines) ||
          f.lines < 0 ||
          f.lines > 1000000 ||
          !(f.functions === null || (Number.isSafeInteger(f.functions) && f.functions >= 0)) ||
          !Array.isArray(f.imports) ||
          !f.imports.every((v) => paths.has(v)) ||
          (f.symbols !== undefined &&
            (!Array.isArray(f.symbols) ||
              !f.symbols.every(
                (s) => typeof s.name === 'string' && Number.isSafeInteger(s.line),
              ))) ||
          (f.cycle !== undefined &&
            (!Array.isArray(f.cycle) || !f.cycle.every((p) => paths.has(p)))),
      )
    )
      throw Error('Fil')
    if (
      city.dependencies !== undefined &&
      (!Array.isArray(city.dependencies) || !city.dependencies.every((d) => typeof d === 'string'))
    )
      throw Error('Paket')
    if (
      city.agentEvents !== undefined &&
      (!Array.isArray(city.agentEvents) ||
        !city.agentEvents.every(
          (t) =>
            typeof t.actor === 'string' &&
            typeof t.title === 'string' &&
            Array.isArray(t.paths) &&
            t.paths.every((p) => typeof p === 'string'),
        ))
    )
      throw Error('Aktivitet')
  }
  return { owner, cities }
}
export function exampleCities(base: City) {
  const demos: City[] = []
  for (const [name, ext, days, count] of [
    ['Lunden', 'py', 270, 27],
    ['Kajen', 'cs', 4, 48],
    ['Fyren', 'rs', 24, 22],
    ['Sundet', 'go', 63, 41],
    ['Arkivet', 'sql', 330, 18],
    ['Verket', 'java', 6, 36],
  ] as const) {
    const files = Array.from({ length: count }, (_, i) => {
      const section = ['core', 'data', 'api'][i % 3]
      const mod = [
        'Search',
        'Index',
        'Store',
        'Port',
        'Filter',
        'Model',
        'Signal',
        'Session',
        'Router',
        'Import',
        'Render',
        'Query',
        'Config',
        'Sync',
        'Route',
        'Job',
      ][Math.floor(i / 3)]
      const path = section + '/' + mod + '.' + ext
      const seed = hash(name + path),
        lines = Math.round(
          (55 + (seed % 610)) * { py: 0.28, cs: 1, rs: 0.65, go: 1.9, sql: 0.14, java: 3.1 }[ext],
        )
      const symbols = Array.from({ length: 2 + (seed % 5) }, (_, k) => ({
        name: ['init', 'parse', 'load', 'validate', 'process', 'save'][k] + mod,
        line: Math.min(lines, 6 + k * Math.floor(lines / 8)),
        complexity: 1 + ((seed >>> (3 * k)) % 12),
      }))
      return {
        path,
        lines,
        functions: symbols.length,
        symbols,
        imports: [] as string[],
        coverage: ((seed % 97) + 4) / 100,
        complexity: symbols.reduce((n, f) => n + f.complexity, 0),
      }
    })
    files.forEach((f, i) => {
      if (i > 0) f.imports.push(files[Math.floor(i / 2)].path)
    })
    files[0].imports.push(files[1].path)

    markGraph(files)
    demos.push({
      name,
      files,
      skipped: 0,
      primary: language(files[0].path),
      updated: new Date(Date.now() - days * 86400000).toISOString(),
      dependencies: ['demo-sdk', days % 2 ? 'demo-cache' : 'demo-db'],
      sample: true,
      agentEvents: [
        { actor: 'Nova', title: 'Indexerare', state: 'work', paths: [files[2].path] },
        { actor: 'Atlas', title: '#14 Importflöde', state: 'proposal', paths: [files[8].path] },
        { actor: 'CI', title: 'Integrationstest', state: 'failed', paths: [files[5].path] },
        { actor: 'Ada', title: '#12 Optimering', state: 'merged', paths: [files[1].path] },
      ],
    })
  }
  return [{ ...base, primary: 'TypeScript', sample: true }, ...demos]
}

// A synthetic, independently selectable size reference. Adjacent pairs
// always add up to 400 lines, including within the test directory.
export function metropolis(): City {
  const districts = [
    'Avtal',
    'Butik',
    'Kunder',
    'Lager',
    'Order',
    'Rapporter',
    'Tjänster',
    'Tester',
  ]
  const files: City['files'] = []
  for (let i = 0; i < 5000; i++) {
    const test = i >= 3500
    const j = test ? i - 3500 : i
    const district = districts[test ? 7 : Math.floor(j / 500)]
    const name = district + String(j % 500).padStart(3, '0')
    const path =
      district + '/Modul' + Math.floor(j / 50) + '/' + name + (test ? 'Tests' : '') + '.cs'
    const lines = 200 + (i % 2 === 0 ? 1 : -1) * (hash(String(i >> 1)) % 167)
    const symbols = Array.from({ length: Math.ceil(lines / 48) }, (_, k) => ({
      line: 4 + k * 46,
      name: (test ? 'Test' : 'Hantera') + name + '_' + (k + 1),
      complexity: 1 + (hash(path + k) % 7),
    })).filter((s) => s.line <= lines)
    const imports = test ? [files[(j * 31) % 3500].path] : i % 50 ? [files[i - 1].path] : []
    files.push({
      path,
      lines,
      functions: symbols.length,
      imports,
      symbols,
      complexity: 1 + symbols.reduce((n, f) => n + f.complexity - 1, 0),
    })
  }
  markGraph(files)
  return {
    name: 'Miljonstad',
    files,
    sample: true,
    primary: 'C#',
    skipped: 0,
    dependencies: ['demo-sdk'],
  }
}
