import * as T from 'three'
import { pitch, road, type Block, type Lot } from './layout.ts'

// Model curbs, roofs, parks and markings as batches instead of individual meshes.
export function streets(blocks: Block[], old?: Map<string, Lot>) {
  const dense = blocks.reduce((n, b) => n + b.lots.length, 0) > 1500
  let roofOffset = 0
  const animate: ((t: number) => void)[] = []
  const group = new T.Group()
  const cube = new T.BoxGeometry()
  const silo = new T.CylinderGeometry(0.5, 0.5, 1, 16)
  const leaf = new T.IcosahedronGeometry(0.5)
  const batches = new Map<
    T.BufferGeometry,
    { matrix: T.Matrix4; color: T.Color; offset: number }[]
  >()
  function part(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    c: T.ColorRepresentation,
    g: T.BufferGeometry = cube,
  ) {
    if (!batches.has(g)) batches.set(g, [])
    batches.get(g)!.push({
      matrix: new T.Matrix4().makeScale(w, h, d).setPosition(x, y, z),
      color: new T.Color(c),
      offset: roofOffset,
    })
  }
  function tree(x: number, z: number, i: number) {
    const s = 0.26 + (i % 7) * 0.036
    part(x, 0.14, z, 0.06, 0.33, 0.06, 0x324644)
    part(x, s * 0.55 + 0.18, z, s, s * 1.43, s, [0x216c66, 0x2d877a, 0x3e9a80][i % 3], leaf)
  }
  for (const { x, z, w, depth, district, lots } of blocks) {
    const tint = new T.Color(district.color)
    part(x, -0.38, z, w + 2 * road, 0.26, depth + 2 * road, 0x101928)
    part(x, -0.18, z, w, 0.16, depth, 0x36475d)
    part(x, -0.09, z, w - 0.08, 0.07, depth - 0.08, 0x202c40)
    for (const dir of [-1, 1]) {
      const a = x + (dir * (w + road)) / 2,
        b = z + (dir * (depth + road)) / 2
      for (let j = 0.24; j < w; j += 0.63)
        part(x - w / 2 + j, -0.23, b, 0.32, 0.014, 0.038, 0x8c99ac)
      for (let j = 0.24; j < depth; j += 0.63)
        part(a, -0.23, z - depth / 2 + j, 0.038, 0.014, 0.32, 0x8c99ac)
      part(
        x,
        -0.093,
        z + dir * (depth / 2 - 0.06),
        w - 0.12,
        0.04,
        0.055,
        tint.clone().multiplyScalar(0.62),
      )
      part(
        x + dir * (w / 2 - 0.06),
        -0.093,
        z,
        0.055,
        0.04,
        depth - 0.12,
        tint.clone().multiplyScalar(0.62),
      )
      for (const end of [-1, 1]) {
        for (let j = -2; j <= 2; j++) {
          part(a + j * 0.19, -0.22, z + end * (depth / 2 - 0.3), 0.105, 0.01, 0.36, 0x9caab9)
          part(x + end * (w / 2 - 0.3), -0.22, b + j * 0.19, 0.36, 0.01, 0.105, 0x9caab9)
        }
      }
    }
    const used = new Set<string>()
    const tile = (a: number, b: number) =>
      Math.round((a - x + w / 2) / pitch - 0.5) +
      ',' +
      Math.round((b - z + depth / 2) / pitch - 0.5)
    for (const l of lots) {
      const { x: a, z: b, h, w: s, seed } = l
      used.add(tile(a, b))
      part(a, -0.035, b, pitch - 0.23, 0.07, pitch - 0.23, 0x3c495e)
      if (dense) continue
      part(a, 0.01, b, s + 0.12, 0.1, s + 0.12, 0x131e30)
      roofOffset = old ? (old.get(l.file.path)?.h ?? 0) - h : 0
      const roof = tint.clone().multiplyScalar(0.22).add(new T.Color(0x202b3e))
      part(a, h + 0.09, b, s * 0.45, 0.18, s * 0.51, roof)
      if (seed % 3 === 0) part(a + 0.22, h + 0.14, b - 0.12, s * 0.3, 0.27, s * 0.28, roof)
      if (l.file.path.endsWith('.sql')) {
        for (const offset of [-0.24, 0.24]) {
          part(a + offset * s, h + 0.52, b, s * 0.45, 1.04, s * 0.45, 0xaabbd0, silo)
          part(a + offset * s, h + 1.04, b, s * 0.46, 0.08, s * 0.46, tint, silo)
        }
      } else if (l.file.path.endsWith('.py')) {
        part(a, h + 0.2, b, s * 0.87, 0.24, s * 0.87, 0x317456)
        for (let i = 0; i < 4; i++)
          part(
            a + ((i % 2) - 0.5) * s * 0.48,
            h + 0.41,
            b + (Math.floor(i / 2) - 0.5) * s * 0.48,
            0.38,
            0.48,
            0.38,
            i % 2 ? 0x4ab572 : 0x249779,
            leaf,
          )
      } else if (l.file.path.endsWith('.rs')) {
        part(a + 0.2, h + 0.19, b, s * 0.74, 0.38, s * 0.88, 0x987968)
      } else if (l.file.path.endsWith('.cs')) {
        part(a, h + 0.19, b, s * 0.92, 0.28, s * 0.92, 0xb4bdcf)
        part(a, h + 0.47, b, s * 0.62, 0.28, s * 0.62, roof)
      } else if (h > 4) {
        part(a, h + 0.28, b, s * 0.31, 0.22, s * 0.32, 0x304057)
        part(a, h + 0.79, b, 0.04, 0.94, 0.04, 0xaab5c9)
        part(a, h + 1.26, b, 0.098, 0.098, 0.098, 0xff5569)
        part(a, h + 0.42, b, s * 0.3, 0.023, s * 0.31, tint)
      }
      roofOffset = 0
      if (s < 1.38 && seed % 2 === 0) tree(a + 0.72, b + 0.67, seed)
    }
    // Leave empty lots as little parks.
    for (let i = 0; i < Math.round(w / pitch); i++)
      for (let j = 0; j < Math.round(depth / pitch); j++) {
        const a = x - w / 2 + (i + 0.5) * pitch,
          b = z - depth / 2 + (j + 0.5) * pitch
        if (used.has(tile(a, b))) continue
        if (dense) {
          if ((i * 19 + j) % 29 === 0) tree(a, b, i + j)
          continue
        }
        part(a, -0.03, b, pitch - 0.3, 0.07, pitch - 0.3, 0x174342)
        for (let k = 0; k < 6; k++)
          tree(
            a - 0.56 + (k % 3) * 0.51,
            b - 0.35 + Math.floor(k / 3) * 0.74 + Math.cos(k + i) * 0.14,
            k + i + j,
          )
      }
  }
  for (const [g, parts] of batches) {
    const mesh = new T.InstancedMesh(g, new T.MeshLambertMaterial(), parts.length)
    parts.forEach(({ matrix, color }, i) => {
      mesh.setMatrixAt(i, matrix)
      mesh.setColorAt(i, color)
    })
    const moving = parts.flatMap(({ matrix, offset }, i) =>
      offset ? [{ base: matrix.elements[13], offset, i }] : [],
    )
    if (moving.length)
      animate.push((t) => {
        for (const { base, offset, i } of moving)
          mesh.instanceMatrix.array[i * 16 + 13] = base + offset * (1 - t)
        mesh.instanceMatrix.needsUpdate = true
        mesh.boundingSphere = null
      })
    group.add(mesh)
  }
  return { group, move: (t: number) => animate.forEach((f) => f(t)) }
}

export function ground(size: number) {
  const grid = new T.Mesh(
    new T.PlaneGeometry(size * 10, size * 10),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: `varying vec2 world;
      void main(){world=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 world;
      void main(){
        vec2 coord=world/${(2.08 * Math.max(1, Math.floor(size / 65))).toFixed(2)};
        vec2 line=abs(fract(coord-.5)-.5)/fwidth(coord);
        float a=1.-min(1.,min(line.x,line.y));
        vec2 point=abs(fract(coord-.5)-.5)/fwidth(coord);
        a+=.8*(1.-smoothstep(.0,1.6,length(point)));
        gl_FragColor=vec4(.28,.55,.72,a*.27*exp(-length(world)/${(size * 0.8).toFixed(2)}));
      }`,
    }),
  )
  grid.rotation.x = -Math.PI / 2
  grid.position.y = -0.63
  return grid
}
