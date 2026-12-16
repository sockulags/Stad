import * as T from 'three'
import { actorColor } from './events.ts'
import type { Guest } from './presence.ts'
function visitor(p: Guest) {
  const body = new T.Group()
  const color = actorColor(p.id)
  const add = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    tint: T.ColorRepresentation,
  ) => {
    const m = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshLambertMaterial({ color: tint }))
    m.position.set(x, y, z)
    body.add(m)
    return m
  }
  add(0, 0.29, 0, 0.19, 0.23, 0.14, color)
  add(0, 0.48, 0, 0.15, 0.15, 0.15, 0xf5c299)
  add(0, 0.54, -0.015, 0.19, 0.07, 0.22, color)
  add(0, 0.48, -0.079, 0.115, 0.039, 0.015, 0x293955)
  const limbs = []
  for (const s of [-1, 1]) {
    limbs.push(
      add(0.05 * s, 0.105, 0, 0.078, 0.21, 0.089, 0x526581),
      add(0.122 * s, 0.289, 0, 0.056, 0.204, 0.085, color),
    )
  }
  body.position.set(p.x, -0.23, p.z)
  const tag = document.createElement('span')
  tag.textContent = p.name
  tag.style.color = color
  return { body, limbs, tag, p }
}
export function visitors(scene: T.Scene, labels: HTMLElement) {
  const people = new Map<string, ReturnType<typeof visitor>>()
  function update(peers: Guest[]) {
    for (const [id, { body, tag }] of people)
      if (!peers.some((p) => p.id === id && p.walk)) {
        scene.remove(body)
        for (const m of body.children)
          if (m instanceof T.Mesh) {
            m.geometry.dispose()
            m.material.dispose()
          }
        tag.remove()
        people.delete(id)
      }
    for (const p of peers)
      if (p.walk) {
        let v = people.get(p.id)
        if (!v) {
          v = visitor(p)
          scene.add(v.body)
          people.set(p.id, v)
          labels.append(v.tag)
        }
        v.p = p
      }
  }
  function render(
    camera: T.Camera,
    width: number,
    height: number,
    dt: number,
    now: number,
    reduce: boolean,
  ) {
    for (const { body, limbs, tag, p } of people.values()) {
      const delta = new T.Vector3(p.x, -0.23, p.z).sub(body.position)
      body.position.addScaledVector(delta, reduce ? 1 : 1 - Math.exp(-dt * 12))
      body.rotation.y = p.yaw
      limbs.forEach(
        (limb, k) =>
          (limb.rotation.x =
            (k === 0 || k === 3 ? 1 : -1) *
            Math.sin(now * 0.013) *
            Math.min(0.66, delta.length() * 2)),
      )
      const q = body.position
        .clone()
        .add(new T.Vector3(0, 0.8, 0))
        .project(camera)
      tag.hidden = Math.abs(q.z) > 1 || Math.abs(q.x) > 1 || Math.abs(q.y) > 1
      tag.style.transform =
        'translate(' +
        (width * (q.x + 1)) / 2 +
        'px,' +
        (height * (1 - q.y)) / 2 +
        'px) translate(-50%,-100%)'
    }
  }
  return { update, render, active: () => people.size > 0 }
}
