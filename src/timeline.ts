import { createElement, Play, Pause } from 'lucide'
import { changes, plan, type Change, type Chronicle, type Plan } from './history.ts'
import type { City } from './model.ts'
import type { Block } from './layout.ts'

export interface Recording {
  frame: Block[]
  plan: Block[]
  changes: Change[]
  keepCamera: boolean
  live: boolean
}

const get = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const slider = get<HTMLInputElement>('position')
const panel = get('timeline')
const diff = get<HTMLDialogElement>('diffView')
const dateFormat = new Intl.DateTimeFormat('sv-SE', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})
const pauseLabel = 'Pausa historik'
const playLabel = 'Spela historik'

export function timeline(
  show: (city: City, recording: Recording) => void,
  focus: (path: string) => void,
) {
  let history: Chronicle
  let cityPlan: Plan
  let i = 0,
    rate = 1
  let timer: number | undefined
  let modifications: Change[] = []

  function pause() {
    window.clearInterval(timer)
    timer = undefined
    const play = get('play')
    play.replaceChildren(createElement(Play, { width: 17, height: 17 }))
    play.setAttribute('aria-label', playLabel)
    play.title = playLabel
  }
  function hide() {
    pause()
    panel.hidden = true
    get('history').setAttribute('aria-expanded', 'false')
  }
  function go(index: number, keepCamera = true) {
    const frames = history.frames
    i = Math.max(0, Math.min(index, frames.length - 1))
    const frame = frames[i]
    if (i === frames.length - 1) pause()
    slider.value = String(i)
    const date = frame.id === 'live' ? 'Live' : dateFormat.format(new Date(frame.date))
    get('date').textContent = date
    get('sha').textContent = frame.id === 'live' ? '' : frame.id.slice(0, 7)
    get('step').textContent = i + 1 + ' / ' + frames.length
    get('revision').textContent = frame.title
    get('revision').title = frame.title
    slider.setAttribute('aria-valuetext', frame.title + ' · ' + date)
    get<HTMLButtonElement>('prev').disabled = i === 0
    get<HTMLButtonElement>('next').disabled = i === frames.length - 1
    ;[...get('bars').children].forEach(
      (el, j) => (el.className = j === i ? 'current' : j < i ? 'past' : ''),
    )
    modifications = changes(frames[i - 1]?.files, frame.files)
    const counts = ['added', 'changed', 'removed']
      .map((key, j) => {
        const count = modifications.filter((c) => c.kind === key).length
        get(key).textContent = ['+', '~', '−'][j] + count
        return count + [' nya', ' ändrade', ' borttagna'][j]
      })
      .join(', ')
    get('diff').title = counts
    get('diff').setAttribute('aria-label', 'Visa ändrade filer · ' + counts)
    show(
      {
        name: history.name,
        files: frame.files,
        skipped: frame.skipped,
        demo: history.kind === 'releases',
      },
      {
        frame: cityPlan.at(frame),
        plan: cityPlan.blocks,
        changes: modifications,
        keepCamera,
        live: frame.id === 'live',
      },
    )
  }
  function play() {
    if (i === history.frames.length - 1) go(0)
    const el = get('play')
    el.replaceChildren(createElement(Pause, { width: 17, height: 17 }))
    el.setAttribute('aria-label', pauseLabel)
    el.title = pauseLabel
    timer = window.setInterval(() => {
      if (!document.hidden) go(i + 1)
    }, 2000 / rate)
  }
  function open(next: Chronicle, update = false) {
    const active = update && !panel.hidden
    if (active && (history.frames[i].id !== 'live' || diff.open)) return false
    if (!next.frames.some((f) => f.files.length)) return false
    const newPlan = plan(next.frames)
    // Keep old locations for same-path edits between live refreshes.
    const paths = (p: Plan) => p.blocks.flatMap((b) => b.lots.map((l) => l.file.path)).sort()
    if (!active || JSON.stringify(paths(newPlan)) !== JSON.stringify(paths(cityPlan)))
      cityPlan = newPlan
    history = next
    panel.hidden = false
    get('history').setAttribute('aria-expanded', 'true')
    slider.max = String(history.frames.length - 1)
    slider.style.setProperty('--frames', String(history.frames.length))
    const totals = history.frames.map((f) => f.files.reduce((sum, file) => sum + file.lines, 0))
    const max = Math.max(1, ...totals)
    get('bars').replaceChildren(
      ...totals.map((total) => {
        const bar = document.createElement('span')
        bar.style.height = Math.max(5, (100 * total) / max) + '%'
        return bar
      }),
    )
    go(history.frames.length - 1, active)
    return true
  }
  get('play').onclick = () => (timer === undefined ? play() : pause())
  get('speed').onclick = () => {
    rate = rate === 1 ? 2 : rate === 2 ? 0.5 : 1
    get('speed').textContent = String(rate).replace('.', ',') + '×'
    if (timer !== undefined) {
      pause()
      play()
    }
  }
  slider.oninput = () => {
    pause()
    go(Number(slider.value))
  }
  get('prev').onclick = () => {
    pause()
    go(i - 1)
  }
  get('next').onclick = () => {
    pause()
    go(i + 1)
  }
  get('diff').onclick = () => {
    pause()
    const previous = history.frames[i - 1]
    get('diffFrom').textContent = previous
      ? previous.title + ' → ' + history.frames[i].title
      : 'Första steget är utgångspunkten.'
    const list = get('diffFiles')
    list.replaceChildren()
    if (previous && !modifications.length)
      list.textContent = 'Inga förändringar i de analyserade filerna.'
    for (const c of modifications) {
      const btn = document.createElement('button')
      btn.className = 'file ' + c.kind
      const tag = document.createElement('strong')
      tag.textContent = { added: 'Ny', changed: 'Ändrad', removed: 'Borttagen' }[c.kind]
      const path = document.createElement('span')
      path.className = 'path'
      path.textContent = c.path
      const num = document.createElement('small')
      num.textContent = (c.delta > 0 ? '+' : '') + c.delta + ' rader'
      btn.title = c.path + (c.kind === 'removed' ? ' · Öppna föregående steg' : '')
      btn.append(tag, path, num)
      btn.onclick = () => {
        diff.close()
        if (c.kind === 'removed') go(i - 1)
        focus(c.path)
      }
      list.append(btn)
    }
    diff.showModal()
  }
  return {
    open,
    hide,
    pause,
    visible: () => !panel.hidden,
    atLive: () => !panel.hidden && history.frames[i]?.id === 'live',
  }
}
