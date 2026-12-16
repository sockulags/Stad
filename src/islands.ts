import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { volume, radius, pack, skyline, fmtLines } from './scale.ts'
import { hash } from './layout.ts'
import { language } from './languages.ts'
import type { City } from './model.ts'

const tones: Record<string, string> = {
  TypeScript: '#49cdf6',
  JavaScript: '#ffd860',
  'C#': '#ba9cff',
  Python: '#66e3aa',
  Rust: '#fc825f',
  SQL: '#fc82ae',
  Java: '#ff9676',
  Go: '#42f1ee',
}
export const tone = (city: City) =>
  tones[city.primary || language(city.files[0]?.path ?? '')] ?? '#aac4df'
export const days = (city: City) =>
  city.updated ? (Date.now() - Date.parse(city.updated)) / 86400000 : undefined
export function shared(a: City, b: City) {
  const packages = new Set(b.dependencies)
  return a.dependencies?.filter((p) => packages.has(p)) ?? []
}
function sea() {
  return new T.Mesh(
    new T.PlaneGeometry(2000, 2000),
    new T.ShaderMaterial({
      uniforms: { time: { value: 0 }, night: { value: 0 } },
      vertexShader: `varying vec2 p;
  void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 p;
  uniform float time,night;
  float rand(vec2 c){return fract(sin(dot(mod(c,809.),vec2(17.37,63.25)))*1547.82);}
  float noise(vec2 p){
    vec2 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);
    return mix(mix(rand(i),rand(i+vec2(1.,0.)),u.x),mix(rand(i+vec2(0.,1.)),rand(i+vec2(1.)),u.x),u.y);
  }
  void main(){
    float t=.5*time;
    vec2 q=vec2(dot(p,vec2(.89,.46)),dot(p,vec2(-.46,.89)));
    float a=noise(p*.19+vec2(t*.06,0.));
    float b=noise(q*vec2(1.65,7.5)+vec2(t*.3,t*.66)+a*2.);
    float c=noise(q*vec2(.6,2.4)-vec2(t*.28,t*.5));
    float sky=clamp(.45+.032*q.y,0.,1.);
    float f=.18*a+.08*b+.13*c+.51*sky;
    vec3 day=mix(vec3(.006,.069,.17),vec3(.026,.60,.69),f);
    vec3 dusk=mix(vec3(.001,.006,.035),vec3(.024,.115,.26),f);
    vec3 col=mix(day,dusk,night);
    col+=vec3(.72,.98,1.)*smoothstep(.72,.93,b*.63+c*.37)*(.65-.38*night)*clamp(.05/fwidth(q.y),.12,1.);
    gl_FragColor=vec4(col,1.);
    #include <colorspace_fragment>
  }`,
    }),
  )
}
export function chart(
  canvas: HTMLCanvasElement,
  box: HTMLElement,
  cities: City[],
  pick: (i: number) => void,
  footprints = cities.map((c) => volume(c).total),
) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true })
  const scene = new T.Scene()
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 1800)
  const controls = new OrbitControls(camera, canvas)
  controls.maxPolarAngle = 1.27
  controls.minPolarAngle = 0.23
  controls.enableDamping = true
  controls.screenSpacePanning = false
  controls.zoomToCursor = true
  controls.maxZoom = 6
  controls.minZoom = 0.12
  const water = sea()
  water.rotation.x = -Math.PI / 2
  const sky = new T.HemisphereLight(0xfffaff, 0x83a1da, 1.65)
  const sun = new T.DirectionalLight(0xffefcb, 2.25)
  sun.position.set(-6, 10, 5)
  scene.add(water, sun, sky)
  const sizes = cities.map((c) => volume(c).total)
  const radii = sizes.map(radius)
  const coast = pack(footprints.map(radius))
  const largest = Math.max(1, ...coast.map((p) => p.r))
  const extent = Math.max(1, ...coast.map((p) => Math.hypot(p.x, p.z) + p.r))
  const spots = coast.map((p) => new T.Vector3(p.x, 0, p.z))
  const order = sizes.map((_, i) => i).sort((a, b) => sizes[b] - sizes[a])
  const cube = new T.BoxGeometry(),
    shore = new T.CylinderGeometry(0.47, 0.5, 1, 10),
    pine = new T.ConeGeometry(0.5, 1, 6),
    cloud = new T.DodecahedronGeometry(0.5)
  const lights = cube.clone()
  const tank = new T.CylinderGeometry(0.5, 0.5, 1, 12)
  const lantern = new T.ConeGeometry(0.65, 1, 4)
  const batches = new Map<T.BufferGeometry, { m: T.Matrix4; c: T.Color }[]>()
  const part = (
    g: T.BufferGeometry,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    c: T.ColorRepresentation,
    angle = 0,
  ) => {
    if (!batches.has(g)) batches.set(g, [])
    batches.get(g)!.push({
      m: new T.Matrix4()
        .makeRotationY(angle)
        .scale(new T.Vector3(w, h, d))
        .setPosition(x, y, z),
      c: new T.Color(c),
    })
  }
  const links: { i: number; j: number; v: T.Vector3 }[] = []
  const pins: HTMLButtonElement[] = []

  const nightLights = new T.MeshBasicMaterial({ color: 0x888888 })
  for (const [i, city] of cities.entries()) {
    const { x, z } = spots[i]
    let seed = hash(city.name)
    const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
    const age = days(city)
    const r = radii[i]
    const scale = Math.min(1, r / 3)
    const rim = Math.min(0.64, r * 0.21)
    const color = tone(city)
    const style = city.primary || language(city.files[0]?.path ?? '')

    part(shore, x, 0.012, z, 2 * r + 0.95 * scale, 0.02, 2 * r + 0.95 * scale, 0x50cdd2)
    part(shore, x, 0.049, z, 2 * r + 0.47 * scale, 0.08, 2 * r + 0.47 * scale, 0x9bebdf)
    part(shore, x, 0.19, z, 2 * r, 0.34, 2 * r, 0xf6d099)
    part(shore, x, 0.38, z, 2 * r - rim * 0.67, 0.32, 2 * r - rim * 0.67, 0x997264)
    part(
      shore,
      x,
      0.58,
      z,
      2 * r - rim,
      0.13,
      2 * r - rim,
      age !== undefined && age > 180 ? 0x399a69 : 0x8bc785,
    )
    if (city.files.length) {
      part(shore, x, 0.67, z, 1.48 * r, 0.09, 1.48 * r, 0x54607b)
      skyline(city.files, r).forEach(({ x: dx, z: dz, step, distance, lines, tests, files }, k) => {
        const u = x + dx,
          v = z + dz
        const rise = Math.min(4.3, Math.sqrt(lines / files) * 0.148)
        const testBlock = tests > 0 && tests >= lines * 0.5
        const tower = distance < 0.32 || rnd() > 0.89
        const height =
          (0.27 + rise * (1 - distance * 0.64)) *
          (0.61 + 0.56 * rnd()) *
          Math.min(5.9, 0.54 + r * 0.18) *
          (tower ? 1.31 : 0.87) *
          (style === 'Python' ? 0.56 : style === 'Rust' ? 0.8 : k === 0 ? 1.26 : 1)
        const s = (0.56 + rnd() * 0.23) * step
        const hue = new T.Color(testBlock ? '#ffad42' : color).lerp(
          new T.Color(0xfaf5e9),
          rnd() * 0.45,
        )
        const concrete = !tower && !testBlock && rnd() > 0.58
        part(cube, u, 0.745, v, step * 0.89, 0.08, step * 0.89, 0xb4bfbe)
        if (r > 7 && k % 17 === 2) {
          part(cube, u, 0.81, v, step * 0.86, 0.09, step * 0.86, 0x65af72)
          for (const d of [-1, 1])
            part(
              pine,
              u + d * step * 0.2,
              0.87 + step * 0.38,
              v,
              0.4 * step,
              0.87 * step,
              0.45 * step,
              0x1b826d,
            )
        }
        if (style === 'SQL') {
          part(tank, u, 0.78 + height * 0.5, v, s, height, s, 0xdfd7c6)
          for (const d of [0.12, 0.48, 0.86])
            part(tank, u, 0.78 + height * d, v, s + 0.04, 0.08, s + 0.04, 0x964664)
          part(pine, u, 0.8 + height + s * 0.21, v, s + 0.04, s * 0.48, s + 0.04, 0x953953)
          return
        }
        part(
          cube,
          u,
          0.78 + height * 0.5,
          v,
          s,
          height,
          s,
          style === 'Rust' ? 0xb76844 : concrete ? 0xf9e7ca : 0x334669,
        )
        const floors = Math.min(18, Math.floor(height / 0.26))
        for (let f = 1; f <= floors; f++) {
          part(
            rnd() > 0.82 ? lights : cube,
            u,
            0.76 + (f * height) / (floors + 0.3),
            v,
            s + 0.034,
            (concrete ? 0.08 : 0.155) * Math.max(1, height / 4.2),
            s + 0.034,
            concrete ? 0x517596 : hue,
          )
        }
        part(cube, u, 0.81 + height, v, s + 0.04, 0.11, s + 0.04, concrete ? hue : 0xdef2f6)
        if (style === 'Python') {
          part(cube, u, 0.906 + height, v, s, 0.1, s, 0x548440)
          part(pine, u, 1.27 + height, v, s * 0.54, 0.76, s * 0.54, 0x186542)
        } else if (style === 'Java') {
          part(lantern, u, 0.89 + height + s * 0.25, v, s, s * 0.64, s, 0xb45649, Math.PI * 0.25)
        } else if (style === 'TypeScript' || style === 'C#') {
          for (const side of [-0.5, 0.5]) {
            part(cube, u + side * s, 0.8 + height * 0.5, v, 0.056, height, s + 0.06, 0xd5f6ff)
          }
          part(cube, u, 0.91 + height, v, s * 0.7, 0.19, s * 0.7, 0x5b86b5)
        } else part(cube, u, 0.93 + height, v, s * 0.55, 0.15, s * 0.55, 0x7490a7)
        if (tower && height > 4.5) {
          part(cube, u, 1 + height + s * 0.33, v, s * 0.66, s * 0.67, s * 0.66, hue)
          part(cube, u, 1 + height + s * 0.73, v, s * 0.47, s * 0.15, s * 0.47, 0x29496c)
          part(lights, u, 1 + height + s * 0.84, v, s * 0.47, 0.06, s * 0.47, hue)
        }
        if (k === 0 && r > 1.6) {
          part(cube, u, 1.46 + height, v, 0.047, 1, 0.047, 0xe7fbff)
          part(lights, u, 1.96 + height, v, 0.105, 0.105, 0.105, 0xff7857)
        }
      })
      part(cube, x, 0.41, z + r - 0.26 * scale, 0.81 * scale, 0.19, 2.15 * scale, 0x9a6a4e)
      for (let j = 0; j < 9; j++)
        part(
          cube,
          x,
          0.525,
          z + r + (-1.22 + j * 0.23) * scale,
          0.84 * scale,
          0.05,
          0.19 * scale,
          0xe3aa74,
        )
    }
    for (let k = 0; k < Math.min(170, r * ((age ?? 0) > 180 ? 11 : 4.3)); k++) {
      const a = rnd() * Math.PI * 2,
        l = city.files.length ? r * (0.7 + rnd() * 0.17) : r * 0.64 * rnd()
      const u = x + Math.sin(a) * l,
        v = z + Math.cos(a) * l
      if (Math.abs(x - u) < 0.5 && v > z) continue
      const h = (0.37 + 0.78 * rnd()) * Math.min(3.2, 0.48 + r / 6)
      part(cube, u, 0.8, v, 0.09, 0.39, 0.09, 0x76484a)
      part(pine, u, 0.82 + h * 0.49, v, h * 0.54, h, h * 0.54, rnd() > 0.55 ? 0x127465 : 0x225251)
      part(pine, u, 0.97 + h * 0.53, v, h * 0.4, h * 0.75, h * 0.4, 0x44ad80)
    }
    if ((age ?? Infinity) < 14 && city.files.length && r > 1.65) {
      const u = x - r * 0.57,
        v = z + r * 0.4,
        h = Math.min(14, 1.3 + r * 0.78)
      for (const d of [-0.09, 0.09]) part(cube, u + d, 0.45 + h / 2, v, 0.062, h, 0.14, 0xffa725)
      part(cube, u + 0.68, h + 0.4, v, 3.2, 0.19, 0.2, 0xffb335)
      part(cube, u - 0.65, h + 0.18, v, 0.46, 0.28, 0.29, 0x364365)
      part(cube, u + 1.93, h - 0.21, v, 0.035, 1.24, 0.035, 0x263953)
      part(cube, u + 1.93, h - 0.87, v, 0.31, 0.22, 0.33, 0xff9527)
    }
    const pin = document.createElement('button')
    pin.className = 'pin'
    pin.style.setProperty('--tone', color)
    const name = document.createElement('span'),
      count = document.createElement('small')
    name.textContent = city.name
    count.textContent = city.files.length
      ? (city.skipped ? '≥ ' : '') + fmtLines(sizes[i])
      : 'Inga källfiler'
    pin.title = city.name + ' · ' + count.textContent
    pin.append(name, count)
    pin.onclick = () => pick(i)
    box.append(pin)
    pins.push(pin)
    for (let j = 0; j < i; j++) {
      const v = spots[j].clone().sub(spots[i])
      const gap = v.length() - radii[j] - r
      if (gap > 5.5 || !shared(city, cities[j]).length) continue
      const mid = spots[i]
        .clone()
        .lerp(spots[j], (0.83 * r + 0.17 * radii[j] + gap / 2) / v.length())
      if (spots.some((p, l) => l !== i && l !== j && p.distanceTo(mid) < radii[l] + 0.65)) continue
      const angle = Math.atan2(-v.z, v.x)
      const width = gap + 0.28 + 0.34 * (r + radii[j])
      part(cube, mid.x, 0.67, mid.z, width, 0.15, 0.46, 0x687d8b, angle)
      part(lights, mid.x, 0.76, mid.z, width, 0.03, 0.065, 0xffe6a5, angle)
      for (const side of [-0.29, 0.29]) {
        const p = mid.clone().addScaledVector(v.clone().normalize(), width * side)
        part(cube, p.x, 0.36, p.z, 0.23, 0.7, 0.52, 0xa6b7c8, angle)
      }
      links.push({ i, j, v })
    }
  }
  const mist = new T.Group()
  for (let n = 0; n < 12; n++) {
    const a = n * 2.4,
      r = Math.max(19, largest * 1.6) + n * 1.36
    for (let j = 0; j < 4; j++)
      part(
        cloud,
        Math.sin(a) * r + j * 0.96,
        5 + (n % 4),
        Math.cos(a) * r,
        3,
        1 + Math.sin(j) * 0.9,
        1.6,
        0xf7fffe,
      )
  }
  scene.add(mist)
  for (const [g, list] of batches) {
    // Cull map tiles outside the view when navigating large accounts.
    const tiles = new Map<string, typeof list>()
    for (const instance of list) {
      const m = instance.m.elements
      const key =
        cities.length < 12 || g === cloud
          ? 'all'
          : Math.round(m[12] / 16) + '/' + Math.round(m[14] / 16)
      if (!tiles.has(key)) tiles.set(key, [])
      tiles.get(key)!.push(instance)
    }
    const material = g === lights ? nightLights : new T.MeshStandardMaterial({ flatShading: true })
    for (const tile of tiles.values()) {
      const mesh = new T.InstancedMesh(g, material, tile.length)
      tile.forEach(({ m, c }, k) => {
        mesh.setMatrixAt(k, m)
        mesh.setColorAt(k, c)
      })
      ;(g === cloud ? mist : scene).add(mesh)
    }
  }
  const fleet = Array.from({ length: Math.min(8, links.length) }, (_, k) => {
    const ship = new T.Group()
    for (const [y, w, h, d, c] of [
      [0.11, 0.63, 0.22, 0.25, 0xf85b42],
      [0.25, 0.48, 0.13, 0.23, 0xfffcf0],
      [0.38, 0.16, 0.13, 0.19, 0xf5bd36],
    ]) {
      const m = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshStandardMaterial({ color: c }))
      m.position.y = y
      ship.add(m)
    }
    scene.add(ship)
    const { i, j, v } = links[k]
    const normal = new T.Vector3(-v.z, 0, v.x).normalize().multiplyScalar(0.69)
    const a = spots[i]
      .clone()
      .addScaledVector(v.clone().normalize(), radii[i] + 0.5)
      .add(normal)
    const b = spots[j]
      .clone()
      .addScaledVector(v.clone().normalize(), -radii[j] - 0.5)
      .add(normal)
    ship.rotation.y = Math.atan2(-v.z, v.x)
    return (t: number) => ship.position.lerpVectors(a, b, (1 + Math.sin(t * 0.58 + k * 3)) / 2)
  })
  let width = 1,
    height = 1,
    span = 1
  const resize = () => {
    width = canvas.clientWidth
    height = canvas.clientHeight
    const aspect = width / height
    if (!aspect) return
    const single = cities.length === 1
    const base = single
      ? Math.max(15, largest * 3.1)
      : Math.max(25, Math.min(extent * 1.94, largest * 4.6 + 7))
    span = Math.max(
      base,
      (single ? base : Math.min(base, Math.max(18, largest * 3.15 + 4))) / aspect,
    )
    controls.minZoom = Math.min(0.27, (span * Math.min(1, aspect)) / (2.65 * extent))
    controls.maxZoom = Math.max(6, (span * Math.min(1, aspect)) / 4.5)
    renderer.setPixelRatio(Math.min(1.6, devicePixelRatio))
    renderer.setSize(width, height, false)
    camera.left = (-span * aspect) / 2
    camera.right = -camera.left
    camera.top = span / 2
    camera.bottom = -camera.top
    camera.updateProjectionMatrix()
  }
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  resize()
  camera.position.set(33, 64, 70).normalize().multiplyScalar(750)
  controls.target.set(0, 0.8, 0)
  controls.update()
  const reduce = matchMedia('(prefers-reduced-motion: reduce)')
  let fly: undefined | { from: T.Vector3; to: T.Vector3; a: number; b: number; start: number }
  let selected = -1
  function focus(index: number) {
    selected = index
    pins.forEach((p, i) => p.classList.toggle('picked', i === index))
    const to =
      index < 0 ? new T.Vector3(0, 0.8, 0) : spots[index].clone().setY(0.5 - coast[index].r * 0.18)
    fly = {
      from: controls.target.clone(),
      to,
      a: camera.zoom,
      b:
        index < 0
          ? 1
          : Math.min(
              span / Math.max(10, 4.25 * coast[index].r + 1.6),
              (span * width) / height / Math.max(6, 2.52 * coast[index].r + 1),
            ),
      start: performance.now(),
    }
  }
  controls.addEventListener('start', () => {
    fly = undefined
  })
  let down: T.Vector2 | undefined
  canvas.onpointerdown = (e) => {
    down = new T.Vector2(e.clientX, e.clientY)
  }
  canvas.onpointerup = (e) => {
    if (!down || down.distanceTo(new T.Vector2(e.clientX, e.clientY)) > 5) return
    const ray = new T.Raycaster()
    ray.setFromCamera(
      new T.Vector2((e.clientX / width) * 2 - 1, 1 - (e.clientY / height) * 2),
      camera,
    )
    const p = ray.ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), -0.72), new T.Vector3())
    if (p) pick(spots.findIndex((v, i) => Math.hypot(p.x - v.x, p.z - v.z) < radii[i]))
  }
  let frame = 0,
    last = -100,
    night = 0
  function render(now: number) {
    frame = requestAnimationFrame(render)
    if (now - last < 30) return
    last = now
    if (fly) {
      const t = reduce.matches ? 1 : T.MathUtils.smoothstep(now - fly.start, 0, 800)
      const target = fly.from.clone().lerp(fly.to, t)
      camera.position.add(target.clone().sub(controls.target))
      controls.target.copy(target)
      camera.zoom = T.MathUtils.lerp(fly.a, fly.b, t)
      camera.updateProjectionMatrix()
      if (t === 1) fly = undefined
    }
    const sec = reduce.matches ? 0 : now / 1000
    controls.update()
    water.material.uniforms.time.value = sec
    water.material.uniforms.night.value = night
    sun.intensity = 2.25 - night * 2.1
    sky.intensity = 1.65 - night * 1.31
    nightLights.color.setScalar(0.87 + night * 1.4)
    mist.position.x = 5 * Math.sin(sec * 0.04)
    mist.visible = camera.zoom < 1.46
    fleet.forEach((f) => f(sec))
    renderer.render(scene, camera)
    const occupied: T.Vector3[] = []
    const pinTop = width <= 900 ? 143 : 112
    order.forEach((i) => {
      const pin = pins[i]
      const p = spots[i].clone().setY(0.4).project(camera)
      const x = (p.x = ((p.x + 1) * width) / 2),
        y = (p.y =
          ((1 - p.y) * height) / 2 +
          Math.max(15, ((radii[i] * 0.55 * height) / span) * camera.zoom))
      pin.hidden =
        selected >= 0 ||
        (i !== order[0] && ((radii[i] * height) / span) * camera.zoom < 11) ||
        x < 60 ||
        x > width - 60 ||
        y < pinTop ||
        y > height - 139 ||
        occupied.some((q) => Math.abs(q.x - x) < 139 && Math.abs(q.y - y) < 54)
      if (!pin.hidden) {
        pin.style.transform = 'translate(' + x + 'px,' + y + 'px) translate(-50%,-20%)'
        occupied.push(p)
      }
    })
  }
  frame = requestAnimationFrame(render)
  return {
    focus,
    dark: (enabled: boolean) => (night = Number(enabled)),
    destroy() {
      cancelAnimationFrame(frame)
      observer.disconnect()
      controls.dispose()
      canvas.onpointerdown = canvas.onpointerup = null
      scene.traverse((o) => {
        if (o instanceof T.Mesh) {
          o.geometry.dispose()
          o.material.dispose()
          if (o instanceof T.InstancedMesh) o.dispose()
        }
      })
      renderer.dispose()
      box.replaceChildren()
    },
  }
}
