import { resource } from './resources.ts'
import { chart, days, shared, tone } from './islands.ts'
import { fmtLines, volume, withoutTests } from './scale.ts'
import { exampleCities, unpack, metropolis, type Catalog } from './catalog.ts'
import { language } from './languages.ts'
import type { City } from './model.ts'

const get = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
function el<K extends keyof HTMLElementTagNameMap>(tag: K, text: string, css = '') {
  const e = document.createElement(tag)
  e.className = css
  e.textContent = text
  return e
}
export function harbor(open: (city: City) => void, local: boolean) {
  const atlas = get<HTMLDialogElement>('atlas'),
    places = get<HTMLDialogElement>('places'),
    source = get<HTMLDialogElement>('source')
  const info = get('islandInfo'),
    msg = get('chartMessage'),
    q = get<HTMLInputElement>('islandQuery'),
    input = get<HTMLInputElement>('mapFile')
  let map: ReturnType<typeof chart> | undefined,
    catalog: Catalog,
    night = false
  const legend = 'Större ö = fler rader · Tryck på en ö'
  let reference = location.hash === '#miljon',
    includeTests = true,
    active = -1
  let full: City[] = [],
    visible: City[] = []
  const localProjects = new Map<string, City>()
  const sample = metropolis()
  const toggle = get('includeTests'),
    million = get('million')
  toggle.onclick = () => {
    includeTests = !includeTests
    paint(active)
  }
  million.onclick = () => {
    reference = !reference
    paint()
  }
  function remember(city: City) {
    localProjects.set(city.name, city)
    includeTests = true
    reference = false
  }
  function pick(i: number) {
    active = i
    places.close()
    map?.focus(i)
    info.hidden = i < 0
    msg.textContent = i < 0 ? legend : ''
    if (i < 0) return
    const city = visible[i]
    const age = days(city)
    const popular = city.files.reduce((n, f) => n + f.lines, 0)
    const tasks = city.agentEvents ?? []
    const failures = tasks.filter((t) => t.state === 'failed').length
    const head = el('div', '', 'row')
    const close = el('button', '×', 'close')
    close.setAttribute('aria-label', 'Avmarkera')
    close.onclick = () => pick(-1)
    head.append(
      el('h2', city.name),
      el(
        'small',
        city.sample ? 'Demo' : city.localFolder ? 'Lokalt' : city.private ? 'Privat' : 'Publikt',
      ),
      close,
    )
    const details = [
      city.primary || language(city.files[0]?.path ?? ''),
      city.files.length.toLocaleString('sv-SE') + ' filer',
      popular ? popular.toLocaleString('sv-SE') + ' rader' : '',
      city.skipped ? city.skipped + ' överhoppade' : '',
      age === undefined ? '' : age < 1 ? 'Push i dag' : 'Push för ' + Math.floor(age) + ' d sedan',
    ]
    info.replaceChildren(head, el('p', details.filter(Boolean).join(' · ')))
    const { total, tests, testFiles } = volume(full[i])
    if (tests && total) {
      const meter = el('div', '', 'testMeter')
      meter.style.setProperty('--tests', (100 * tests) / total + '%')
      const parts = el('div', '', 'row testParts')
      parts.append(
        el('span', fmtLines(total - tests) + ' övrigt'),
        el(
          'span',
          tests.toLocaleString('sv-SE') +
            ' testrader · ' +
            ((tests / total) * 100).toLocaleString('sv-SE', { maximumFractionDigits: 1 }) +
            ' %',
        ),
      )
      info.append(meter, parts)
      meter.title = testFiles + ' testfiler enligt sökväg'
    }
    if (tasks.length)
      info.append(
        el(
          'p',
          tasks.length + ' händelser · ' + failures + ' fel i urvalet',
          failures ? 'changed' : '',
        ),
      )
    const peers = visible
      .map((c, index) => ({ index, name: c.name, common: i === index ? [] : shared(city, c) }))
      .filter((p) => p.common.length)
      .sort((a, b) => b.common.length - a.common.length)
    if (peers.length) {
      const links = el('div', '', 'siblings')
      for (const peer of peers) {
        const b = el('button', peer.name + ' · ' + peer.common.length)
        b.title = peer.common.join(', ')
        b.onclick = () => pick(peer.index)
        links.append(b)
      }
      info.append(el('small', 'Gemensamma paket med andra öar'), links)
    }
    if (!city.files.length)
      info.append(
        el(
          'p',
          !includeTests && testFiles
            ? 'Bara testfiler i projektet.'
            : (city.issue ??
                (city.size ? 'Inga filer i de språk och storlekar som stöds.' : 'Tomt repo.')),
        ),
      )
    else {
      const enter = el('button', 'Flyg till staden →', 'primary')
      enter.id = 'enterCity'
      enter.onclick = () => {
        atlas.close()
        open(city)
      }
      info.append(enter)
    }
  }
  function paint(index = -1) {
    if (!catalog) return
    map?.destroy()
    map = undefined
    const { owner, cities } = catalog
    full = [...localProjects.values(), ...cities]
    if (reference) full.push(sample)
    visible = includeTests ? full : full.map(withoutTests)
    toggle.setAttribute('aria-pressed', String(includeTests))
    toggle.textContent = includeTests ? 'Med tester' : 'Utan tester'
    million.setAttribute('aria-pressed', String(reference))
    million.textContent = reference ? '− Miljonstad' : '+ Miljonstad'
    get<HTMLButtonElement>('directory').disabled = false
    get('chartSummary').textContent =
      (localProjects.size ? 'Lokalt + ' + owner : owner) + ' · ' + visible.length + ' öar'
    pick(-1)
    try {
      map = chart(
        get('ocean'),
        get('pins'),
        visible,
        pick,
        full.map((c) => volume(c).total),
      )
      map.dark(night)
      if (index >= 0 && visible[index]) pick(index)
    } catch {
      msg.textContent = '3D saknas här. Välj ett projekt under Alla öar.'
    }
  }
  function list() {
    if (!catalog) return
    const filter = q.value.trim().toLowerCase()
    const rows = visible
      .map((city, i) => ({ city, i, total: volume(city).total }))
      .sort((a, b) => b.total - a.total)
      .flatMap(({ city, i, total }) => {
        const lang = city.primary || language(city.files[0]?.path ?? '')
        if (
          ![city.name, lang, ...(city.dependencies ?? [])].some((s) =>
            s.toLowerCase().includes(filter),
          )
        )
          return []
        const button = el('button', '', 'file')
        const dot = el('span', '', 'dot')
        dot.style.setProperty('--color', tone(city))
        button.append(
          dot,
          el('span', city.name, 'path'),
          el('small', lang + ' · ' + (city.skipped ? '≥ ' : '') + fmtLines(total)),
        )
        button.onclick = () => pick(i)
        return [button]
      })
    get('islandList').replaceChildren(...(rows.length ? rows : [el('p', 'Inga träffar.')]))
  }
  get('directory').onclick = () => {
    q.value = ''
    list()
    places.showModal()
    q.focus()
  }
  q.oninput = list
  get('importAtlas').onclick = () => input.click()
  input.onchange = async () => {
    const file = input.files?.[0]
    input.value = ''
    if (!file) return
    try {
      if (file.size > 25 * 1024 * 1024) throw Error()
      const imported = unpack(new Uint8Array(await file.arrayBuffer()))
      imported.cities.sort((a, b) => Number(!!b.files.length) - Number(!!a.files.length))
      catalog = imported
      includeTests = true
      reference = false
      if (atlas.open) paint()
    } catch {
      msg.textContent = 'Välj en giltig .stad-fil på högst 25 MiB.'
    }
  }
  get('night').onclick = () => {
    night = !night
    get('night').setAttribute('aria-pressed', String(night))
    map?.dark(night)
  }
  get('homeMap').onclick = () => pick(-1)
  get('leave').onclick = () => atlas.close()
  atlas.onclose = () => {
    map?.destroy()
    map = undefined
  }
  get('github').onclick = () => source.showModal()
  const connect = get<HTMLButtonElement>('repoConnect')
  connect.hidden = !local
  const note = get('repoNote')
  if (local)
    note.textContent =
      'Logga in med gh auth login i terminalen och välj ett projekt. Stad hämtar en ö i taget via din lokala GitHub CLI.'
  const read = async (route: string) => {
    const response = await fetch('./__' + route, { headers: { 'X-Stad-Local': '1' } })
    if (!response.ok) throw Error('GitHub')
    return response.json()
  }
  connect.onclick = async () => {
    connect.disabled = true
    try {
      const { owner, list } = await read('repos')
      note.textContent = owner + ' · ' + list.length + ' repon'
      let loading = false
      get('repoList').replaceChildren(
        ...list.map((r: { name: string; private: boolean }) => {
          const b = el('button', '', 'file')
          b.append(el('span', r.name, 'path'), el('small', r.private ? 'Privat' : 'Publikt'))
          b.onclick = async () => {
            if (loading) return
            loading = true
            note.textContent = 'Analyserar ' + r.name + '…'
            try {
              const city = (await read('repo?name=' + encodeURIComponent(r.name))) as City
              if (city.issue) throw Error()
              catalog = {
                owner,
                cities: [
                  city,
                  ...(catalog.owner === owner
                    ? catalog.cities.filter((c) => c.name !== city.name)
                    : []),
                ],
              }
              source.close()
              if (atlas.open) {
                paint()
                pick(localProjects.size)
              }
              note.textContent = 'Ön är klar.'
            } catch {
              note.textContent = 'Kunde inte läsa arkivet.'
            } finally {
              loading = false
            }
          }
          return b
        }),
      )
    } catch {
      note.textContent = 'Kontrollera GitHub CLI och kör gh auth login.'
    } finally {
      connect.disabled = false
    }
  }
  async function launch() {
    if (atlas.open) return
    atlas.showModal()
    const directory = get<HTMLButtonElement>('directory')
    directory.disabled = true
    if (!catalog) {
      try {
        const stad = await resource('stad')
        catalog ??= { owner: 'Demo', cities: exampleCities(stad) }
      } catch {
        msg.textContent = 'Demokartan kunde inte läsas. Öppna en egen karta.'
        catalog = { owner: 'Stad', cities: [] }
        return
      }
    }
    directory.disabled = false
    if (atlas.open) paint()
  }
  return { launch, remember }
}
