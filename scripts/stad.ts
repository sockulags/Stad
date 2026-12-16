import { listRepos, readCity, type Repo } from './github.ts'
import { tasks } from '../src/events.ts'
import { preview } from 'vite'
import { pathToFileURL } from 'node:url'
import { repository } from './git.ts'

export async function serve(path: string) {
  const read = repository(path)
  let repos: Repo[] = []
  const factory = process.env.STAD_FACTORY_URL
  const { history } = read()
  console.log(history.name, '·', history.frames.length - 1, 'commits + arbetsmapp')
  const server = await preview({
    configFile: false,
    base: './',
    preview: { host: '127.0.0.1', port: 4173, cors: false },
    plugins: [
      {
        name: 'stad-local',
        configurePreviewServer(server) {
          server.middlewares.use(async (req, res, next) => {
            const route = req.url?.split('?')[0] ?? ''
            if (!['/__stad', '/__repos', '/__repo', '/__factory'].includes(route)) return next()
            const host = '127.0.0.1:' + req.socket.localPort
            if (
              req.method !== 'GET' ||
              req.headers.host !== host ||
              req.headers['x-stad-local'] !== '1' ||
              (req.headers.origin && req.headers.origin !== 'http://' + host)
            ) {
              res.writeHead(403).end()
              return
            }
            try {
              res.setHeader('Cache-Control', 'no-store')
              const json = (data: unknown) => {
                res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(data))
              }
              if (route === '/__repos') {
                const { owner, list } = listRepos()
                repos = list
                return json({
                  owner,
                  list: list.map(({ name, private: priv, language }) => ({
                    name,
                    private: priv,
                    language,
                  })),
                })
              }
              if (route === '/__repo') {
                const name = new URLSearchParams(req.url?.split('?')[1]).get('name')
                const repo = repos.find((r) => r.name === name)
                if (!repo) {
                  res.writeHead(404).end()
                  return
                }
                return json(readCity(repo, true))
              }
              if (route === '/__factory') {
                if (!factory) return json(null)
                const token = process.env.STAD_FACTORY_TOKEN
                const response = await fetch(factory, {
                  headers: token ? { Authorization: 'Bearer ' + token } : {},
                  signal: AbortSignal.timeout(6000),
                  redirect: 'error',
                })
                if (!response.ok) throw Error('Factory')
                return json(tasks(await response.json()))
              }
              const { tag, history } = read()
              const etag = '"' + tag + '"'
              res.setHeader('Cache-Control', 'no-store')
              res.setHeader('ETag', etag)
              if (req.headers['if-none-match'] === etag) {
                res.writeHead(304).end()
                return
              }
              res
                .writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' })
                .end(JSON.stringify(history))
            } catch (error) {
              console.error('Kunde inte läsa', route)
              res.writeHead(503).end()
            }
          })
        },
      },
    ],
  })
  return server
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const server = await serve(process.argv[2] ?? '.')
    console.log('Öppna', server.resolvedUrls!.local[0] + '?local=1')
  } catch (error) {
    console.error('Kunde inte starta Stad. Välj rotmappen i ett Git-repo med minst en commit.')
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  }
}
