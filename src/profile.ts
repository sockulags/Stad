export type Flow = { from: string; to: string; count: number }
export type Traffic = { total: number; matched: number; flows: Flow[] }
type StackNode = { id: number; callFrame: { url: string }; children?: number[] }

// V8 CPU profiles store a call tree and a sequence of sampled leaf node IDs.
// Count each cross-file stack edge at most once per sample, even in recursion.
export function profile(input: unknown, paths: Set<string>): Traffic {
  const { nodes, samples } = input as { nodes: StackNode[]; samples: number[] }
  if (!Array.isArray(nodes) || !Array.isArray(samples) || !samples.length)
    throw Error('Missing CPU samples')
  const parents = new Map<number, number>()
  const mapped = new Map<number, string>()
  const hits = new Map<number, number>()
  for (const sample of samples) hits.set(sample, 1 + (hits.get(sample) ?? 0))
  const urls = new Map<string, string | undefined>()
  for (const node of nodes) {
    if (!Number.isInteger(node.id)) throw Error('Invalid node')
    for (const child of node.children ?? []) parents.set(child, node.id)
    const url = node.callFrame.url
    if (!url || url.startsWith('node:')) continue
    if (!urls.has(url)) {
      const path = decodeURIComponent(url.split(/[?#]/)[0]).replaceAll('\\', '/')
      const parts = path.split('/').filter(Boolean)
      // Prefer the longest matching suffix. Typical Node URLs include the absolute checkout path.
      let match: string | undefined
      for (let i = Math.max(0, parts.length - 64); i < parts.length; i++) {
        const key = parts.slice(i).join('/')
        if (paths.has(key)) {
          match = key
          break
        }
      }
      urls.set(url, match)
    }
    const file = urls.get(url)
    if (file) mapped.set(node.id, file)
  }
  const pairs = new Map<string, Flow>()
  let matched = 0
  for (const [leaf, n] of hits) {
    const counted = new Set<string>()
    let id = leaf,
      depth = 0
    while (parents.has(id)) {
      if (++depth > 2048) throw Error('Invalid stack depth')
      const to = mapped.get(id)
      id = parents.get(id)!
      const from = mapped.get(id)
      if (!from || !to || from === to) continue
      const key = from + '\0' + to
      if (counted.has(key)) continue
      counted.add(key)
      const flow = pairs.get(key) ?? { from, to, count: 0 }
      flow.count += n
      pairs.set(key, flow)
    }
    if (counted.size) matched += n
  }
  return {
    total: samples.length,
    matched,
    flows: [...pairs.values()].sort((a, b) => b.count - a.count),
  }
}
