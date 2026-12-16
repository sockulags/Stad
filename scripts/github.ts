import { execFileSync } from 'node:child_process'
import { archive } from '../src/archive.ts'
import type { City } from '../src/model.ts'
import { tasks } from '../src/events.ts'
function gh(...args: string[]) {
  return execFileSync('gh', args, {
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: 60000,
    maxBuffer: 96 * 1024 * 1024,
  })
}

export type Repo = {
  name: string
  full_name: string
  size: number
  private: boolean
  language?: string
  pushed_at: string
}
export function listRepos() {
  const owner = JSON.parse(gh('api', 'user').toString()).login
  const list = []
  for (let page = 1; ; page++) {
    const batch = JSON.parse(
      gh('api', 'user/repos?per_page=100&affiliation=owner&sort=pushed&page=' + page).toString(),
    )
    list.push(...batch)
    if (batch.length < 100) break
  }
  return { owner: String(owner), list: list as Repo[] }
}
export function readCity(repo: Repo, activity = false): City {
  const path = 'repos/' + repo.full_name
  let city: City = { name: repo.name, files: [], skipped: 0 }
  try {
    if (repo.size) city = archive(repo.name, gh('api', path + '/zipball'))
    if (activity) city.agentEvents = readActivity(repo.full_name)
  } catch {
    city.issue = 'Kunde inte läsa arkivet'
  }
  return {
    ...city,
    primary: repo.language,
    private: repo.private,
    updated: repo.pushed_at,
    size: repo.size,
  }
}

export function readActivity(fullName: string) {
  const path = 'repos/' + fullName
  const tasksList = []
  try {
    const pullRequests = JSON.parse(
      gh('api', path + '/pulls?state=all&sort=updated&per_page=5').toString(),
    )
    for (const pr of pullRequests) {
      pr.files = JSON.parse(
        gh('api', path + '/pulls/' + pr.number + '/files?per_page=100').toString(),
      )
    }
    tasksList.push(...tasks(pullRequests))
  } catch {
    console.warn('PR-data saknas')
  }
  try {
    tasksList.push(...tasks(JSON.parse(gh('api', path + '/actions/runs?per_page=5').toString())))
  } catch {
    console.warn('CI-data saknas')
  }
  return tasksList
}
