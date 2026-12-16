import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { layout, road, type Lot } from './layout.ts'
import type { District } from './model.ts'
import type { Guest } from './presence.ts'
import { visitors } from './guests.ts'
import { workSites } from './worksites.ts'
import type { Task } from './events.ts'
import { Walker } from './walk.ts'
import { towers } from './facade.ts'
import { construction, transition } from './construction.ts'
import type { Change } from './history.ts'
import { trafficLights } from './traffic.ts'
import type { Traffic } from './profile.ts'
import { ground, streets } from './streets.ts'

export type Selection = { file?: string; district?: number; links: boolean; traffic?: Traffic }
type Callbacks = {
  pick: (path?: string) => void
  district: (id: number) => void
  hover: (lot: Lot | undefined, x: number, y: number) => void
}

function dispose(group: T.Object3D) {
  group.traverse((o) => {
    if (o instanceof T.Mesh || o instanceof T.Line || o instanceof T.Points) {
      o.geometry.dispose()
      o.material.dispose()
      if (o instanceof T.InstancedMesh) o.dispose()
    }
  })
  group.clear()
}

function roof(l: Lot) {
  return new T.Vector3(l.x, l.h + 0.24, l.z)
}
function connections(pairs: [Lot, Lot][], group: T.Group, weights?: number[]) {
  const paths = pairs.map(([from, to]) => {
    const a = roof(from),
      b = roof(to),
      peak = Math.max(a.y, b.y) + a.distanceTo(b) * 0.28 + 0.5
    const offset = weights
      ? new T.Vector3(a.z - b.z, 0, b.x - a.x).normalize().multiplyScalar(0.53)
      : new T.Vector3()
    return new T.CubicBezierCurve3(
      a,
      new T.Vector3(a.x, peak, a.z).add(offset),
      new T.Vector3(b.x, peak, b.z).add(offset),
      b,
    )
  })
  const verts: T.Vector3[] = []
  for (const path of paths) {
    const pts = path.getPoints(32)
    for (let i = 1; i < pts.length; i++) verts.push(pts[i - 1], pts[i])
  }
  const lines = new T.LineSegments(
    new T.BufferGeometry().setFromPoints(verts),
    new T.LineBasicMaterial({
      color: 0x79ffe2,
      transparent: true,
      opacity: paths.length > 40 ? 0.24 : 0.8,
      depthWrite: false,
    }),
  )
  group.add(lines)
  const geometry = new T.BufferGeometry()
  const pulses = paths.flatMap((path, i) => {
    const count = weights ? Math.ceil(Math.log2(1 + weights[i])) : 1
    return Array.from({ length: count }, (_, j) => ({ path, offset: j / count + i * 0.618 }))
  })
  const position = new T.BufferAttribute(new Float32Array(pulses.length * 3), 3)
  geometry.setAttribute('position', position)
  const points = new T.Points(
    geometry,
    new T.PointsMaterial({ color: 0xffffff, size: 3, sizeAttenuation: false }),
  )
  points.frustumCulled = false
  group.add(points)
  const v = new T.Vector3()
  return (time: number) => {
    pulses.forEach(({ path, offset }, i) => {
      path.getPoint((time * 0.00032 + offset) % 1, v)
      position.setXYZ(i, v.x, v.y, v.z)
    })
    position.needsUpdate = true
  }
}

export function createScene(canvas: HTMLCanvasElement, overlay: HTMLElement, cb: Callbacks) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true })
  const scene = new T.Scene()
  const guests = visitors(scene, document.getElementById('visitors')!)
  const world = new T.Group(),
    arcs = new T.Group()
  const jobs = new T.Group(),
    floor = new T.Group()
  let animateJobs: ReturnType<typeof workSites>
  scene.add(world, arcs, jobs, floor, new T.HemisphereLight(0xeeffff, 0x535f89, 1.58))
  const sun = new T.DirectionalLight(0xfff6e5, 2.1)
  sun.position.set(-4, 9, 4)
  scene.add(sun)
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 2000)
  const controls = new OrbitControls(camera, canvas)
  controls.minPolarAngle = 0.12
  controls.maxPolarAngle = Math.PI * 0.475
  controls.enableDamping = true
  controls.dampingFactor = 0.14
  controls.zoomToCursor = true
  const walker = new Walker()
  let blocks: ReturnType<typeof layout> = []
  let boundsBlocks: ReturnType<typeof layout> = []
  let animate: ((now: number) => boolean) | undefined
  let walking = false
  let grid: ReturnType<typeof ground>
  function walk(enabled: boolean) {
    if (!blocks.length) return
    walking = enabled
    controls.enabled = !enabled
    flight = undefined
    grid.visible = !enabled
    if (enabled) walker.start(blocks)
    hover()
    dirty = true
  }
  const picker = new T.Raycaster()
  let lots: Lot[] = [],
    byPath = new Map<string, Lot>()
  let mesh: ReturnType<typeof towers>
  let state: Selection = { links: false }
  let over: Lot | undefined
  let labels: { el: HTMLButtonElement; pos: T.Vector3 }[] = []
  let updateArcs: ReturnType<typeof connections> | undefined
  let width = 1,
    height = 1,
    span = 1
  let dirty = true,
    frame = 0,
    last = 0
  let flight: { from: T.Vector3; to: T.Vector3; start: number; a: number; b: number } | undefined
  const reduce = matchMedia('(prefers-reduced-motion: reduce)')
  const origin = new T.Vector3()
  const north = new T.Vector3(0.69, 0.86, 1).normalize()
  function reset() {
    flight = undefined
    controls.target.copy(origin)
    camera.position
      .copy(north)
      .multiplyScalar(span * 2 + 30)
      .add(origin)
    camera.zoom = 1
    camera.updateProjectionMatrix()
    controls.update()
    dirty = true
  }
  function resize() {
    width = canvas.clientWidth
    height = canvas.clientHeight
    if (!width || !height || !boundsBlocks.length) return
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75))
    renderer.setSize(width, height, false)
    if (width < height * 0.8) north.set(1, 1.56, 0.19).normalize()
    else north.set(0.69, 0.86, 1).normalize()
    const bounds = new T.Box3()
    const basis = new T.Matrix4().lookAt(north, new T.Vector3(), camera.up).invert()
    for (const l of boundsBlocks.flatMap((b) => b.lots)) {
      for (const y of [-0.6, l.h + 1.4])
        for (const x of [-1.6, 1.6])
          for (const z of [-1.6, 1.6]) {
            bounds.expandByPoint(new T.Vector3(l.x + x, y, l.z + z).applyMatrix4(basis))
          }
    }
    // Sparse districts may have parks and roads beyond the outermost files.
    for (const block of boundsBlocks) {
      for (const x of [-1, 1])
        for (const z of [-1, 1]) {
          bounds.expandByPoint(
            new T.Vector3(
              block.x + x * (block.w / 2 + road),
              -0.52,
              block.z + z * (block.depth / 2 + road),
            ).applyMatrix4(basis),
          )
        }
    }
    const size = bounds.getSize(new T.Vector3())
    origin.copy(bounds.getCenter(new T.Vector3()).applyMatrix4(basis.invert()))
    const aspect = width / height
    walker.camera.aspect = aspect
    walker.camera.updateProjectionMatrix()
    span = Math.max(size.y / 0.8, size.x / (aspect * (width < 700 ? 0.925 : 0.81)))
    camera.far = Math.max(2000, span * 4 + 100)
    camera.left = (-span * aspect) / 2
    camera.right = (span * aspect) / 2
    camera.top = span / 2
    camera.bottom = -span / 2
    controls.minZoom = 0.42
    controls.maxZoom = Math.max(4, span / 4)
    camera.updateProjectionMatrix()
    dirty = true
  }
  function fit() {
    resize()
    reset()
  }
  function focus(to: T.Vector3, zoom: number) {
    if (walking) return
    const b = T.MathUtils.clamp(zoom, 0.5, controls.maxZoom)
    if (reduce.matches) {
      camera.position.add(to.clone().sub(controls.target))
      controls.target.copy(to)
      camera.zoom = b
      camera.updateProjectionMatrix()
      dirty = true
    } else
      flight = { from: controls.target.clone(), to, start: performance.now(), a: camera.zoom, b }
  }
  function show(
    groups: District[],
    recording?: {
      frame: ReturnType<typeof layout>
      plan: ReturnType<typeof layout>
      changes: Change[]
      keepCamera: boolean
    },
  ) {
    const old = byPath
    animate = undefined
    dispose(world)
    blocks = recording?.frame ?? layout(groups)
    boundsBlocks = recording?.plan ?? blocks
    lots = blocks.flatMap((b) => b.lots)
    byPath = new Map(lots.map((l) => [l.file.path, l]))
    mesh = towers(lots)
    if (!recording?.keepCamera) fit()
    else resize()
    grid = ground(span)
    const motion = recording?.keepCamera && !reduce.matches
    const street = streets(blocks, motion ? old : undefined)
    world.add(mesh, street.group, grid)
    if (recording) {
      const rotate = construction(
        lots,
        recording.keepCamera ? old : new Map(),
        recording.changes,
        world,
      )
      if (motion) {
        const grow = transition(lots, old, mesh, world)
        animate = (now) => {
          const t = grow(now)
          street.move(t)
          rotate(t * 1250)
          return t < 1
        }
      }
    }
    overlay.replaceChildren()
    labels = blocks
      .filter((b) => b.lots.length)
      .map(({ lots, district }) => {
        const el = document.createElement('button')
        el.className = 'label'
        el.style.setProperty('--color', district.color)
        const label = document.createElement('span')
        label.textContent = district.name
        el.append(label)
        el.onclick = () => cb.district(district.id)
        overlay.append(el)
        return { el, pos: roof(lots[0]).add(new T.Vector3(0, lots[0].h > 4 ? 1.35 : 0.4, 0)) }
      })
    over = undefined
    cb.hover(undefined, 0, 0)
    select({ links: false })
  }
  let related = new Set<string>()
  function paint() {
    lots.forEach((l, i) => {
      const active =
        state.file || state.traffic
          ? related.has(l.file.path)
          : state.district === undefined || l.district.id === state.district
      const color = new T.Color(l.district.color)
      if (l.file.path === state.file || l === over)
        color.lerp(new T.Color(0xffffff), 0.58).multiplyScalar(1.7)
      else if (!active) color.multiplyScalar(0.065)
      mesh.setColorAt(i, color)
    })
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    dirty = true
  }
  function select(next: Selection, move = false) {
    state = next
    dispose(arcs)
    dispose(floor)
    updateArcs = undefined
    related = new Set()
    const pairs: [Lot, Lot][] = []
    if (state.traffic) {
      const incoming = blocks.map(() => 0)
      const weights: number[] = []
      for (const flow of state.traffic.flows) {
        const a = byPath.get(flow.from),
          b = byPath.get(flow.to)
        if (!a || !b) continue
        if (state.file && flow.from !== state.file && flow.to !== state.file) continue
        if (
          state.district !== undefined &&
          state.district !== a.district.id &&
          state.district !== b.district.id
        )
          continue
        related.add(flow.from)
        related.add(flow.to)
        incoming[b.district.id] += flow.count
        if (pairs.length < 150) {
          pairs.push([a, b])
          weights.push(flow.count)
        }
      }
      if (pairs.length) {
        const cars = trafficLights(arcs, blocks, incoming)
        const pulses = connections(pairs, arcs, weights)
        updateArcs = (now) => {
          cars?.(now)
          pulses(now)
        }
      }
    } else if (state.links || state.file) {
      for (const a of lots)
        for (const path of a.file.imports) {
          const b = byPath.get(path)
          if (!b) continue
          if (state.file && a.file.path !== state.file && path !== state.file) continue
          if (
            state.district !== undefined &&
            a.district.id !== state.district &&
            b.district.id !== state.district
          )
            continue
          if (pairs.length <= 3000) pairs.push([a, b])
          related.add(a.file.path)
          related.add(path)
        }
      if (pairs.length && pairs.length <= 3000) updateArcs = connections(pairs, arcs)
    }
    const selected = next.file && byPath.get(next.file)
    if (selected) {
      const l = selected
      const outline = new T.LineSegments(
        new T.EdgesGeometry(new T.BoxGeometry(l.w + 0.05, l.h + 0.05, l.w + 0.05)),
        new T.LineBasicMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0.94,
          depthTest: false,
        }),
      )
      outline.position.set(l.x, l.h / 2, l.z)
      outline.renderOrder = 5
      arcs.add(outline)
      if (move)
        focus(
          new T.Vector3(l.x, l.h / 2, l.z),
          Math.min(span / (l.h + 6), Math.max(3.7, span / 15)),
        )
    } else if (move && state.district !== undefined) {
      const box = new T.Box3()
      for (const l of lots)
        if (l.district.id === state.district) {
          box.expandByPoint(roof(l))
          box.expandByPoint(new T.Vector3(l.x, 0, l.z))
        }
      focus(
        box.getCenter(new T.Vector3()),
        Math.max(
          1,
          Math.min(span, (span * width) / height) / (box.getSize(new T.Vector3()).length() + 3),
        ),
      )
    } else if (move) focus(origin.clone(), 1)
    paint()
    return pairs.length
  }
  function pick(e: PointerEvent) {
    if (!mesh) return
    const box = canvas.getBoundingClientRect()
    picker.setFromCamera(
      new T.Vector2(((e.clientX - box.x) / width) * 2 - 1, 1 - ((e.clientY - box.y) / height) * 2),
      walking ? walker.camera : camera,
    )
    if (lots.length > 800) {
      // Towers are axis-aligned boxes. Test those bounds directly rather than
      // asking Three to transform and ray-test each instanced triangle mesh.
      const bounds = new T.Box3(),
        point = new T.Vector3()
      let best: Lot | undefined,
        near = Infinity
      for (const lot of lots) {
        const half = lot.w / 2
        bounds.min.set(lot.x - half, 0, lot.z - half)
        bounds.max.set(lot.x + half, lot.h, lot.z + half)
        if (!picker.ray.intersectBox(bounds, point)) continue
        const d = point.distanceToSquared(picker.ray.origin)
        if (d < near) {
          near = d
          best = lot
        }
      }
      return best
    }
    const id = picker.intersectObject(mesh, false)[0]?.instanceId
    return id === undefined ? undefined : lots[id]
  }
  let down: PointerEvent | undefined
  function hover(e?: PointerEvent) {
    const l = e && !e.buttons && e.pointerType !== 'touch' ? pick(e) : undefined
    cb.hover(l, e?.clientX ?? 0, e?.clientY ?? 0)
    if (l !== over) {
      over = l
      canvas.style.cursor = l ? 'pointer' : 'grab'
      paint()
    }
  }
  let drag: PointerEvent | undefined
  canvas.onpointermove = (e) => {
    if (walking && drag && drag.pointerId === e.pointerId) {
      walker.look(e.clientX - drag.clientX, e.clientY - drag.clientY)
      drag = e
      dirty = true
    } else hover(e)
  }
  canvas.onpointercancel = () => {
    drag = down = undefined
  }
  canvas.onpointerleave = () => hover()
  canvas.onpointerdown = (e) => {
    if (walking) {
      drag = e
      canvas.setPointerCapture(e.pointerId)
    }
    down = e
    hover()
  }
  canvas.onpointerup = (e) => {
    if (
      down &&
      !e.button &&
      down.pointerId === e.pointerId &&
      Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) < 5
    )
      cb.pick(pick(e)?.file.path)
    down = drag = undefined
  }
  controls.addEventListener('change', () => (dirty = true))
  controls.addEventListener('start', () => {
    flight = undefined
    hover()
  })
  function positionLabels() {
    const occupied: { x: number; y: number }[] = []
    for (const { el, pos } of labels) {
      const p = pos.clone().project(camera)
      const x = ((p.x + 1) * width) / 2,
        y = ((1 - p.y) * height) / 2
      el.hidden =
        !!state.file ||
        !!state.traffic ||
        state.links ||
        state.district !== undefined ||
        width < 700 ||
        x < 65 ||
        x > width - 65 ||
        y < 68 ||
        y > height - 55 ||
        occupied.some((a) => Math.abs(a.x - x) < 135 && Math.abs(a.y - y) < 50)
      if (!el.hidden) {
        el.style.left = x + 'px'
        el.style.top = y + 'px'
        occupied.push({ x, y })
      }
    }
  }
  function render(now: number) {
    frame = requestAnimationFrame(render)
    if (document.getElementById('atlas')?.hasAttribute('open')) return
    const dt = Math.min(0.1, (now - last) / 1000)
    last = now
    if (flight) {
      const t = T.MathUtils.smoothstep(now - flight.start, 0, 600)
      const target = flight.from.clone().lerp(flight.to, t)
      camera.position.add(target.clone().sub(controls.target))
      controls.target.copy(target)
      camera.zoom = T.MathUtils.lerp(flight.a, flight.b, t)
      camera.updateProjectionMatrix()
      dirty = true
      if (t === 1) flight = undefined
    }
    if (walking) {
      if (walker.step(dt)) {
        dirty = true
        hover()
      }
    } else controls.update(dt)
    if (animate) {
      dirty = true
      if (!animate(now)) animate = undefined
    }
    if (!dirty && ((!updateArcs && !animateJobs && !guests.active()) || reduce.matches)) return
    animateJobs?.(reduce.matches ? 0 : now)
    updateArcs?.(now)
    if (!walking) positionLabels()
    guests.render(walking ? walker.camera : camera, width, height, dt, now, reduce.matches)
    renderer.render(scene, walking ? walker.camera : camera)
    dirty = false
  }
  const observer = new ResizeObserver(() => {
    const portrait = width < height * 0.8
    resize()
    if (portrait !== width < height * 0.8 && !walking && lots.length) reset()
  })
  observer.observe(canvas)
  frame = requestAnimationFrame(render)
  return {
    pose() {
      const { x, z } = walker.camera.position
      return { x, z, yaw: walker.camera.rotation.y, walk: walking }
    },
    others(peers: Guest[]) {
      guests.update(peers)
      dirty = true
    },
    activity(items: Task[]) {
      dispose(jobs)
      animateJobs = workSites(items, jobs, blocks, byPath)
      dirty = true
    },
    focusLine(path: string, line: number) {
      const l = byPath.get(path)
      if (!l) return
      dispose(floor)
      const y = l.h * T.MathUtils.clamp((line - 0.5) / Math.max(1, l.file.lines), 0.04, 0.98)
      const band = new T.Mesh(
        new T.BoxGeometry(l.w + 0.1, 0.102, l.w + 0.1),
        new T.MeshBasicMaterial({
          color: 0xffdf64,
          depthTest: false,
          transparent: true,
          opacity: 0.94,
        }),
      )
      band.position.set(l.x, y, l.z)
      band.renderOrder = 8
      floor.add(band)
      focus(band.position.clone(), span / 4.5)
    },
    walk,
    keys: walker.keys,
    show,
    select,
    reset,
    zoom: (n: number) => focus(controls.target.clone(), camera.zoom * n),
    rotate: (on: boolean) => {
      controls.autoRotate = on
      controls.autoRotateSpeed = 0.65
    },
    destroy: () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      controls.dispose()
      dispose(arcs)
      dispose(world)
      dispose(floor)
      dispose(jobs)
      renderer.dispose()
    },
  }
}
