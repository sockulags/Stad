import { parse } from 'jsonc-parser'
import { resolve, parseFile } from './analyze.ts'
import { language } from './languages.ts'
import { parent, supported, type Building, type City } from './model.ts'
import { configFile, attachCoverage, markGraph } from './metrics.ts'
type Rule = { root: string; pattern: string; targets: string[] }
function config(input: Map<string, string>) {
  const rules: Rule[] = [],
    deps = new Set<string>()
  const packages = new Map<string, string[]>()
  for (const [path, src] of input) {
    if (!configFile.test(path)) continue
    const root = parent(path)
    if (!path.endsWith('.json')) {
      if (path.endsWith('.csproj'))
        for (const m of src.matchAll(/PackageReference\s+Include="([^"]+)"/g))
          deps.add('nuget:' + m[1])
      if (path.endsWith('go.mod'))
        for (const m of src.matchAll(/^\s*(?:require\s+)?([\w./-]+)\s+v\d/gm))
          deps.add('go:' + m[1])
      if (path.endsWith('requirements.txt'))
        for (const m of src.matchAll(/^([\w.-]+)/gm)) deps.add('pip:' + m[1])
      if (path.endsWith('Cargo.toml'))
        for (const m of (src.split('[dependencies]')[1]?.split('[')[0] ?? '').matchAll(
          /^([\w.-]+)\s*=/gm,
        ))
          deps.add('cargo:' + m[1])
      if (path.endsWith('pyproject.toml'))
        for (const m of (src.match(/dependencies\s*=\s*\[([^\]]*)\]/)?.[1] ?? '').matchAll(
          /["']([\w.-]+)/g,
        ))
          deps.add('pip:' + m[1])
      continue
    }
    const doc = parse(src, [], { allowTrailingComma: true }) ?? {}
    if (path.endsWith('package.json')) {
      for (const k of Object.keys(doc.dependencies ?? {})) deps.add(k)
      if (typeof doc.name === 'string') {
        const entries = [
          doc.exports?.['.']?.import,
          doc.exports?.['.'],
          doc.exports,
          doc.source,
          doc.module,
          doc.main,
          'src/index',
          'index',
        ]
        packages.set(
          doc.name,
          entries.filter((p) => typeof p === 'string').map((p) => root + '/' + p),
        )
      }
    } else {
      const options = doc.compilerOptions
      for (const [pattern, targets] of Object.entries(options?.paths ?? {})) {
        if (Array.isArray(targets))
          rules.push({
            root,
            pattern,
            targets: targets
              .filter((t) => typeof t === 'string')
              .map((t) => root + '/' + (options.baseUrl || '.') + '/' + t),
          })
      }
    }
  }
  return {
    rules: rules.sort(
      (a, b) => b.root.length - a.root.length || b.pattern.length - a.pattern.length,
    ),
    packages,
    deps,
  }
}
export function linkProject(raw: Building[], configs: Map<string, string>) {
  const paths = new Set(raw.map((f) => f.path))
  const { rules, packages, deps } = config(configs)
  const byLang = new Map<string, string[]>()
  for (const f of raw) {
    const key = language(f.path)
    if (!byLang.has(key)) byLang.set(key, [])
    byLang.get(key)!.push(f.path)
  }
  const lookup = (t: string) => resolve('root.ts', './' + t, paths)
  function targets(f: Building, ref: string): string[] {
    const lang = language(f.path)
    if (['JavaScript', 'TypeScript', 'Vue', 'Svelte'].includes(lang)) {
      const rel = resolve(f.path, ref, paths)
      if (rel) return [rel]
      if (ref.startsWith('.')) return []
      for (const rule of rules) {
        if (rule.root && !f.path.startsWith(rule.root + '/')) continue
        const [prefix, suffix] = rule.pattern.split('*')
        if (
          suffix === undefined ? prefix !== ref : !ref.startsWith(prefix) || !ref.endsWith(suffix)
        )
          continue
        for (const target of rule.targets) {
          const p = lookup(
            target.replace('*', ref.slice(prefix.length, ref.length - (suffix?.length ?? 0))),
          )
          if (p) return [p]
        }
      }
      for (const [name, entries] of packages) {
        if (ref !== name && !ref.startsWith(name + '/')) continue
        for (const entry of entries) {
          const root = parent(entries.at(-1)!)
          const sub = ref.slice(name.length + 1)
          const p =
            ref === name ? lookup(entry) : lookup(root + '/src/' + sub) || lookup(root + '/' + sub)
          if (p) return [p]
        }
      }
      return []
    }
    const candidates = byLang.get(lang) ?? []
    const key = ref
      .replace(/^\.+|^(crate|self|super)::/g, '')
      .replace(/::|\./g, '/')
      .replace(/\/\*$/, '')
    if (!key) return []
    return candidates.filter((p) => {
      const base = p.replace(/\.[^.]+$/, '')
      if (lang === 'Go') return ref === parent(p) || ref.endsWith('/' + parent(p))
      if (lang === 'C#') return rawNamespace.get(p) === ref
      const full = '/' + base
      return (
        full.endsWith('/' + key) ||
        full.endsWith('/' + key + '/__init__') ||
        full.endsWith('/' + key + '/mod') ||
        (lang === 'Rust' && (key + '/').startsWith(base.replace(/^src\//, '') + '/')) ||
        (lang === 'Java' && ref.endsWith('.*') && ('/' + parent(p)).endsWith('/' + key))
      )
    })
  }
  const rawNamespace = new Map(raw.map((f) => [f.path, f.namespace]))
  const files = raw.map((f) => ({
    ...f,
    imports: [...new Set(f.imports.flatMap((ref) => targets(f, ref)))]
      .filter((p) => p !== f.path)
      .sort(),
  }))
  for (const [path, text] of configs) if (path.endsWith('lcov.info')) attachCoverage(files, text)
  markGraph(files)
  return { files, dependencies: [...deps].sort() }
}
export function project(name: string, input: Map<string, string>, skipped = 0): City {
  const parsed: Building[] = []
  for (const [p, src] of input) if (supported.test(p)) parsed.push(parseFile(p, src))
  return { name, ...linkProject(parsed, input), skipped }
}
