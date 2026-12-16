import type { Building, SymbolInfo } from './model.ts'

const names: Record<string, string> = {
  ts: 'TypeScript',
  tsx: 'TypeScript',
  mts: 'TypeScript',
  cts: 'TypeScript',
  js: 'JavaScript',
  jsx: 'JavaScript',
  mjs: 'JavaScript',
  cjs: 'JavaScript',
  cs: 'C#',
  py: 'Python',
  rs: 'Rust',
  go: 'Go',
  java: 'Java',
  sql: 'SQL',
  vue: 'Vue',
  svelte: 'Svelte',
}
export const language = (path: string) =>
  names[path.split('.').at(-1)?.toLowerCase() ?? ''] ?? 'Övrigt'
export const lineCount = (text: string) =>
  text ? text.split(/\r\n?|\n/).length - Number(/[\r\n]$/.test(text)) : 0
const definitions: Record<string, RegExp> = {
  Python: /^\s*(?:async\s+)?def\s+([\w]+)/,
  Go: /^\s*func\s+(?:\([^)]*\)\s*)?(\w+)/,
  Rust: /\bfn\s+(\w+)/,
  SQL: /\bcreate\s+(?:or\s+(?:alter|replace)\s+)?(?:procedure|function|proc|trigger)\s+([\w.]+)/i,
}
const refs: Record<string, RegExp> = {
  Python: /^\s*(?:from\s+([\w.]+)\s+import|import\s+([\w.]+))/,
  Go: /^\s*(?:import\s+)?(?:\w+\s+)?"([^"]+)"/,
  Java: /^\s*import\s+(?:static\s+)?([\w.*]+)/,
  Rust: /\b(?:use|mod)\s+([\w:]+)/,
  'C#': /^\s*(?:global\s+)?using\s+(?:static\s+)?([\w.]+)/,
  SQL: /\b(?:from|join|exec|call)\s+([\w.]+)/i,
}

// Lightweight scanner for non-JS files. Namespaces and imports are candidates,
// not compiler-resolved dependencies. No project code or build hooks are run.
export function scan(path: string, source: string): Building {
  const lang = language(path)
  const symbols: SymbolInfo[] = [],
    imports = new Set<string>()
  const signature =
    definitions[lang] ??
    /(?:^|[;{}])\s*(?!(?:return|throw|new)\b)(?:[\w<>,.?\[\]]+\s+)+(\w+)\s*(?:<[^>]+>)?\s*\(/
  const clean = source.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
  let complexity = 1
  clean.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.split(lang === 'Python' ? '#' : lang === 'SQL' ? '--' : '//')[0]
    const ref = line.match(refs[lang])
    if (ref) imports.add(ref[1] || ref[2])
    const text = line.replace(/"[^"]*"|'[^']*'/g, '')
    const name = signature.exec(text)?.[1]
    if (name && !/^(if|while|for|switch|catch|using)$/.test(name))
      symbols.push({ name, line: i + 1, complexity: 1 })
    const n =
      text.match(/\b(if|elif|for|while|catch|case|except|and|or|when)\b|&&|\|\|/gi)?.length ?? 0
    complexity += n
    if (symbols.length) symbols[symbols.length - 1].complexity += n
  })
  return {
    path,
    namespace: lang === 'C#' ? source.match(/\bnamespace\s+([\w.]+)/)?.[1] : undefined,
    lines: lineCount(source),
    functions: symbols.length,
    symbols,
    imports: [...imports],
    complexity,
  }
}
