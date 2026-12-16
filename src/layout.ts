import type { Building, District } from './model.ts'

export function hash(str: string) {
  let n = 2166136261
  for (const c of str) n = Math.imul(n ^ c.charCodeAt(0), 16777619)
  return n >>> 0
}

export type Lot = {
  file: Building
  district: District
  x: number
  z: number
  h: number
  w: number
  seed: number
}
export const pitch = 2.08
export const road = 1.22

function slots(n: number) {
  const cols = Math.ceil(Math.sqrt(n))
  const rows = Math.ceil(n / cols)
  const list = Array.from({ length: cols * rows }, (_, i) => {
    const x = ((i % cols) - (cols - 1) / 2) * pitch
    const z = (Math.floor(i / cols) - (rows - 1) / 2) * pitch
    return { x, z, score: Math.hypot(x, z) + ((hash('slot' + i) % 100) / 100) * 2.1 }
  })
  return { cols, rows, list: list.sort((a, b) => a.score - b.score) }
}

export function dimensions(districts: District[]) {
  const max = Math.max(1, ...districts.flatMap((d) => d.items.map((f) => f.lines)))
  const scale = Math.min(
    8,
    2 + Math.sqrt(districts.reduce((sum, d) => sum + d.items.length, 0)) * 0.55,
  )
  return (file: Building, seed: number) => ({
    h: 0.52 + scale * (file.lines / max) ** 0.72,
    w: 0.94 + 0.54 * Math.min(1, Math.sqrt((file.functions ?? 0) / 50)) + (seed % 5) * 0.045,
  })
}

export function layout(districts: District[]) {
  const columns = Math.ceil(Math.sqrt(districts.length))
  const rows = Math.ceil(districts.length / columns)
  const blocks = districts.map((group) => slots(group.items.length))
  const widths = Array.from(
    { length: columns },
    (_, c) => Math.max(...blocks.filter((_, i) => i % columns === c).map((b) => b.cols)) * pitch,
  )
  const depths = Array.from(
    { length: rows },
    (_, r) => Math.max(...blocks.slice(r * columns, (r + 1) * columns).map((b) => b.rows)) * pitch,
  )
  function center(lengths: number[], i: number) {
    return lengths.reduce((n, len, j) => n + (Math.sign(i - j) * (len + road)) / 2, 0)
  }
  const measure = dimensions(districts)
  return districts.map((d, i) => {
    const col = i % columns,
      row = Math.floor(i / columns)
    const x = center(widths, col),
      z = center(depths, row)
    const w = widths[col],
      depth = depths[row]
    const lots: Lot[] = [...d.items]
      .sort((a, b) => b.lines - a.lines || a.path.localeCompare(b.path, 'en'))
      .map((file, j) => {
        const p = blocks[i].list[j]
        const dx = (((Math.round(w / pitch) - blocks[i].cols) % 2) * pitch) / 2
        const dz = (((Math.round(depth / pitch) - blocks[i].rows) % 2) * pitch) / 2
        const seed = hash(file.path)
        return {
          file,
          district: d,
          seed,
          x: x + p.x - dx,
          z: z + p.z - dz,
          ...measure(file, seed),
        }
      })
    return { x, z, w, depth, lots, district: d }
  })
}
export type Block = ReturnType<typeof layout>[number]
