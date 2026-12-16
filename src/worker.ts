import { linkProject } from './project.ts'
import { configFile } from './metrics.ts'
import { parseFile } from './analyze.ts'
import type { Building } from './model.ts'

self.onmessage = async ({
  data,
}: {
  data: { name: string; entries: [string, File][]; skipped: number }
}) => {
  const configs = new Map<string, string>()
  const parsed: Building[] = []
  let skipped = data.skipped
  // Bound simultaneous reads. Source text can be collected after each
  // 16-file batch, even when the folder is much larger than the worker heap.
  for (let i = 0; i < data.entries.length; i += 16) {
    const batch = data.entries.slice(i, i + 16)
    const result = await Promise.allSettled(batch.map(([, file]) => file.text()))
    result.forEach((value, k) => {
      if (value.status === 'rejected') {
        skipped++
        return
      }
      const path = batch[k][0]
      if (configFile.test(path)) configs.set(path, value.value)
      else parsed.push(parseFile(path, value.value))
    })
    if (data.entries.length > 800 && i % 128 === 0) self.postMessage({ progress: i + batch.length })
  }
  self.postMessage({ name: data.name, ...linkProject(parsed, configs), skipped })
}
