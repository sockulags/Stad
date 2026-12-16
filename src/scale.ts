import { markGraph } from './metrics.ts'
import type { Building, City } from './model.ts'

export const snapshotLimits = { files: 25000, bytes: 256 * 1024 * 1024, perFile: 2 * 1024 * 1024 }

// Test classification is a path convention, not a coverage measurement.
export function isTest(path: string) {
  const parts = path.replaceAll('\\', '/').split('/')
  const file = parts.pop()!.replace(/\.[^.]+$/, '')
  return (
    parts.some(
      (p) =>
        /(?:^|[._-])(?:__tests__|(?:unit|integration|functional|system|e2e)?tests?|specs?|e2e|cypress|playwright)(?:[._-]|$)/i.test(
          p,
        ) || /(?:Tests|Specs)$/.test(p),
    ) ||
    /(?:^|[._-])(?:test[s]?|spec[s]?|e2e)(?:[._-]|$)/i.test(file) ||
    /(?:Tests?|Specs?)$|^Test[A-Z]/.test(file)
  )
}
export function volume(city: City) {
  let tests = 0,
    testFiles = 0,
    total = 0
  for (const file of city.files) {
    total += file.lines
    if (isTest(file.path)) {
      tests += file.lines
      testFiles++
    }
  }
  return { total, tests, testFiles }
}
export const fmtLines = (n: number) => n.toLocaleString('sv-SE') + ' rader'

// The polygon is similar at every size. Above 1,000 lines its area is linear
// in the number of lines. Preserve a small plot for tiny or empty projects.
export function radius(lines: number) {
  return lines <= 0
    ? 0.71
    : lines < 1000
      ? 0.82 + 0.38 * Math.sqrt(lines / 1000)
      : 1.2 * Math.sqrt(lines / 1000)
}
export type Island = { x: number; z: number; r: number }
export function pack(radii: number[]): Island[] {
  const placed: Island[] = []
  const result: Island[] = []
  // Along each bearing, find the outermost intersection with any existing
  // island expanded by the new radius and a navigable channel. Pick the
  // innermost of those safe points. Keep IDs stable for the searchable list.
  for (const { r, index } of radii.map((r, index) => ({ r, index })).sort((a, b) => b.r - a.r)) {
    let best = Infinity,
      x = 0,
      z = 0
    const rays = placed.length > 200 ? 32 : 64
    for (let k = 0; k < rays; k++) {
      const a = 0.23 + placed.length * 2.39996323 + (2 * Math.PI * k) / rays
      const dx = Math.cos(a),
        dz = Math.sin(a)
      let d = 0
      for (const p of placed) {
        const gap = 1.6 + Math.min(3, Math.min(p.r, r) * 0.28)
        const limit = p.r + r + gap
        const cross = dx * p.z - dz * p.x
        if (Math.abs(cross) >= limit) continue
        d = Math.max(d, p.x * dx + p.z * dz + Math.sqrt(limit * limit - cross * cross))
        if (d >= best) break
      }
      if (d < best - 1e-6) {
        x = dx * d
        z = dz * d
        best = d
      }
    }
    const island = { x, z, r }
    placed.push(island)
    result[index] = island
  }
  return result
}

// One block per file on small islands. For dense skylines partition all
// files among a bounded set of blocks instead of dropping the tail.
export function skyline(files: Building[], r: number) {
  if (!files.length) return []
  const count = Math.min(files.length, Math.max(1, Math.round(r * r * 0.98)), 290)
  const half = Math.ceil(Math.sqrt(count))
  const spaces = []
  for (let a = -half; a <= half; a++)
    for (let b = -half; b <= half; b++) {
      spaces.push({ a, b, d: Math.hypot(a, b) })
    }
  const selected = spaces.sort((a, b) => a.d - b.d).slice(0, count)
  const extent = selected.at(-1)!.d
  const step = Math.min(4.5, (r * 0.68) / (extent + 0.66))
  const sorted = [...files].sort((a, b) => b.lines - a.lines)
  // Keep test blocks together on the east side while retaining taller files
  // toward each district centre. The boundary block may contain both.
  const production: Building[] = [],
    specs: Building[] = []
  for (const file of sorted) (isTest(file.path) ? specs : production).push(file)
  if (specs.length) {
    const split = Math.round((count * production.length) / files.length)
    selected.sort((u, v) => u.a + 0.42 * u.b - v.a - 0.42 * v.b)
    selected.splice(0, split, ...selected.slice(0, split).sort((a, b) => a.d - b.d))
    selected.splice(split, count - split, ...selected.slice(split).sort((a, b) => a.d - b.d))
    sorted.splice(0, sorted.length, ...production, ...specs)
  }
  return selected.map(({ a, b, d }, k) => {
    const from = Math.floor((k * sorted.length) / count)
    const to = Math.floor(((k + 1) * sorted.length) / count)
    let lines = 0,
      tests = 0
    for (let j = from; j < to; j++) {
      lines += sorted[j].lines
      if (isTest(sorted[j].path)) tests += sorted[j].lines
    }
    return {
      x: a * step,
      z: b * step,
      step,
      distance: d / (extent || 1),
      lines,
      tests,
      files: to - from,
    }
  })
}

export function withoutTests(city: City): City {
  const keep = city.files.filter((f) => !isTest(f.path))
  if (keep.length === city.files.length) return city
  const paths = new Set(keep.map((f) => f.path))
  const files = keep.map((f) => ({ ...f, imports: f.imports.filter((p) => paths.has(p)) }))
  markGraph(files)
  return { ...city, files }
}
