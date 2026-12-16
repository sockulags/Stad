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
  // Index namespace and module suffixes once. A linear scan through every
  // source file per import is particularly costly on large C# solutions.
  const modules = new Map<string, string[]>()
  function register(lang: string, key: string, path: string) {
    const id = lang + ':' + key
    if (!modules.has(id)) modules.set(id, [])
    modules.get(id)!.push(path)
  }
  for (const f of raw) {
    const lang = language(f.path)
    if (lang === 'C#') {
      if (f.namespace) register(lang, f.namespace, f.path)
      continue
    }
    if (lang === 'Go') {
      register(lang, parent(f.path), f.path)
      continue
    }
    if (['JavaScript', 'TypeScript', 'Vue', 'Svelte'].includes(lang)) continue
    let base = f.path.replace(/\.[^.]+$/, '')
    while (base) {
      register(lang, base, f.path)
      if (/\/(?:__init__|mod)$/.test(base)) register(lang, parent(base), f.path)
      if (lang === 'Java' && parent(base)) register(lang, parent(base) + '/*', f.path)
      if (!base.includes('/')) break
      base = base.slice(base.indexOf('/') + 1)
    }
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
    const matches = (key: string) => modules.get(lang + ':' + key) ?? []
    if (lang === 'C#') return matches(ref)
    if (lang === 'Go') {
      let key = ref
      while (key.includes('/') && !matches(key).length) key = key.slice(key.indexOf('/') + 1)
      return matches(key)
    }
    const key = ref.replace(/^\.+|^(crate|self|super)::/g, '').replace(/::|\./g, '/')
    if (!key) return []
    if (lang === 'Rust') {
      let base = key
      while (base.includes('/') && !matches(base).length) base = parent(base)
      return matches(base)
    }
    return matches(key)
  }
  const files = raw.map((f) => {
    const found = new Set<string>()
    let limited = false
    outer: for (const ref of f.imports) {
      for (const target of targets(f, ref)) {
        if (target === f.path || found.has(target)) continue
        if (found.size >= 256) {
          limited = true
          break outer
        }
        found.add(target)
      }
    }
    return { ...f, imports: [...found].sort(), ...(limited ? { limitedImports: true } : {}) }
  })
  for (const [path, text] of configs) if (path.endsWith('lcov.info')) attachCoverage(files, text)
  markGraph(files)
  return { files, dependencies: [...deps].sort() }
}
export function project(name: string, input: Map<string, string>, skipped = 0): City {
  const parsed: Building[] = []
  for (const [p, src] of input) if (supported.test(p)) parsed.push(parseFile(p, src))
  return { name, ...linkProject(parsed, input), skipped }
}
