import { parse } from '@babel/parser'
import type { Node } from '@babel/types'
import { parent, type Building } from './model.ts'

function resolve(path: string, ref: string, paths: Set<string>) {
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
  const lines = source ? source.split(/\r\n?|\n/).length - Number(/[\r\n]$/.test(source)) : 0
  const imports = new Set<string>()
  let functions = 0
  const add = (value: string) => {
    if (value.startsWith('.')) imports.add(value)
  }
  function visit(node: Node) {
    switch (node.type) {
      case 'FunctionDeclaration':
      case 'FunctionExpression':
      case 'ArrowFunctionExpression':
      case 'ClassMethod':
      case 'ClassPrivateMethod':
      case 'ObjectMethod':
        functions++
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
        for (const child of value) if (child?.type) visit(child)
      } else if (value?.type) visit(value)
    }
  }
  try {
    visit(
      parse(source, {
        sourceType: 'unambiguous',
        plugins: [
          'decorators-legacy',
          ...(/\.[cm]?tsx?$/.test(path) ? ['typescript' as const] : []),
          ...(/\.[cm]?jsx?$|\.tsx$/.test(path) ? ['jsx' as const] : []),
        ],
      }).program,
    )
  } catch {
    return { path, lines, functions: null, imports: [] }
  }
  return { path, lines, functions, imports: [...imports].sort() }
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
