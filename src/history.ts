import { districts, type Building } from './model.ts'
import { layout, dimensions, type Block } from './layout.ts'

export interface Revision {
  id: string
  title: string
  date: string
  files: Building[]
  skipped: number
}
export interface Chronicle {
  name: string
  kind: 'git' | 'releases'
  frames: Revision[]
}

export type Change = {
  path: string
  kind: 'added' | 'changed' | 'removed'
  delta: number
}

export function changes(previous: Building[] | undefined, current: Building[]): Change[] {
  if (!previous) return []
  const before = new Map(previous.map((f) => [f.path, f]))
  const result: Change[] = []
  for (const file of current) {
    const old = before.get(file.path)
    before.delete(file.path)
    if (!old || file.digest !== old.digest || file.lines !== old.lines) {
      result.push({
        path: file.path,
        kind: old ? 'changed' : 'added',
        delta: file.lines - (old?.lines ?? 0),
      })
    }
  }
  for (const file of before.values())
    result.push({ path: file.path, kind: 'removed', delta: -file.lines })
  return result.sort(
    (a, b) => Math.abs(b.delta) - Math.abs(a.delta) || a.path.localeCompare(b.path, 'en'),
  )
}

// Allocate each path once, including demolished and future buildings.
// The same number of lines has the same height throughout the whole recording.
export function plan(frames: Revision[], previous?: Block[]) {
  const peaks = new Map<string, Building>()
  for (const frame of frames)
    for (const file of frame.files) {
      if ((peaks.get(file.path)?.lines ?? -1) < file.lines) peaks.set(file.path, file)
    }
  const files = [...peaks.values()]
  const districtsAtPeak = districts(files)
  const blocks = layout(districtsAtPeak)
  // Recalculate the scale when an edited file sets a new height record.
  // If the plot set is unchanged, retain the previous live positions.
  if (previous) {
    const positions = new Map(previous.flatMap((b) => b.lots.map((l) => [l.file.path, l] as const)))
    if (files.length === positions.size && files.every((f) => positions.has(f.path))) {
      for (const block of blocks)
        for (const l of block.lots) {
          const { x, z } = positions.get(l.file.path)!
          l.x = x
          l.z = z
        }
    }
  }
  const measure = dimensions(districtsAtPeak)
  return {
    blocks,
    at(frame: Revision): Block[] {
      const snapshot = new Map(frame.files.map((f) => [f.path, f]))
      return blocks.map((block) => {
        const current = block.lots
          .flatMap((l) => {
            const file = snapshot.get(l.file.path)
            return file ? [{ ...l, file, ...measure(file, l.seed) }] : []
          })
          .sort((a, b) => b.h - a.h)
        const district = { ...block.district, items: current.map((l) => l.file) }
        return { ...block, district, lots: current.map((l) => ({ ...l, district })) }
      })
    },
  }
}
export type Plan = ReturnType<typeof plan>
