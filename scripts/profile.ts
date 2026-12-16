// Profile a fixed Three.js workload. Persist only aggregate project-relative file pairs.
import { Session } from 'node:inspector/promises'
import { readFileSync, writeFileSync } from 'node:fs'
import { Scene } from 'three/src/scenes/Scene.js'
import { PerspectiveCamera } from 'three/src/cameras/PerspectiveCamera.js'
import { Vector2 } from 'three/src/math/Vector2.js'
import { Box3 } from 'three/src/math/Box3.js'
import { Mesh } from 'three/src/objects/Mesh.js'
import { BoxGeometry } from 'three/src/geometries/BoxGeometry.js'
import { Raycaster } from 'three/src/core/Raycaster.js'
import { profile } from '../src/profile.ts'
import type { City } from '../src/model.ts'

const city: City = JSON.parse(readFileSync('public/demo.json', 'utf8'))
const session = new Session()
session.connect()
try {
  await session.post('Profiler.enable')
  await session.post('Profiler.setSamplingInterval', { interval: 250 })
  await session.post('Profiler.start')
  const root = new Scene(),
    camera = new PerspectiveCamera()
  camera.position.z = 12
  camera.updateMatrixWorld()
  const ray = new Raycaster(),
    cursor = new Vector2(),
    box = new Box3()
  for (let n = 0; n < 64; n++) {
    const mesh = new Mesh(new BoxGeometry())
    mesh.position.set((n % 8) - 4, Math.floor(n / 8) - 4, -1)
    root.add(mesh)
  }
  for (let frame = 0; frame < 35000; frame++) {
    root.rotation.z = frame * 0.003
    root.updateMatrixWorld()
    box.setFromObject(root)
    cursor.set(Math.sin(frame) * 0.55, Math.cos(frame) * 0.55)
    ray.setFromCamera(cursor, camera)
    ray.intersectObjects(root.children)
    if (frame % 5 === 0) root.clone()
  }
  const result = await session.post('Profiler.stop')
  const traffic = profile(result.profile, new Set(city.files.map((f) => f.path)))
  if (!traffic.matched) throw Error('No matching cross-file samples')
  writeFileSync('public/traffic.json', JSON.stringify(traffic) + '\n')
  console.log(traffic.matched, 'matched samples,', traffic.flows.length, 'pairs')
} finally {
  session.disconnect()
}
