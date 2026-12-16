import { analyze } from './analyze.ts'
import type { City } from './model.ts'

self.onmessage = async ({
  data,
}: {
  data: { name: string; entries: [string, File][]; skipped: number }
}) => {
  const files = []
  let skipped = data.skipped
  const paths = new Set(data.entries.map(([p]) => p))
  for (const [path, file] of data.entries) {
    try {
      files.push(analyze(path, await file.text(), paths))
    } catch {
      skipped++
      paths.delete(path)
    }
  }
  for (const f of files) f.imports = f.imports.filter((p) => paths.has(p))
  self.postMessage({ name: data.name, files, skipped } satisfies City)
}
