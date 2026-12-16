// The standalone edition embeds the same public demo and worker assets as
// the web build. Data from a selected directory never enters these elements.
export const offline = !!document.getElementById('offline-worker')
export async function resource(name: 'demo' | 'traffic' | 'releases' | 'stad') {
  const source = document.getElementById('offline-' + name)
  if (source) return JSON.parse(source.textContent!)
  const response = await fetch(import.meta.env.BASE_URL + name + '.json')
  if (!response.ok) throw Error('Kunde inte läsa ' + name)
  return response.json()
}
export function analysisWorker() {
  if (!offline) return new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
  const code = document.getElementById('offline-worker')!.textContent!
  const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }))
  try {
    const worker = new Worker(url)
    const release = () => URL.revokeObjectURL(url)
    worker.addEventListener('message', release, { once: true })
    worker.addEventListener('error', release, { once: true })
    return worker
  } catch (error) {
    URL.revokeObjectURL(url)
    throw error
  }
}
