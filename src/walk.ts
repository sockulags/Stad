import { PerspectiveCamera, Vector3, MathUtils } from 'three'
import { road, type Block } from './layout.ts'

export function canStand(blocks: Block[], x: number, z: number) {
  const edge = road - 0.14
  return (
    blocks.some(
      (b) => Math.abs(x - b.x) < b.w / 2 + edge && Math.abs(z - b.z) < b.depth / 2 + edge,
    ) &&
    !blocks.some((b) =>
      b.lots.some((l) => Math.abs(x - l.x) < l.w / 2 + 0.15 && Math.abs(z - l.z) < l.w / 2 + 0.15),
    )
  )
}

export class Walker {
  camera = new PerspectiveCamera(72, 1, 0.035, 400)
  keys = new Set<string>()
  private blocks: Block[] = []
  private direction = new Vector3()
  start(blocks: Block[]) {
    this.blocks = blocks
    this.keys.clear()
    const first = blocks[0]
    // Spawn on the east-west avenue along the first row, facing downtown.
    this.camera.position.set(first.x - 0.28 * first.w, 0.36, first.z + (first.depth + road) / 2)
    this.camera.rotation.set(0.22, -Math.PI / 2 + (blocks.length === 1 ? 0.62 : 0.06), 0, 'YXZ')
  }
  look(dx: number, dy: number) {
    const r = this.camera.rotation
    r.y -= dx * 0.005
    r.x = MathUtils.clamp(r.x - dy * 0.005, -1.25, 1.4)
  }
  step(dt: number) {
    const down = (key: string, arrow: string) => Number(this.keys.has(key) || this.keys.has(arrow))
    const dx = down('KeyD', 'ArrowRight') - down('KeyA', 'ArrowLeft')
    const dz = down('KeyS', 'ArrowDown') - down('KeyW', 'ArrowUp')
    if (!dx && !dz) return false
    const yaw = this.camera.rotation.y
    const delta = this.direction
      .set(Math.cos(yaw) * dx + Math.sin(yaw) * dz, 0, Math.cos(yaw) * dz - Math.sin(yaw) * dx)
      .normalize()
      .multiplyScalar(dt * 2.7)
    const p = this.camera.position
    if (canStand(this.blocks, p.x + delta.x, p.z)) p.x += delta.x
    if (canStand(this.blocks, p.x, p.z + delta.z)) p.z += delta.z
    return true
  }
}
