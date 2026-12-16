export type Task = {
  actor: string
  state: 'work' | 'proposal' | 'merged' | 'failed' | 'done'
  title: string
  paths: string[]
}
type Json = Record<string, any>
const strings = (paths: unknown[]) => [
  ...new Set(
    paths.filter((p): p is string => typeof p === 'string').map((p) => p.replaceAll('\\', '/')),
  ),
]
export function tasks(body: Json | Json[]): Task[] {
  const entries = Array.isArray(body) ? body : (body.events ?? body.workflow_runs ?? [body])
  const result: Task[] = []
  const pending = new Map<string, Task>()
  for (const e of entries as Json[]) {
    const p = e.payload ?? {}
    const thread = String(e.threadId ?? 'main')
    if (e.kind === 'user_message' && p.mode === 'write') {
      if (!Array.isArray(body) && body.running === false) continue
      pending.set(thread, {
        actor: String(p.to).replace(/^agent:/, ''),
        state: 'work',
        paths: strings(p.paths ?? []),
        title: 'Pågående uppgift',
      })
    } else if (e.kind === 'agent_message' || e.kind === 'error') {
      const actor = String(e.actor ?? p.to ?? pending.get(thread)?.actor ?? 'Factory').replace(
        /^agent:/,
        '',
      )
      pending.delete(thread)
      const changes = p.changes ?? []
      const paths = strings(changes.map((v: Json) => v.path))
      const sum = (field: string) =>
        changes.reduce((n: number, v: Json) => n + (Number.isInteger(v[field]) ? v[field] : 0), 0)
      result.push({
        actor,
        paths,
        state: e.kind === 'error' ? 'failed' : 'done',
        title:
          e.kind === 'error'
            ? 'Agentfel'
            : paths.length +
              (paths.length === 1 ? ' ändrad fil · +' : ' ändrade filer · +') +
              sum('added') +
              ' −' +
              sum('removed'),
      })
    } else if (e.pull_request || e.number) {
      const pr = e.pull_request ?? e
      result.push({
        actor: String(pr.user?.login ?? pr.author?.login ?? 'GitHub'),
        paths: strings((pr.files ?? []).map((f: Json) => f.path ?? f.filename)),
        state:
          pr.merged || pr.merged_at || pr.mergedAt || pr.state === 'MERGED'
            ? 'merged'
            : pr.state === 'closed' || pr.state === 'CLOSED'
              ? 'done'
              : 'proposal',
        title: '#' + pr.number + ' ' + String(pr.title ?? 'Bygglov'),
      })
    } else if (e.workflow_run || e.conclusion || e.status === 'in_progress') {
      const r = e.workflow_run ?? e
      result.push({
        actor: String(r.actor?.login ?? 'CI'),
        paths: strings(r.paths ?? []),
        state: ['failure', 'timed_out', 'action_required'].includes(r.conclusion)
          ? 'failed'
          : r.status === 'in_progress'
            ? 'work'
            : 'done',
        title: String(r.name ?? r.workflowName ?? 'Tester'),
      })
    } else if (e.actor && Array.isArray(e.paths)) {
      result.push({
        actor: String(e.actor),
        paths: strings(e.paths),
        title: String(e.title ?? 'Uppgift'),
        state: ['work', 'proposal', 'merged', 'failed', 'done'].includes(e.state)
          ? e.state
          : 'work',
      })
    }
  }
  if (!Array.isArray(body) && body.events) result.reverse()
  return [...pending.values(), ...result].slice(0, 100)
}
export function actorColor(name: string) {
  let seed = 17
  for (const c of name) seed = (seed * 31 + c.charCodeAt(0)) >>> 0
  return 'hsl(' + (seed % 360) + ',85%,67%)'
}
