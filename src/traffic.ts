import * as T from 'three'
import type { Block } from './layout.ts'

// Each district has a one-way lane around its curb. Density encodes cumulative
// incoming sample counts, while the arcs above the roofs show the actual pairs.
function circuit(b: Block) {
  const w = b.w / 2 + 0.33,
    d = b.depth / 2 + 0.33,
    r = 0.55
  const path = new T.CurvePath<T.Vector2>()
  const corners = [
    [-w, -d],
    [w, -d],
    [w, d],
    [-w, d],
  ].map(([x, z]) => new T.Vector2(b.x + x, b.z + z))
  let prev = corners.at(-1)!.clone().add(new T.Vector2(0, -r))
  corners.forEach((v, i) => {
    const a = v.clone().add(corners[(i + 3) % 4].clone().sub(v).setLength(r))
    const end = v.clone().add(corners[(i + 1) % 4].clone().sub(v).setLength(r))
    path.add(new T.LineCurve(prev, a))
    path.add(new T.QuadraticBezierCurve(a, v, end))
    prev = end
  })
  return path
}

export function trafficLights(
  group: T.Group,
  blocks: Block[],
  incoming: number[],
  fleet?: Map<number, string[]>,
) {
  const max = Math.max(1, ...incoming)
  const streets = blocks
    .map((b, i) => {
      const curve = circuit(b)
      const length = curve.getLength()
      const n = fleet
        ? (fleet.get(b.district.id)?.length ?? 0)
        : incoming[i]
          ? Math.ceil((Math.min(25, length / 1.12) * Math.log1p(incoming[i])) / Math.log1p(max))
          : 0
      return {
        curve,
        n,
        length,
        agents: fleet?.get(b.district.id),
        color: new T.Color(b.district.color),
      }
    })
    .filter((s) => s.n)
  if (!streets.length) return
  // A vehicle faces +Z, with its headlights above road level.
  const parts = [
    [0, 0.101, 0, 0.225, 0.113, 0.436],
    [0, 0.18, -0.025, 0.171, 0.09, 0.221, 0x243849],
    [0, 0.239, -0.025, 0.176, 0.02, 0.205],
    [-0.069, 0.115, 0.22, 0.059, 0.042, 0.022, 0xfff9c8],
    [0.069, 0.115, 0.22, 0.059, 0.042, 0.022, 0xfff9c8],
    [0, 0.11, -0.22, 0.171, 0.033, 0.02, 0xff434b],
    [-0.116, 0.053, 0, 0.021, 0.081, 0.345, 0x050b16],
    [0.116, 0.053, 0, 0.021, 0.081, 0.345, 0x050b16],
  ]
  const offsets = parts.map(([x, y, z, w, h, d]) =>
    new T.Matrix4().makeScale(w, h, d).setPosition(x, y, z),
  )
  const count = streets.reduce((n, s) => n + s.n, 0)
  const mesh = new T.InstancedMesh(
    new T.BoxGeometry(),
    new T.MeshBasicMaterial(),
    count * parts.length,
  )
  const car = new T.Matrix4(),
    matrix = new T.Matrix4()
  mesh.frustumCulled = false
  let index = 0
  for (const { color, n, agents } of streets)
    for (let i = 0; i < n; i++)
      for (const p of parts) {
        mesh.setColorAt(
          index++,
          p[6]
            ? new T.Color(p[6])
            : agents
              ? new T.Color(agents[i])
              : i % 3 === 0
                ? new T.Color(0xe4f0ff)
                : color,
        )
      }
  group.add(mesh)
  return (time: number) => {
    let idx = 0
    for (const { curve, n, length } of streets) {
      for (let i = 0; i < n; i++) {
        const t = ((time * 0.00155) / length + i / n) % 1
        const point = curve.getPoint(t)
        const tangent = curve.getTangent(t)
        car.makeRotationY(Math.atan2(tangent.x, tangent.y)).setPosition(point.x, -0.245, point.y)
        for (const local of offsets) mesh.setMatrixAt(idx++, matrix.multiplyMatrices(car, local))
      }
    }
    mesh.instanceMatrix.needsUpdate = true
  }
}
