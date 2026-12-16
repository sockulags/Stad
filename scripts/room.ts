import { randomBytes } from 'node:crypto'
import { networkInterfaces } from 'node:os'
import { pathToFileURL } from 'node:url'
import { preview } from 'vite'
import { guest, type Guest, type Packet, type Note } from '../src/presence.ts'

// Only the static build and the ephemeral presence service are exposed here.
// The GitHub CLI, Factory API and local history belong to the loopback server.
export async function room(host = '127.0.0.1', port = 4180) {
  const key = randomBytes(24).toString('hex')
  const sessions = new Map<
    string,
    { players: Map<string, { p: Guest; at: number }>; notes: Note[] }
  >()
  function clean() {
    for (const [id, s] of sessions) {
      for (const [pid, p] of s.players) if (Date.now() - p.at > 8000) s.players.delete(pid)
      if (!s.players.size) sessions.delete(id)
    }
  }
  const server = await preview({
    configFile: false,
    base: './',
    preview: { host, port, cors: false },
    plugins: [
      {
        name: 'stad-room',
        configurePreviewServer(s) {
          s.middlewares.use(async (req, res, next) => {
            if (req.url !== '/__room') return next()
            res.setHeader('Cache-Control', 'no-store')
            if (
              req.method !== 'POST' ||
              req.headers.authorization !== 'Bearer ' + key ||
              req.headers['content-type'] !== 'application/json' ||
              (req.headers.origin && req.headers.origin !== 'http://' + req.headers.host)
            ) {
              res.writeHead(403).end()
              return
            }
            try {
              let body = ''
              req.setEncoding('utf8')
              for await (const part of req) {
                body += part
                if (body.length > 3000) throw Error()
              }
              const { map, person, say, exit } = JSON.parse(body) as Packet
              if (!guest(person) || typeof map !== 'string' || !/^\d{1,10}$/.test(map))
                throw Error()
              const { id, name, x, z, yaw, walk } = person
              clean()
              if (!sessions.has(map)) {
                if (sessions.size >= 32) throw Error()
                sessions.set(map, { players: new Map(), notes: [] })
              }
              const { players, notes } = sessions.get(map)!
              if (players.size >= 24 && !players.has(id)) throw Error()
              if (exit) players.delete(id)
              else {
                players.set(id, { p: { id, name, x, z, yaw, walk }, at: Date.now() })
                if (
                  say &&
                  /^[a-f0-9]{24}$/.test(say.id) &&
                  typeof say.text === 'string' &&
                  !notes.some((m) => m.id === say.id)
                ) {
                  notes.push({ id: say.id, name, text: say.text.slice(0, 240) })
                  if (notes.length > 50) notes.shift()
                }
              }
              res
                .writeHead(200, { 'Content-Type': 'application/json' })
                .end(JSON.stringify({ people: [...players.values()].map((v) => v.p), notes }))
            } catch {
              res.writeHead(400).end()
            }
          })
        },
      },
    ],
  })
  const interval = setInterval(clean, 5000)
  interval.unref()
  server.httpServer.once('close', () => clearInterval(interval))
  return { key, server }
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const { key, server } = await room('0.0.0.0')
  const address = server.httpServer.address()
  if (address && typeof address !== 'string') {
    console.log(
      'Använd bara på ett betrott nät. Alla med länken kan delta. Öppna samma stad och välj Mötesplats.',
    )
    for (const iface of Object.values(networkInterfaces()))
      for (const ip of iface ?? []) {
        if (ip.family === 'IPv4')
          console.log('http://' + ip.address + ':' + address.port + '/#rum=' + key)
      }
  }
}
