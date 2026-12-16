import { parse } from '@babel/parser'
import type { Node } from '@babel/types'
import { lineCount, scan } from './languages.ts'
import { parent, type Building, type SymbolInfo } from './model.ts'

export function resolve(path: string, ref: string, paths: Set<string>) {
  if (!ref.startsWith('.')) return
  const parts = parent(path).split('/').filter(Boolean)
  for (const seg of ref.split('/')) {
    if (seg === '..') {
      if (!parts.length) return
      parts.pop()
    } else if (seg && seg !== '.') parts.push(seg)
  }
  const base = parts.join('/')
  if (paths.has(base)) return base
  // TypeScript projects frequently refer to the emitted .js extension.
  for (const candidate of [
    base.replace(/\.([cm]?)jsx?$/, '.$1ts'),
    base.replace(/\.jsx?$/, '.tsx'),
  ]) {
    if (paths.has(candidate)) return candidate
  }
  for (const start of [base, base + '/index']) {
    for (const ext of ['ts', 'tsx', 'js', 'jsx', 'mjs', 'cjs', 'mts', 'cts']) {
      if (paths.has(start + '.' + ext)) return start + '.' + ext
    }
  }
}

export function parseFile(path: string, source: string): Building {
  const lines = lineCount(source)
  let ts = false
  if (/\.(vue|svelte)$/i.test(path)) {
    const tags = [...source.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
    ts = tags.some((t) => /lang=["']ts/.test(t[1]))
    const fragments = tags.map((t) => t[2])
    source = source.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, (m) => m.replace(/[^\n]/g, ' '))
    let offset = 0
    source = tags
      .map((t, i) => {
        const start = t.index! + t[0].indexOf('>') + 1
        const gap = source.slice(offset, start).replace(/[^\n]/g, ' ')
        offset = start + t[2].length
        return gap + fragments[i]
      })
      .join(';')
  } else if (!/\.[cm]?[jt]sx?$/i.test(path)) return scan(path, source)
  const symbols: SymbolInfo[] = []
  let complexity = 1
  const imports = new Set<string>()
  let functions = 0
  const add = (value: string) => {
    imports.add(value)
  }
  function visit(node: Node, owner?: SymbolInfo, parent?: Node) {
    if (
      [
        'IfStatement',
        'ForStatement',
        'WhileStatement',
        'DoWhileStatement',
        'ForInStatement',
        'ForOfStatement',
        'CatchClause',
        'ConditionalExpression',
        'LogicalExpression',
        'AssignmentPattern',
      ].includes(node.type) ||
      (node.type === 'SwitchCase' && node.test)
    ) {
      complexity++
      if (owner) owner.complexity++
    }
    switch (node.type) {
      case 'FunctionDeclaration':
      case 'FunctionExpression':
      case 'ArrowFunctionExpression':
      case 'ClassMethod':
      case 'ClassPrivateMethod':
      case 'ObjectMethod':
        functions++
        {
          const key =
            ('id' in node && node.id) ||
            ('key' in node && node.key) ||
            (parent && 'id' in parent && parent.id) ||
            (parent && 'key' in parent && parent.key)
          owner = {
            name: key && 'name' in key && typeof key.name === 'string' ? key.name : 'Anonym',
            line: node.loc?.start.line ?? 1,
            complexity: 1,
          }
          symbols.push(owner)
        }
        break
      case 'ImportDeclaration':
      case 'ExportNamedDeclaration':
      case 'ExportAllDeclaration':
        if (node.source) add(node.source.value)
        break
      case 'CallExpression':
        if (
          (node.callee.type === 'Import' ||
            (node.callee.type === 'Identifier' && node.callee.name === 'require')) &&
          node.arguments[0]?.type === 'StringLiteral'
        )
          add(node.arguments[0].value)
        break
      case 'ImportExpression':
        if (node.source.type === 'StringLiteral') add(node.source.value)
        break
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) {
        for (const child of value) if (child?.type) visit(child, owner, node)
      } else if (value?.type) visit(value, owner, node)
    }
  }
  try {
    visit(
      parse(source, {
        sourceType: 'unambiguous',
        plugins: [
          'decorators-legacy',
          ...(ts || /\.[cm]?tsx?$/.test(path) ? ['typescript' as const] : []),
          ...(/\.[cm]?jsx?$|\.tsx$/.test(path) ? ['jsx' as const] : []),
        ],
      }).program,
    )
  } catch {
    return { path, lines, functions: null, imports: [] }
  }
  return { path, lines, functions, complexity, symbols, imports: [...imports].sort() }
}

// A path can become resolvable even if the importing file hasn't changed.
export function linkFile(parsed: Building, paths: Set<string>): Building {
  const resolved = new Set<string>()
  for (const specifier of parsed.imports) {
    const target = resolve(parsed.path, specifier, paths)
    if (target && target !== parsed.path) resolved.add(target)
  }
  return { ...parsed, imports: [...resolved].sort() }
}
export function analyze(path: string, source: string, paths: Set<string>): Building {
  return linkFile(parseFile(path, source), paths)
}
