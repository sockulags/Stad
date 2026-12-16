import './style.css'
import { analysisWorker, resource, offline } from './resources.ts'
import { snapshotLimits, volume, isTest } from './scale.ts'
import { language } from './languages.ts'
import { selected, attachCoverage, markGraph } from './metrics.ts'
import { tasks, type Task, actorColor } from './events.ts'
import { meeting } from './meeting.ts'
import { harbor } from './harbor.ts'
import { profile, type Traffic } from './profile.ts'
import './timeline.css'
import './explore.css'
import { timeline, type Recording } from './timeline.ts'
import type { Chronicle } from './history.ts'
import {
  createElement,
  Search,
  FolderOpen,
  CircleHelp,
  FolderGit2,
  Building2,
  CodeXml,
  GitFork,
  Network,
  Layers,
  ChevronDown,
  Rotate3D,
  Plus,
  Minus,
  Scan,
  X,
  RotateCcw,
  Footprints,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  History,
  SkipBack,
  SkipForward,
  Play,
  ChevronUp,
  Activity,
  Compass,
  Users,
  Moon,
  GitBranch,
  HardHat,
  ChartNoAxesColumn,
} from 'lucide'
import { districts, type City, type District, type Building } from './model.ts'
import { createScene, type Selection } from './scene.ts'

const icons = {
  Search,
  FolderOpen,
  CircleHelp,
  FolderGit2,
  Building2,
  CodeXml,
  GitFork,
  Network,
  Layers,
  ChevronDown,
  Rotate3D,
  Plus,
  Minus,
  Scan,
  X,
  RotateCcw,
  Footprints,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  History,
  SkipBack,
  SkipForward,
  Play,
  ChevronUp,
  Activity,
  Compass,
  Users,
  Moon,
  GitBranch,
  HardHat,
  ChartNoAxesColumn,
}
for (const el of document.querySelectorAll<HTMLElement>('[data-icon]')) {
  el.replaceWith(
    createElement(icons[el.dataset.icon as keyof typeof icons], {
      width: 18,
      height: 18,
      'stroke-width': 1.8,
      'aria-hidden': 'true',
    }),
  )
}
const get = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
function el<K extends keyof HTMLElementTagNameMap>(tag: K, text = '', cls = '') {
  const element = document.createElement(tag)
  element.textContent = text
  element.className = cls
  return element
}
const fmt = (n: number) => n.toLocaleString('sv-SE')
const folder = get<HTMLInputElement>('folder'),
  finder = get<HTMLDialogElement>('finder'),
  guide = get<HTMLDialogElement>('guide'),
  query = get<HTMLInputElement>('query')
const tip = get('tooltip'),
  detail = get('detail'),
  status = get('status')
let traffic: Traffic | undefined
let groups: District[] = []
let data: City
let files = new Map<string, Building>()
let colors = new Map<string, string>()
let selection: Selection = { links: false }
let busy = false,
  walking = false
let scene: ReturnType<typeof createScene> | undefined
let timer: number
function notify(msg: string, ms = 4500) {
  clearTimeout(timer)
  status.textContent = msg
  status.hidden = !msg
  if (ms) timer = window.setTimeout(() => (status.hidden = true), ms)
}
try {
  scene = createScene(get('city'), get('overlay'), {
    pick: (path) => select({ file: path, links: selection.links }),
    district: chooseGroup,
    hover(l, x, y) {
      tip.hidden = !l
      if (!l) return
      tip.textContent = l.file.path.split('/').pop() + ' · ' + fmt(l.file.lines) + ' rader'
      tip.style.left = Math.max(4, Math.min(x + 15, innerWidth - tip.offsetWidth - 6)) + 'px'
      tip.style.top = Math.max(8, y - tip.offsetHeight - 12) + 'px'
    },
  })
} catch {
  get('city').hidden = true
  get('tools').hidden = true
  get('modes').hidden = true
}
function dot(color: string) {
  const marker = el('span', '', 'dot')
  marker.style.setProperty('--color', color)
  return marker
}
function fileButton(f: Building, full = false) {
  const btn = el('button')
  btn.className = 'file'
  btn.title = f.path
  btn.append(
    dot(colors.get(f.path)!),
    el('span', full ? f.path : f.path.split('/').pop(), 'path'),
    el('small', fmt(f.lines)),
  )
  btn.onclick = () => {
    finder.close()
    select({ file: f.path, links: selection.links }, true)
  }
  return btn
}
function inspect(file: Building) {
  const row = el('div', '', 'row')
  const close = el('button', '', 'square close')
  close.setAttribute('aria-label', 'Stäng')
  close.append(createElement(X, { width: 18, height: 18 }))
  close.onclick = () => select({ links: selection.links }, true)
  row.append(dot(colors.get(file.path)!), el('h2', file.path.split('/').pop()), close)
  detail.replaceChildren(row, el('p', file.path))
  const metrics = el('div', '', 'metrics')
  const consumers = data.files.filter((f) => f.imports.includes(file.path))
  const metric = (n: number | null, title: string) => {
    const m = el('div')
    m.append(el('b', n === null ? '–' : fmt(n)), title)
    metrics.append(m)
  }
  metric(file.lines, 'Rader')
  metric(file.functions, 'Funktioner')
  metric(file.imports.length, 'Importer')
  detail.append(metrics)
  detail.append(
    el(
      'p',
      [
        language(file.path),
        isTest(file.path) ? 'Testfil' : '',
        file.complexity ? 'Komplexitet ' + file.complexity : '',
        file.coverage === undefined ? '' : Math.round(file.coverage * 100) + ' % radtäckning',
      ]
        .filter(Boolean)
        .join(' · '),
    ),
  )
  if (file.limitedImports) detail.append(el('p', 'Visar de första 256 matchande importerna.'))
  if (file.orphan) detail.append(el('p', 'Inga kända importörer i urvalet.'))
  if (file.cycleSize || file.cycle)
    detail.append(
      el('p', 'Importcykel · ' + (file.cycleSize ?? file.cycle?.length) + ' filer', 'changed'),
    )
  if (file.symbols?.length) {
    const symbols = el('details')
    symbols.append(el('summary', 'Funktioner och metoder · ' + file.symbols.length))
    for (const sym of file.symbols) {
      const b = el('button', '', 'symbol')
      b.append(
        el('span', sym.name, 'path'),
        el('small', 'Rad ' + sym.line + ' · K ' + sym.complexity),
      )
      b.onclick = () => {
        if (walking) setWalk(false)
        scene?.focusLine(file.path, sym.line)
        for (const btn of symbols.querySelectorAll('button'))
          btn.setAttribute('aria-pressed', String(btn === b))
      }
      symbols.append(b)
    }
    detail.append(symbols)
  }
  const change = lastRecording?.changes.find((c) => c.path === file.path)
  if (change)
    detail.append(
      el(
        'p',
        (change.kind === 'added' ? 'Ny fil' : 'Ändrad fil') +
          ' · ' +
          (change.delta > 0 ? '+' : '') +
          change.delta +
          ' rader',
        change.kind,
      ),
    )
  if (traffic) {
    for (const [heading, side] of [
      ['Anropar', 'from'],
      ['Anropas av', 'to'],
    ] as const) {
      const pairs = traffic.flows.filter((pair) => pair[side] === file.path)
      detail.append(el('h3', heading + ' · stickprov (' + pairs.length + ' filpar)'))
      for (const pair of pairs) {
        const f = files.get(side === 'from' ? pair.to : pair.from)
        if (!f) continue
        const btn = fileButton(f)
        btn.querySelector('small')!.textContent = fmt(pair.count)
        detail.append(btn)
      }
    }
    detail.scrollTop = 0
    return
  }
  if (file.functions === null)
    detail.append(el('p', 'Kunde bara läsa antalet rader i den här filen.'))
  for (const [name, list] of [
    ['Importerar', file.imports.map((p) => files.get(p)!)],
    ['Importeras av', consumers],
  ] as const) {
    detail.append(el('h3', name + ' (' + list.length + ')'))
    for (const f of list) detail.append(fileButton(f))
  }
  detail.scrollTop = 0
}
function select(next: Selection, move = false, auto = false) {
  if (!data) return
  if (!auto && (next.file || move)) travel.pause()
  if (walking && move && next.file) setWalk(false)
  selection = next
  tip.hidden = true
  const file = next.file && files.get(next.file)
  detail.hidden = !file
  if (file) inspect(file)
  const active = next.links || !!file
  get('trafficInfo').hidden = !traffic || !!file
  get('traffic').setAttribute('aria-pressed', String(!!traffic))
  get('buildings').setAttribute('aria-pressed', String(!traffic && !walking && !active))
  get('links').setAttribute('aria-pressed', String(!traffic && !walking && active))
  for (const [i, btn] of [...get('groups').children].entries())
    btn.setAttribute('aria-pressed', String(i === next.district))
  const count = scene?.select({ ...next, traffic }, move)
  if (count && count > 3000)
    notify('Fler än 3 000 beroenden. Välj en fil eller stadsdel för att se kopplingarna.')
  if (count === 0 && next.links && !file) notify('Inga lokala beroenden hittades i urvalet.')
}
function chooseGroup(id: number) {
  select({ district: id === selection.district ? undefined : id, links: selection.links }, true)
  if (matchMedia('(max-width:850px)').matches) collapse(true)
}
function collapse(hide: boolean) {
  get('groups').hidden = hide
  get('toggle').setAttribute('aria-expanded', String(!hide))
}
const travel = timeline(show, (path) => select({ file: path, links: false }, true))
let latest: City
let lastRecording: Recording | undefined
let versionTag = ''
let local = location.hostname === '127.0.0.1' && new URLSearchParams(location.search).has('local')
let watching = false
let generation = 0
let releases: Chronicle | undefined
const compact = matchMedia('(max-width:850px), (max-height:600px)')
compact.addEventListener('change', () => collapse(compact.matches))
function show(city: City, recording?: Recording) {
  if (!recording && !city.files.length && !local) {
    notify('Hittade inga läsbara källfiler.')
    return
  }
  if (!recording) {
    travel.hide()
    latest = city
    local = false
    versionTag = ''
  } else if (recording.live) latest = city
  traffic = undefined
  const keep = recording?.keepCamera
  lastRecording = recording
  setWalk(false)
  if (!keep) spin(false)
  if (city.files.length && city.files[0].orphan === undefined) markGraph(city.files)
  setMeeting(city)
  data = city
  groups = recording?.frame.map((b) => b.district) ?? districts(data.files)
  files = new Map(city.files.map((f) => [f.path, f]))
  colors = new Map(groups.flatMap((g) => g.items.map((f) => [f.path, g.color] as const)))
  get('projectName').textContent = city.name
  get('demoTag').hidden = !city.demo && !city.sample && !local
  get('demoTag').textContent =
    city.demo || city.sample ? 'Demo' : recording && !recording.live ? 'Git' : 'Live'
  get('count').textContent = fmt(city.files.length)
  get('lines').textContent = fmt(city.files.reduce((n, f) => n + f.lines, 0))
  get('edges').textContent = fmt(city.files.reduce((n, f) => n + f.imports.length, 0))
  get('groups').replaceChildren(
    ...groups.map((d) => {
      const btn = el('button')
      btn.append(dot(d.color), el('span', d.name, 'path'), el('small', String(d.items.length)))
      btn.disabled = !d.items.length
      btn.onclick = () => chooseGroup(d.id)
      btn.title = d.name
      return btn
    }),
  )
  if (!keep) collapse(compact.matches)
  scene?.show(groups, recording)
  showTasks(city.agentEvents ?? (recording?.live ? factoryJobs : []))
  select(
    keep
      ? {
          file: selection.file && files.has(selection.file) ? selection.file : undefined,
          district: groups.some((g) => g.id === selection.district && g.items.length)
            ? selection.district
            : undefined,
          links: selection.links,
        }
      : { links: false },
    false,
    true,
  )
  const partial = city.files.filter((f) => f.functions === null).length
  const messages = []
  if (!city.files.length) messages.push('Inga källfiler i det här steget.')
  if (city.skipped)
    messages.push(city.skipped + ' filer hoppades över på grund av gränser eller läsfel.')
  if (city.files.some((f) => f.limitedImports))
    messages.push('Vissa filer har fler än 256 importer. Kopplingarna är begränsade.')
  if (partial) messages.push(partial + ' filer kunde bara analyseras delvis.')
  if (!scene) messages.push('WebGL 2 saknas. Använd sökningen för att läsa filstatistik.')
  notify(messages.join(' '), scene ? 7000 : 0)
}
async function loadDemo() {
  if (busy) return
  busy = true
  try {
    show(await resource('demo'))
  } catch (error) {
    console.error(error)
    notify('Kunde inte visa demostaden. Öppna en lokal mapp.', 0)
  } finally {
    busy = false
  }
}
function openFolder(list: FileList) {
  if (busy || !list.length) return
  const name = list[0].webkitRelativePath.split('/')[0]
  const inputs = [...list]
    .map((f) => [f.webkitRelativePath.slice(name.length + 1), f] as [string, File])
    .filter(([p]) => selected(p))
    .sort(([a], [b]) => a.localeCompare(b, 'en'))
  let size = 0
  const entries = inputs
    .filter(([, f]) => {
      if (f.size > snapshotLimits.perFile || size + f.size > snapshotLimits.bytes) return false
      size += f.size
      return true
    })
    .slice(0, snapshotLimits.files)
  if (!entries.length) {
    notify('Ingen källfil på högst 2 MiB hittades.')
    return
  }
  busy = true
  notify('Analyserar ' + entries.length + ' filer lokalt…', 0)
  const worker = analysisWorker()
  worker.onmessage = ({ data }) => {
    if (data.progress) {
      notify('Läser lokalt · ' + fmt(data.progress) + ' av ' + fmt(entries.length) + ' filer', 0)
      return
    }
    busy = false
    worker.terminate()
    if (data.files.length) {
      data.localFolder = true
      openHarbor.remember(data)
    }
    show(data)
  }
  worker.onerror = () => {
    busy = false
    worker.terminate()
    notify('Analysen avbröts. Prova en mindre mapp.')
  }
  worker.postMessage({ name, entries, skipped: inputs.length - entries.length })
}
function results() {
  const q = query.value.toLowerCase().trim()
  const list = (data?.files ?? [])
    .filter(
      (f) =>
        f.path.toLowerCase().includes(q) ||
        f.symbols?.some((s) => s.name.toLowerCase().includes(q)),
    )
    .sort((a, b) => b.lines - a.lines)
  get('results').replaceChildren(
    ...list.slice(0, 200).map((f) => {
      const button = fileButton(f, true)
      const sym =
        q &&
        !f.path.toLowerCase().includes(q) &&
        f.symbols?.find((s) => s.name.toLowerCase().includes(q))
      if (sym) {
        button.querySelector('small')!.textContent = sym.name + ' · ' + sym.line
        button.onclick = () => {
          finder.close()
          select({ file: f.path, links: false })
          scene?.focusLine(f.path, sym.line)
        }
      }
      return button
    }),
  )
  if (list.length > 200)
    get('results').append(
      el('p', 'Visar 200 av ' + fmt(list.length) + ' träffar. Sök mer specifikt för att se fler.'),
    )
  if (!list.length) get('results').append(el('p', 'Inga matchande filer.'))
  get('results').scrollTop = 0
}
get('search').onclick = () => {
  travel.pause()
  query.value = ''
  results()
  finder.showModal()
  query.focus()
}
query.oninput = results
query.onkeydown = (e) => {
  const first = get('results').querySelector('button')
  if (e.key === 'Enter') {
    e.preventDefault()
    first?.click()
  }
  if (e.key === 'ArrowDown') {
    e.preventDefault()
    first?.focus()
  }
}
get('open').onclick = () => {
  travel.pause()
  if (!busy) folder.click()
}
folder.onchange = () => {
  if (folder.files) openFolder(folder.files)
  folder.value = ''
}
get('help').onclick = () => {
  travel.pause()
  guide.showModal()
}
get('demo').onclick = () => {
  guide.close()
  loadDemo()
}
for (const dialog of [
  guide,
  finder,
  get<HTMLDialogElement>('diffView'),
  get<HTMLDialogElement>('setup'),
  get<HTMLDialogElement>('profile'),
  ...['places', 'source', 'analysis', 'activity', 'meeting'].map((id) =>
    get<HTMLDialogElement>(id),
  ),
]) {
  dialog.querySelector<HTMLButtonElement>('.close')!.onclick = () => dialog.close()
  dialog.onclick = (e) => {
    const r = dialog.getBoundingClientRect()
    if (
      e.target === dialog &&
      (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
    )
      dialog.close()
  }
}
get('toggle').onclick = () => collapse(!get('groups').hidden)
function setWalk(enabled: boolean) {
  if (!scene || walking === enabled) return
  if (enabled) travel.pause()
  walking = enabled
  spin(false)
  document.body.classList.toggle('walking', enabled)
  get('walk').setAttribute('aria-pressed', String(enabled))
  scene.walk(enabled)
  if (enabled) notify('Gå med WASD eller pilarna. Dra för att se dig omkring.', 3200)
  else notify('')
}
get('walk').onclick = () => {
  if (!data) return
  setWalk(!walking)
  select({ links: false })
}
get('buildings').onclick = () => {
  traffic = undefined
  setWalk(false)
  select({ district: selection.district, links: false })
}
for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-key]')) {
  const key = btn.dataset.key!
  btn.onpointerdown = (e) => {
    btn.setPointerCapture(e.pointerId)
    scene?.keys.add(key)
  }
  btn.onlostpointercapture = () => scene?.keys.delete(key)
}
window.addEventListener('blur', () => scene?.keys.clear())
window.addEventListener('keyup', (e) => scene?.keys.delete(e.code))
document.addEventListener('focusin', () => {
  if (document.querySelector('dialog[open]')) scene?.keys.clear()
})
get('links').onclick = () => {
  traffic = undefined
  setWalk(false)
  select({ district: selection.district, links: true })
}
get('plus').onclick = () => scene?.zoom(1.33)
get('minus').onclick = () => scene?.zoom(0.75)
function spin(enabled: boolean) {
  get('spin').setAttribute('aria-pressed', String(enabled))
  scene?.rotate(enabled)
}
get('spin').onclick = () => spin(get('spin').getAttribute('aria-pressed') !== 'true')
get('reset').onclick = () => {
  traffic = undefined
  spin(false)
  select({ links: false })
  scene?.reset()
}
document.addEventListener('keydown', (e) => {
  if (document.querySelector('dialog[open]')) return
  if (e.key === '/' || ((e.metaKey || e.ctrlKey) && e.key === 'k')) {
    e.preventDefault()
    get('search').click()
  }
  if (e.key === 'Escape') {
    travel.pause()
    if (!selection.file) {
      if (!walking) traffic = undefined
      setWalk(false)
    }
    select({ links: false }, !walking)
  }
  if (
    walking &&
    /^(Key[WASD]|Arrow(Left|Right|Up|Down))$/.test(e.code) &&
    !e.ctrlKey &&
    !e.metaKey &&
    !e.altKey
  ) {
    e.preventDefault()
    scene?.keys.add(e.code)
  }
})

function closeHistory() {
  generation++
  travel.hide()
  if (local) {
    if (latest) {
      const snapshot = latest
      show(snapshot)
      local = true
      get('demoTag').hidden = false
      get('demoTag').textContent = 'Git'
    }
    versionTag = ''
  } else if (latest) show(latest)
}
async function refresh() {
  if (
    !local ||
    watching ||
    busy ||
    document.hidden ||
    document.querySelector('dialog[open]') ||
    walking
  )
    return
  if (travel.visible() && !travel.atLive()) return
  watching = true
  const request = generation
  try {
    const response = await fetch('./__stad', {
      headers: { 'X-Stad-Local': '1', 'If-None-Match': versionTag },
    })
    if (response.status === 304) return
    if (!response.ok) throw Error('Kunde inte läsa Git')
    const history = (await response.json()) as Chronicle
    if (!local || busy || walking || request !== generation) return
    if (travel.open(history, true)) versionTag = response.headers.get('etag') ?? ''
    else if (!history.frames.some((f) => f.files.length)) notify('Hittade inga källfiler i repot.')
  } catch {
    if (local) notify('Kontakten med Git bröts. Försöker igen…')
  } finally {
    watching = false
  }
}
get('endHistory').onclick = closeHistory
get('history').onclick = async () => {
  if (busy) return
  if (travel.visible()) {
    closeHistory()
    return
  }
  if (local) {
    setWalk(false)
    await refresh()
    return
  }
  if (!data?.demo) {
    get<HTMLDialogElement>('setup').showModal()
    return
  }
  busy = true
  try {
    releases ??= (await resource('releases')) as Chronicle
    travel.open(releases)
  } catch (error) {
    console.error(error)
    notify('Det gick inte att öppna historiken.')
  } finally {
    busy = false
  }
}
let factoryJobs: Task[] = [],
  lastFactory = ''
if (offline) {
  document.title = 'Stad · Offline'
  get('team').hidden = true
  get('github').hidden = true
  get('open').title = 'Öppna mapp lokalt · Offline'
  get('guide').prepend(
    el(
      'p',
      'Offlineversion · Den här filen innehåller hela appen. Nätverksanslutningar är spärrade.',
    ),
  )
}
const setMeeting = meeting(
  () => scene?.pose() ?? { x: 0, z: 0, walk: false, yaw: 0 },
  (others) => scene?.others(others),
  notify,
)
const openHarbor = harbor((city) => show(city), local)
get('harbor').onclick = () => {
  travel.pause()
  spin(false)
  openHarbor.launch()
}
if (local) {
  refresh()
  async function poll() {
    if (!local) return
    if (document.hidden) {
      window.setTimeout(poll, 7000)
      return
    }
    try {
      const r = await fetch('./__factory', { headers: { 'X-Stad-Local': '1' } })
      if (!r.ok) throw Error()
      const jobs = await r.json()
      if (!jobs) return
      const key = JSON.stringify(jobs)
      if (key !== lastFactory && local) {
        lastFactory = key
        factoryJobs = jobs
        if (lastRecording?.live) showTasks(jobs)
      }
    } catch {
      if (local) notify('Kunde inte hämta Factory-tråden. Kontrollera anslutningen.')
    }
    if (local) window.setTimeout(poll, 7000)
  }
  poll()
  window.setInterval(() => {
    if (travel.visible() || !latest) refresh()
  }, 2000)
} else
  loadDemo().then(() => {
    if (data?.demo) {
      if (['#skargard', '#miljon'].includes(location.hash)) get('harbor').click()
      if (location.hash === '#historik') get('history').click()
      if (location.hash === '#trafik') get('traffic').click()
    }
  })

const profileDialog = get<HTMLDialogElement>('profile')
const profileFile = get<HTMLInputElement>('cpu')
function applyTraffic(stats: Traffic, source: string) {
  if (!stats.matched) {
    notify('Inga matchande anrop mellan filer. Kontrollera sökvägar och vald mapp.')
    return
  }
  traffic = stats
  get('trafficSummary').textContent = 'CPU-profil · ' + fmt(stats.flows.length) + ' filpar'
  get('profileSource').textContent =
    source +
    ' · ' +
    fmt(stats.matched) +
    ' av ' +
    fmt(stats.total) +
    ' stickprov innehöll minst ett anrop mellan två filer i staden.'
  get('pairs').replaceChildren(
    ...stats.flows.slice(0, 150).map((pair) => {
      const button = el('button', '', 'file')
      button.title = pair.from + ' → ' + pair.to
      button.append(
        dot(colors.get(pair.from)!),
        el('span', pair.from.split('/').pop() + ' → ' + pair.to.split('/').pop(), 'path'),
        el('small', fmt(pair.count)),
      )
      button.onclick = () => {
        profileDialog.close()
        select({ links: false, file: pair.from }, true)
      }
      return button
    }),
  )
  get('loadCPU').hidden = !!data.demo
  select({ links: false })
}
get('trafficInfo').onclick = () => profileDialog.showModal()
get('traffic').onclick = async () => {
  if (!data || busy) return
  if (traffic) {
    traffic = undefined
    select({ links: false })
    return
  }
  if (travel.visible()) closeHistory()
  if (!data.demo) {
    profileFile.click()
    return
  }
  busy = true
  try {
    applyTraffic(
      await resource('traffic'),
      'Three.js r187 · 64 kuber, rotation och stråltest i Node',
    )
  } catch {
    notify('Kunde inte läsa demoprofilen.')
  } finally {
    busy = false
  }
}
get('loadCPU').onclick = () => {
  profileDialog.close()
  profileFile.click()
}
profileFile.onchange = async () => {
  const file = profileFile.files?.[0]
  profileFile.value = ''
  if (!file || busy) return
  if (file.size > 24 * 1024 * 1024) {
    notify('Välj en CPU-profil på högst 24 MiB.')
    return
  }
  busy = true
  try {
    const stats = profile(JSON.parse(await file.text()), new Set(files.keys()))
    applyTraffic(stats, file.name)
  } catch {
    notify('Kunde inte läsa filen. Välj en V8-profil i .cpuprofile-format.')
  } finally {
    busy = false
  }
}

const analysis = get<HTMLDialogElement>('analysis')
let filter = 0
const filters = [...get('filters').querySelectorAll('button')]
function risks() {
  const population = data.files
  const { tests } = volume(data)
  const measured = population.filter((f) => f.coverage !== undefined)
  const cycles = population.filter((f) => f.cycleSize || f.cycle)
  get('riskSummary').textContent =
    population.length +
    ' filer · ' +
    cycles.length +
    ' i cykler · ' +
    measured.length +
    ' med mätt testtäckning' +
    (tests ? ' · ' + fmt(tests) + ' rader i testfiler' : '')
  get('explanation').textContent = [
    'Fler vägval ger högre uppskattad cyklomatisk komplexitet. Rost syns vid 30 eller fler, eller vid en importcykel.',
    'Filer som via en eller flera importer leder tillbaka till sig själva. Välj ett hus för att följa kopplingarna.',
    'Möjligen oanvända filer. Även startfiler, tester och dynamiska importer kan hamna här.',
    'Andelen körda rader enligt LCOV styr husets belysning. Saknade mätningar räknas inte som noll.',
  ][filter]
  const list = [
    population.filter((f) => f.complexity).sort((a, b) => b.complexity! - a.complexity!),
    cycles,
    population.filter((f) => f.orphan),
    measured.sort((a, b) => a.coverage! - b.coverage!),
  ][filter]
  filters.forEach((b, i) => b.setAttribute('aria-pressed', String(filter === i)))
  const pane = get('riskList')
  pane.replaceChildren()
  pane.scrollTop = 0
  let cursor = 0
  function page() {
    const buttons = list.slice(cursor, cursor + 200).map((f) => {
      const b = fileButton(f, true)
      b.querySelector('small')!.textContent = [
        'K ' + f.complexity,
        (f.cycleSize ?? f.cycle?.length) + ' filer',
        f.lines + ' rader',
        Math.round(100 * f.coverage!) + ' %',
      ][filter]
      b.onclick = () => {
        analysis.close()
        traffic = undefined
        select({ file: f.path, links: false }, true)
      }
      return b
    })
    pane.append(...(buttons.length ? buttons : [el('p', 'Inga filer i den här kategorin.')]))
    cursor += buttons.length
    if (cursor < list.length) {
      const more = el('button', 'Visa fler · ' + fmt(list.length - cursor) + ' kvar', 'file')
      more.onclick = () => {
        more.remove()
        page()
      }
      pane.append(more)
    }
  }
  page()
}
filters.forEach(
  (b, i) =>
    (b.onclick = () => {
      filter = i
      risks()
    }),
)
get('health').onclick = () => {
  if (!data) return
  travel.pause()
  risks()
  analysis.showModal()
}
const lcov = get<HTMLInputElement>('coverage')
get('loadCoverage').onclick = () => lcov.click()
lcov.onchange = async () => {
  const file = lcov.files?.[0]
  lcov.value = ''
  if (!file) return
  const city = data
  const text = file.size < 12 * 1024 * 1024 ? await file.text() : ''
  if (data !== city) return
  const found = attachCoverage(city.files, text)
  if (!found) {
    get('riskSummary').textContent = 'Ingen matchande täckning. Välj lcov.info under 12 MiB.'
    return
  }
  scene?.show(groups, lastRecording)
  select(selection)
  filter = 3
  risks()
}
const activity = get<HTMLDialogElement>('activity'),
  jobFile = get<HTMLInputElement>('jobFile')
const states = {
  work: 'Pågår',
  proposal: 'Bygglov',
  merged: 'Godkänt',
  done: 'Avslutat',
  failed: 'Fel',
}
function showTasks(items: Task[]) {
  const list = items.map((t) => ({
    ...t,
    paths: t.paths.flatMap((path) => {
      if (files.has(path)) return [path]
      const matches = data.files.filter((f) => path.endsWith('/' + f.path))
      return matches.length === 1 ? [matches[0].path] : []
    }),
  }))
  scene?.activity(list)
  get('jobs').toggleAttribute(
    'data-error',
    list.some((t) => t.state === 'failed'),
  )
  get('jobs').toggleAttribute(
    'data-live',
    list.some((t) => t.state === 'work'),
  )
  get('activitySummary').textContent =
    (data.sample ? 'Exempel · ' : '') +
    (list.length
      ? list.length +
        ' händelser. Gult visar bygglov, grönt godkända ändringar och rött fel. Välj en fil för att flyga dit.'
      : 'Inga händelser här. Prova demoön Kajen eller öppna en händelsefil.')
  get('workList').replaceChildren(
    ...list.map((t) => {
      const item = el('details')
      const header = el('summary', '', 'file')
      header.append(
        dot(actorColor(t.actor)),
        el('span', t.actor + ' · ' + t.title, 'path'),
        el('small', states[t.state]),
      )
      item.append(header)
      if (!t.paths.length) item.append(el('p', 'Ingen fil kunde kopplas till händelsen.'))
      for (const path of t.paths) {
        const b = fileButton(files.get(path)!, true)
        b.onclick = () => {
          activity.close()
          select({ file: path, links: false }, true)
        }
        item.append(b)
      }
      return item
    }),
  )
}
get('jobs').onclick = () => {
  if (!data) return
  travel.pause()
  activity.showModal()
}
get('loadJobs').onclick = () => jobFile.click()
jobFile.onchange = async () => {
  const file = jobFile.files?.[0]
  jobFile.value = ''
  if (!file) return
  const city = data
  try {
    if (file.size > 5 * 1024 * 1024) throw Error()
    const items = tasks(JSON.parse(await file.text()))
    if (!items.length || city !== data) throw Error()
    city.agentEvents = items
    showTasks(items)
  } catch {
    get('activitySummary').textContent = 'Inga giltiga händelser. Välj en JSON-fil på högst 5 MiB.'
  }
}
