import { preview } from 'vite'
import { pathToFileURL } from 'node:url'
import { repository } from './git.ts'

export async function serve(path: string) {
  const read = repository(path)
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
          server.middlewares.use((req, res, next) => {
            if (req.url !== '/__stad') return next()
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
              console.error(error)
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
