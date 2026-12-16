import * as T from 'three'
import { towers } from './facade.ts'
import type { Change } from './history.ts'
import type { Lot } from './layout.ts'

// A tower crane is assembled from a single batch of steel members. The jib
// turns on its bearing and the hook stays vertical beneath the trolley.
export function crane(lot: Lot, elevation: number, gold = 0xffb52b) {
  const rig = new T.Group()
  const pieces: { matrix: T.Matrix4; color: T.Color }[] = []
  function box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color = gold,
    angle = 0,
  ) {
    pieces.push({
      matrix: new T.Matrix4()
        .makeRotationZ(angle)
        .scale(new T.Vector3(w, h, d))
        .setPosition(x, y, z),
      color: new T.Color(color),
    })
  }
  function beam(x: number, y: number, x2: number, y2: number, r: number, color = gold) {
    box(
      (x + x2) / 2,
      (y + y2) / 2,
      0,
      Math.hypot(x2 - x, y2 - y),
      r,
      r,
      color,
      Math.atan2(y2 - y, x2 - x),
    )
  }
  const top = elevation + 1.75
  for (const sign of [-1, 1]) {
    box(sign * 0.106, top / 2, 0, 0.056, top, 0.16)
    box(0.63, top + sign * 0.095, 0, 3.54, 0.052, 0.17)
  }
  for (let i = 0; i < top - 0.23; i += 0.42) {
    beam(-0.1, i, 0.1, i + 0.21, 0.043)
    beam(0.1, i + 0.21, -0.1, i + 0.42, 0.043)
  }
  for (let i = 0; i < 10; i++) {
    const x = -1.12 + i * 0.35
    beam(x, top - 0.09, x + 0.175, top + 0.09, 0.04)
    beam(x + 0.175, top + 0.09, x + 0.35, top - 0.09, 0.04)
  }
  beam(-0.18, top + 0.1, 0, top + 0.84, 0.055)
  beam(0.18, top + 0.1, 0, top + 0.84, 0.055)
  beam(-1, top + 0.1, 0, top + 0.84, 0.025, 0xeccf99)
  beam(2.12, top + 0.1, 0, top + 0.84, 0.025, 0xeccf99)
  box(-0.91, top - 0.21, 0, 0.45, 0.29, 0.26, 0x596378)
  box(0, top + 0.87, 0, 0.09, 0.09, 0.09, 0xff484c)
  box(0.21, top - 0.31, 0, 0.33, 0.31, 0.29)
  box(0.245, top - 0.26, 0.01, 0.275, 0.16, 0.3, 0x142536)
  box(1.95, top - 0.15, 0, 0.26, 0.12, 0.17)
  box(1.95, top - 0.65, 0, 0.03, 0.94, 0.03, 0xffdda2)
  box(1.95, top - 1.11, 0, 0.13, 0.15, 0.13, 0xff842d)
  const mesh = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshBasicMaterial(), pieces.length)
  pieces.forEach(({ matrix, color }, i) => {
    mesh.setMatrixAt(i, matrix)
    mesh.setColorAt(i, color)
  })
  rig.position.set(lot.x - 0.91, 0, lot.z + 0.68)
  rig.rotation.y = 0.53
  rig.add(mesh)
  return rig
}

export function construction(
  lots: Lot[],
  old: Map<string, Lot>,
  changes: Change[],
  group: T.Group,
) {
  const current = new Map(lots.map((l) => [l.file.path, l]))
  const rigs: T.Group[] = []
  for (const change of changes) {
    const l = current.get(change.path)
    if (!l || rigs.some((r) => Math.hypot(r.position.x - l.x, r.position.z - l.z) < 4)) continue
    const peak = Math.max(l.h, old.get(change.path)?.h ?? 0)
    const rig = crane(l, peak)
    rigs.push(rig)
    group.add(rig)
    if (rigs.length === 3) break
  }
  return (time: number) =>
    rigs.forEach((rig, i) => (rig.rotation.y = 0.53 + Math.sin(time * 0.002 + i) * 0.37))
}

export function transition(
  lots: Lot[],
  old: Map<string, Lot>,
  mesh: ReturnType<typeof towers>,
  world: T.Group,
) {
  const kept = new Set(lots.map((l) => l.file.path))
  const removed = [...old.values()].filter((l) => !kept.has(l.file.path))
  const ghosts = removed.length ? towers(removed) : null
  if (ghosts) world.add(ghosts)
  const matrix = new T.Matrix4()
  function set(target: typeof mesh, l: Lot, i: number, h: number) {
    target.setMatrixAt(
      i,
      matrix.makeScale(l.w, Math.max(h, 0.0001), l.w).setPosition(l.x, h / 2, l.z),
    )
  }
  const start = performance.now()
  return (now: number) => {
    const t = T.MathUtils.smoothstep(now - start, 0, 700)
    lots.forEach((l, i) => set(mesh, l, i, T.MathUtils.lerp(old.get(l.file.path)?.h ?? 0, l.h, t)))
    mesh.instanceMatrix.needsUpdate = true
    mesh.boundingSphere = null
    if (ghosts) {
      removed.forEach((l, i) => set(ghosts, l, i, l.h * (1 - t)))
      ghosts.instanceMatrix.needsUpdate = true
      if (t === 1) ghosts.visible = false
    }
    return t
  }
}
