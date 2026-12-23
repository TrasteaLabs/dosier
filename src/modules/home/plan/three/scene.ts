import { AmbientLight, Color, DirectionalLight, Group, Mesh, MeshLambertMaterial, PerspectiveCamera, Scene, SRGBColorSpace, WebGLRenderer, type BufferGeometry, type Material } from 'three'
import { isLowered, LOW_WALL, type Camera } from '../camera3d'
import { splitAt, type Box, type HouseModel } from '../model3d'
import type { CreateHouseView, Palette } from '../stage3d'
import { boxesGeometry, M } from './geometry'

/**
 * Lo único de la app que usa three (decisión 0022): pinta las cajas de model3d.ts. Se pide con `import()`, solo al abrir
 * la maqueta. Pinta cuando algo cambia, nunca en bucle, y al salir lo suelta todo.
 */

/** Las luces suman uno en lo que mira hacia arriba: un suelo se ve del color exacto de su token, y el rótulo contrasta. */
const SUN = [0.427, 0.853, 0.3] as const
const AMBIENT = 1.95
const DIRECT = (Math.PI - AMBIENT) / SUN[1]
/** Más densidad que esta no se nota y cuesta el doble. */
const MAX_DENSITY = 2

/** Lo que hay por encima de la altura de corte de las paredes que estorban desde los mismos lados. */
interface Upper {
  hides: number
  group: Group
  /** De 1, entera, a 0, quitada. */
  size: number
}

export const createHouseView: CreateHouseView = (host, { onContext }) => {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true })
  renderer.outputColorSpace = SRGBColorSpace
  const canvas = renderer.domElement
  canvas.setAttribute('aria-hidden', 'true')
  host.prepend(canvas)

  const scene = new Scene()
  const eye = new PerspectiveCamera()
  const sun = new DirectionalLight(undefined, DIRECT)
  sun.position.set(...SUN)
  scene.add(new AmbientLight(undefined, AMBIENT), sun)
  const paint = (extra = {}) => new MeshLambertMaterial(extra)
  const materials: Record<keyof Palette, MeshLambertMaterial> = {
    room: paint(),
    stairs: paint(),
    outdoor: paint(),
    picked: paint(),
    wall: paint(),
    cut: paint(),
    base: paint(),
    glass: paint({ transparent: true, opacity: 0.45, depthWrite: false }),
  }

  let house = new Group()
  let floors: { mesh: Mesh; shapeId: string; own: Material }[] = []
  let uppers: Upper[] = []
  let picked = new Set<string>()
  let sides = 0
  /** Cuánto tardan las paredes en bajar del todo. */
  let pace = 0
  let frame = 0
  let last = 0
  let size = ''
  /** De punta a punta de la casa, en metros. */
  let reach = 0
  let lost = false
  let gone = false

  const request = () => {
    if (!frame && !lost && !gone) frame = requestAnimationFrame(draw)
  }
  function draw(now: number) {
    frame = 0
    const step = pace > 0 && last ? (now - last) / pace : pace > 0 ? 0 : 1
    let moving = false
    for (const u of uppers) {
      const to = isLowered(u.hides, sides) ? 0 : 1
      if (u.size !== to) u.size = to > u.size ? Math.min(to, u.size + step) : Math.max(to, u.size - step)
      if (u.size !== to) moving = true
      u.group.visible = u.size > 0
      u.group.scale.y = u.size || 1
    }
    last = moving ? now : 0
    renderer.render(scene, eye)
    if (moving) request()
  }

  function clear() {
    house.traverse((o) => {
      if (o instanceof Mesh) (o.geometry as BufferGeometry).dispose()
    })
    scene.remove(house)
    house = new Group()
    floors = []
    uppers = []
  }

  const onLost = (e: Event) => {
    e.preventDefault()
    lost = true
    cancelAnimationFrame(frame)
    frame = 0
    onContext(true)
  }
  const onRestored = () => {
    lost = false
    onContext(false)
    request()
  }
  canvas.addEventListener('webglcontextlost', onLost)
  canvas.addEventListener('webglcontextrestored', onRestored)

  return {
    setModel(model: HouseModel) {
      clear()
      reach = Math.hypot(model.bounds.width, model.bounds.height, model.bounds.depth) * M
      const add = (to: Group, boxes: Box[], faces: Parameters<typeof boxesGeometry>[1], material: Material, floor = 0) => {
        if (!boxes.length) return null
        const mesh = new Mesh(boxesGeometry(boxes, faces, floor), material)
        to.add(mesh)
        return mesh
      }
      const slabs = model.pieces.filter((p) => p.kind === 'floor' || p.kind === 'base')
      add(house, slabs, ['sides', 'bottom'], materials.base)
      add(house, slabs.filter((p) => p.kind === 'base'), ['top'], materials.room)
      for (const room of model.rooms)
        for (const id of room.shapeIds) {
          const own = materials[room.kind]
          const mine = model.pieces.filter((p) => p.shapeId === id)
          const steps = mine.filter((p) => p.kind === 'step')
          const mesh = add(house, [...mine.filter((p) => p.kind === 'floor'), ...steps], ['top'], own)
          if (mesh) floors.push({ mesh, shapeId: id, own })
          add(house, steps, ['sides', 'bottom'], materials.wall)
        }

      const low: Box[] = []
      for (const floor of model.floors) {
        const line = floor.elevation + LOW_WALL
        const groups = new Map<number, { walls: Box[]; lintels: Box[]; panes: Box[] }>()
        for (const p of model.pieces) {
          if (p.floorId !== floor.id || (p.kind !== 'wall' && p.kind !== 'glass')) continue
          const { low: below, high } = splitAt(p, floor.elevation, LOW_WALL)
          if (below && p.kind === 'wall') low.push(below)
          if (!high) continue
          let g = groups.get(p.hides)
          if (!g) groups.set(p.hides, (g = { walls: [], lintels: [], panes: [] }))
          if (p.kind === 'glass') g.panes.push(high)
          else {
            g.walls.push(high)
            if (high.y > line) g.lintels.push(high)
          }
        }
        for (const [hides, g] of groups) {
          const group = new Group()
          group.position.y = line * M
          add(group, g.walls, ['sides'], materials.wall, line)
          add(group, g.walls, ['top'], materials.cut, line)
          add(group, g.lintels, ['bottom'], materials.wall, line)
          add(group, g.panes, ['sides'], materials.glass, line)
          uppers.push({ hides, group, size: isLowered(hides, sides) ? 0 : 1 })
          house.add(group)
        }
      }
      add(house, low, ['sides'], materials.wall)
      add(house, low, ['top'], materials.cut)
      scene.add(house)
      this.setPicked([...picked])
    },
    setColors(palette: Palette) {
      for (const [name, rgb] of Object.entries(palette)) materials[name as keyof Palette].color = new Color().setRGB(...rgb, SRGBColorSpace)
      request()
    },
    setPicked(ids) {
      picked = new Set(ids)
      for (const f of floors) f.mesh.material = picked.has(f.shapeId) ? materials.picked : f.own
      request()
    },
    setCamera(cam: Camera) {
      const { width, height } = cam.size
      const density = Math.min(MAX_DENSITY, window.devicePixelRatio || 1)
      const key = `${width} ${height} ${density}`
      if (key !== size) {
        size = key
        renderer.setPixelRatio(density)
        renderer.setSize(width, height)
      }
      eye.fov = (2 * Math.atan(cam.tan) * 180) / Math.PI
      eye.aspect = width / height
      eye.near = Math.max(0.05, cam.distance * M * 0.05)
      eye.far = cam.distance * M * 4 + reach
      eye.position.set(cam.eye[0] * M, cam.eye[1] * M, cam.eye[2] * M)
      eye.up.set(...cam.up)
      eye.lookAt(cam.target[0] * M, cam.target[1] * M, cam.target[2] * M)
      eye.updateProjectionMatrix()
      request()
    },
    setSides(next, ms) {
      if (next === sides) return
      sides = next
      pace = ms
      request()
    },
    dispose() {
      gone = true
      cancelAnimationFrame(frame)
      canvas.removeEventListener('webglcontextlost', onLost)
      canvas.removeEventListener('webglcontextrestored', onRestored)
      clear()
      for (const m of Object.values(materials)) m.dispose()
      renderer.dispose()
      // Sin esto, el móvil guarda el dibujo hasta que le parece, y a las pocas veces no da más.
      renderer.forceContextLoss()
      canvas.remove()
    },
  }
}
