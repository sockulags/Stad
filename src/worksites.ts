import * as T from 'three'
import { actorColor, type Task } from './events.ts'
import type { Block, Lot } from './layout.ts'
import { crane } from './construction.ts'
import { trafficLights } from './traffic.ts'

export function workSites(
  items: Task[],
  group: T.Group,
  blocks: Block[],
  byPath: Map<string, Lot>,
) {
  const fleet = new Map<number, string[]>()
  const occupied = new Set<string>()
  const rigs: T.Group[] = []
  const failures: T.Mesh[] = []
  for (const t of items) {
    const color = actorColor(t.actor)
    const lots = t.paths.map((p) => byPath.get(p)).filter((l): l is Lot => !!l)
    if (t.state === 'work' && blocks.length) {
      // A dispatch without changed files starts on the main road, without assigning a building.
      const id = lots[0]?.district.id ?? blocks[0].district.id
      const pool = fleet.get(id) ?? []
      if (pool.length < 5 && !pool.includes(color)) pool.push(color)
      fleet.set(id, pool)
    }
    for (const l of lots) {
      if (occupied.size >= 60 || occupied.has(l.file.path)) continue
      occupied.add(l.file.path)
      if (t.state === 'work' && rigs.length < 5) {
        const rig = crane(l, l.h, new T.Color(color).getHex())
        rigs.push(rig)
        group.add(rig)
      }
      const alarm = t.state === 'failed'
      const marker = new T.Mesh(
        new T.OctahedronGeometry(alarm ? 0.32 : 0.23),
        new T.MeshBasicMaterial({
          color: alarm
            ? 0xff3049
            : t.state === 'merged'
              ? 0x43f69c
              : t.state === 'proposal'
                ? 0xffc553
                : color,
        }),
      )
      marker.position.set(l.x, l.h + (l.h > 4 ? 1.8 : 0.85), l.z)
      if (alarm) failures.push(marker)
      group.add(marker)
    }
  }
  const drive = trafficLights(group, blocks, [], fleet)
  if (drive || rigs.length || failures.length)
    return (now: number) => {
      drive?.(now)
      for (const rig of rigs) rig.rotation.y = now * 0.00035
      for (const lamp of failures) lamp.scale.setScalar(1 + 0.22 * Math.sin(now * 0.004))
    }
}
