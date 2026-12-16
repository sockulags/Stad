import type { City } from './model.ts'
import { hash } from './layout.ts'
import { guest, type Guest, type Packet, type Note } from './presence.ts'
const get = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
function uid() {
  return Array.from(crypto.getRandomValues(new Uint8Array(12)), (v) =>
    v.toString(16).padStart(2, '0'),
  ).join('')
}
export function meeting(
  pose: () => Omit<Guest, 'name' | 'id'>,
  draw: (guests: Guest[]) => void,
  notify: (s: string) => void,
) {
  const key = location.hash.match(/^#rum=([a-f0-9]{48})$/)?.[1]
  const dialog = get<HTMLDialogElement>('meeting'),
    help = get('roomHelp'),
    messages = get('messages')
  const line = get<HTMLInputElement>('line'),
    alias = get<HTMLInputElement>('alias'),
    team = get('team')
  const join = get<HTMLFormElement>('join'),
    chat = get('chat')
  const id = uid()
  let map = '',
    name = '',
    interval = 0,
    pending = false,
    epoch = 0,
    cityName = ''
  let channel: BroadcastChannel | undefined
  const peers = new Map<string, { p: Guest; seen: number }>()
  const received = new Set<string>()
  const queue: Note[] = []
  const connectInfo = () =>
    (help.textContent = key
      ? 'Nätverksrum · ' +
        cityName +
        '. Deltagarna ser ditt visningsnamn, din position och chatten. Alla öppnar själva samma projekt.'
      : 'Möt andra flikar i den här webbläsaren. För flera enheter på samma betrodda nätverk kör du npm run room lokalt. Öppna sedan samma rumslänk och stad på båda enheterna.')
  team.onclick = () => {
    connectInfo()
    dialog.showModal()
  }
  function refresh() {
    for (const [pid, { seen }] of peers) if (Date.now() - seen > 5000) peers.delete(pid)
    const all = [...peers.values()].map((v) => v.p)
    get('people').textContent = [name + ' (du)', ...all.map((p) => p.name)].join(' · ')
    draw(all)
  }
  function note(m: Note) {
    if (received.has(m.id)) return
    received.add(m.id)
    const p = document.createElement('p')
    const author = document.createElement('strong')
    author.textContent = m.name + '  '
    p.append(author, m.text)
    messages.append(p)
    while (messages.childElementCount > 50) messages.firstChild!.remove()
    messages.scrollTop = messages.scrollHeight
    if (!dialog.open) notify(m.name + ' · ' + m.text)
  }
  const packet = (): Packet => ({ map, person: { id, name, ...pose() } })
  const post = (body: Packet) =>
    fetch('./__room', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(3500),
    })
  async function tick() {
    if (pending || !name) return
    const gen = epoch
    const body = packet()
    body.say = queue[0]
    if (key) {
      pending = true
      try {
        const r = await post(body)
        if (!r.ok) throw Error()
        const result = (await r.json()) as { people: Guest[]; notes: Note[] }
        if (gen !== epoch) return
        peers.clear()
        for (const p of result.people)
          if (guest(p) && p.id !== id) peers.set(p.id, { p, seen: Date.now() })
        for (const m of result.notes) note(m)
        if (body.say) queue.shift()
        connectInfo()
      } catch {
        if (gen === epoch)
          help.textContent = 'Ingen kontakt med rummet. Kontrollera länken och att värden kör Stad.'
      } finally {
        if (gen === epoch) pending = false
      }
    } else {
      channel?.postMessage(body)
      if (body.say) {
        note(body.say)
        queue.shift()
      }
    }
    if (gen === epoch) refresh()
  }
  function leave() {
    if (!name) return
    const body = { ...packet(), exit: true }
    if (key) post(body).catch(() => {})
    else channel?.postMessage(body)
    epoch++
    channel?.close()
    channel = undefined
    pending = false
    clearInterval(interval)
    team.setAttribute('aria-pressed', 'false')
    chat.hidden = true
    join.hidden = false
    peers.clear()
    received.clear()
    queue.length = 0
    messages.replaceChildren()
    draw([])
    name = ''
  }
  join.onsubmit = (e) => {
    e.preventDefault()
    if (!alias.value.trim() || !map) return
    if (!key && !window.BroadcastChannel) {
      help.textContent = 'Den här webbläsaren stöder inte flikmöten.'
      return
    }
    name = alias.value.trim().slice(0, 24)
    team.setAttribute('aria-pressed', 'true')
    chat.hidden = false
    join.hidden = true
    if (!key) {
      channel = new BroadcastChannel('stad-' + map)
      channel.onmessage = ({ data: b }: { data: Packet }) => {
        if (b.map !== map || !guest(b.person) || b.person.id === id) return
        if (b.exit) peers.delete(b.person.id)
        else peers.set(b.person.id, { p: b.person, seen: Date.now() })
        if (b.say) note(b.say)
        refresh()
      }
    }
    refresh()
    tick()
    interval = window.setInterval(tick, key ? 320 : 150)
  }
  get<HTMLFormElement>('say').onsubmit = (e) => {
    e.preventDefault()
    if (!line.value.trim()) return
    queue.push({ id: uid(), name, text: line.value.trim() })
    line.value = ''
    tick()
  }
  get('disconnect').onclick = leave
  window.addEventListener('pagehide', leave)
  return (city: City) => {
    const stable = city.files
      .map((f) => [f.path, f.lines, f.functions])
      .sort(([a], [b]) => String(a).localeCompare(String(b), 'en'))
    const next = String(hash(JSON.stringify([city.name, stable])))
    if (map !== next && name) {
      leave()
      notify('Mötet avslutades när stadskartan ändrades.')
    }
    map = next
    cityName = city.name
  }
}
