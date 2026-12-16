import { project } from './project.ts'
self.onmessage = async ({
  data,
}: {
  data: { name: string; entries: [string, File][]; skipped: number }
}) => {
  const sources = new Map<string, string>()
  let skipped = data.skipped
  for (const [path, file] of data.entries) {
    try {
      sources.set(path, await file.text())
    } catch {
      skipped++
    }
  }
  self.postMessage(project(data.name, sources, skipped))
}
