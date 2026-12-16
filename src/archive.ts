import { unzipSync } from 'fflate'
import { project } from './project.ts'
import { selected, configFile } from './metrics.ts'
import { supported, type City } from './model.ts'
export function archive(name: string, zip: Uint8Array): City {
  let size = 0,
    count = 0,
    configs = 0,
    skipped = 0
  const contents = unzipSync(zip, {
    filter(f) {
      const path = f.name.slice(f.name.indexOf('/') + 1)
      if (!selected(path) || path.includes('..') || path.startsWith('/')) return false
      if (
        size + f.originalSize > 32 * 1024 * 1024 ||
        f.originalSize > 524288 ||
        (configFile.test(path) ? configs >= 200 : count >= 800)
      ) {
        skipped++
        return false
      }
      if (supported.test(path)) count++
      else configs++
      size += f.originalSize
      return true
    },
  })
  const sources = new Map<string, string>()
  for (const [p, bytes] of Object.entries(contents))
    sources.set(p.slice(p.indexOf('/') + 1), new TextDecoder().decode(bytes))
  return project(name, sources, skipped)
}
