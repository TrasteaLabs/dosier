import { describe, expect, it } from 'vitest'
import { cameraOf, clampOrbit, hit, homeOrbit, isHidden, labelRoom, LOW_WALL, nearestTurn, panBy, project, rayAt, shapeUnder, sidesSeen, solidsSeen, TILT, turnBy, ZOOM, type Orbit } from './camera3d'
import { FROM, modelOf } from './model3d'
import { opening, SAMPLE, shape, floor } from './samples'

const size = { width: 360, height: 420 }
const ground = modelOf(SAMPLE, 'f0')!
const whole = modelOf(SAMPLE)!
const home = homeOrbit(1)
const cam = (o: Partial<Orbit> = {}, s = size, m = ground) => cameraOf(m.bounds, home, { ...home, ...o }, s)
const above = { turn: 0, tilt: Math.PI / 2 }
const at = (c: ReturnType<typeof cam>, x: number, z: number, y = 0) => project(c, [x, y, z])!

describe('la cámara', () => {
  it('desde arriba se ve como el plano, sin espejo: la x a la derecha y la y hacia abajo', () => {
    const c = cam(above)
    const [origin, right, down] = [at(c, 0, 0), at(c, 2000, 0), at(c, 0, 2000)]
    expect(right.x).toBeGreaterThan(origin.x + 10)
    expect(right.y).toBeCloseTo(origin.y, 6)
    expect(down.y).toBeGreaterThan(origin.y + 10)
    expect(down.x).toBeCloseTo(origin.x, 6)
  })
  for (const s of [size, { width: 700, height: 240 }])
    it(`al empezar cabe la casa entera en ${s.width} × ${s.height}`, () => {
      const c = cam({}, s)
      const b = ground.bounds
      for (const x of [b.x, b.x + b.width]) for (const y of [b.y, b.y + b.height]) for (const z of [b.z, b.z + b.depth]) {
        const p = at(c, x, z, y)
        expect(p.x > 0 && p.x < s.width && p.y > 0 && p.y < s.height, JSON.stringify(p)).toBe(true)
      }
    })
  it('girar con el dedo se lleva la casa con él, y no pasa de su sitio', () => {
    // Lo que está delante, con el dedo hacia la derecha, va a la derecha.
    const front = (o: Orbit) => project(cameraOf(ground.bounds, home, o, size), [ground.bounds.x + ground.bounds.width / 2, 0, ground.bounds.z + ground.bounds.depth])!.x
    const straight = { ...home, turn: 0 }
    expect(front(turnBy(straight, 40, 0, size))).toBeGreaterThan(front(straight))
    const wild = clampOrbit({ turn: 50, tilt: -9, zoom: 0.01, x: 1e9, z: -1e9 }, ground.bounds)
    expect(wild).toEqual({ turn: 50, tilt: TILT.min, zoom: ZOOM.min, x: ground.bounds.width / 2, z: -ground.bounds.depth / 2 })
    for (const tilt of [TILT.min, TILT.max]) expect(cam({ tilt, zoom: ZOOM.max }).eye[1]).toBeGreaterThan(0)
  })
  it('con dos dedos, lo que hay debajo los sigue', () => {
    for (const turn of [0, 1, 2.5, -2]) {
      const o = { ...home, turn, tilt: Math.PI / 2 }
      const c = cameraOf(ground.bounds, home, o, size)
      const middle: [number, number, number] = [c.target[0], c.target[1], c.target[2]]
      const moved = project(cameraOf(ground.bounds, home, panBy(o, c, 30, -20), size), middle)!
      expect(moved.x).toBeCloseTo(size.width / 2 + 30, 4)
      expect(moved.y).toBeCloseTo(size.height / 2 - 20, 4)
    }
  })
  it('vuelve por el camino corto', () => {
    expect(nearestTurn(0.5, 0.5 + 4 * Math.PI + 0.1)).toBeCloseTo(0.5 + 4 * Math.PI)
    expect(nearestTurn(0.5, -6)).toBeCloseTo(0.5 - 2 * Math.PI)
  })
  it('un punto de la pantalla y su rayo se corresponden', () => {
    const c = cam({ turn: 2, tilt: 0.7, zoom: 2 })
    const p = at(c, 1500, 900)
    const { from, dir } = rayAt(c, p)
    const k = -from[1] / dir[1]
    expect(from[0] + dir[0] * k).toBeCloseTo(1500, 3)
    expect(from[2] + dir[2] * k).toBeCloseTo(900, 3)
  })
  it('el rayo entra en la caja, la pasa de largo o le da la espalda', () => {
    const b = { x: 0, y: 0, z: 0, width: 10, height: 10, depth: 10 }
    expect(hit({ from: [5, 5, -10], dir: [0, 0, 1] }, b)).toBe(10)
    expect(hit({ from: [15, 5, -10], dir: [0, 0, 1] }, b)).toBe(Infinity)
    expect(hit({ from: [5, 5, -10], dir: [0, 0, -1] }, b)).toBe(Infinity)
  })
})

describe('ver siempre el interior', () => {
  it('bajan las paredes del lado desde el que se mira, sin bailar en el límite', () => {
    expect(sidesSeen(0)).toBe(FROM.bottom)
    expect(sidesSeen(Math.PI / 2)).toBe(FROM.right)
    expect(sidesSeen(Math.PI)).toBe(FROM.top)
    expect(sidesSeen(-Math.PI / 4)).toBe(FROM.left | FROM.bottom)
    expect(sidesSeen(0.22)).toBe(FROM.bottom)
    expect(sidesSeen(0.22, FROM.right | FROM.bottom)).toBe(FROM.right | FROM.bottom)
  })
  it('desde cualquier giro se ve el suelo de cada estancia de una planta', () => {
    for (let turn = 0; turn < 2 * Math.PI; turn += Math.PI / 12) {
      const c = cam({ turn })
      const solids = solidsSeen(ground, sidesSeen(turn)).filter((s) => s.piece.kind === 'wall')
      for (const room of ground.rooms.filter((r) => r.kind === 'room')) expect(isHidden(solids, c, room), `${room.key} a ${turn.toFixed(2)}`).toBe(false)
    }
  })
  it('una pared baja se queda en su altura de corte', () => {
    expect(LOW_WALL).toBeLessThan(900)
    const all = solidsSeen(ground, 15).filter((s) => s.piece.kind === 'wall')
    expect(all).toEqual([])
  })
})

describe('tocar', () => {
  const press = (c: ReturnType<typeof cam>, m: typeof ground, turn: number, x: number, z: number, y = 0) => shapeUnder(solidsSeen(m, sidesSeen(turn)), c, at(c, x, z, y))
  it('da con la estancia que hay debajo, también en una L y en el exterior', () => {
    for (const turn of [0, 0.5, 2, 4]) {
      const c = cam({ turn })
      expect(press(c, ground, turn, 1000, 1500)).toBe('Entrada')
      expect(press(c, ground, turn, 5200, 3900)).toBe('Comedor2')
      if (turn < 1) expect(press(c, ground, turn, 7800, 4000)).toBe('Patio')
    }
    expect(shapeUnder(solidsSeen(ground, 0), cam(), { x: 2, y: 2 })).toBeNull()
  })
  it('una pared entera no deja tocar lo de detrás', () => {
    const p = { floors: [floor('f')], shapes: [shape('A', 'f', [0, 0, 3000, 3000]), shape('P', 'f', [0, -9300, 3000, 9000], { kind: 'outdoor' })], openings: [opening('v', 'A', 'left', 100)], things: [] }
    const m = modelOf(p)!
    const c = cameraOf(m.bounds, home, { ...home, turn: 0, tilt: TILT.min }, size)
    expect(shapeUnder(solidsSeen(m, 0), c, at(c, 1500, -400))).toBeNull()
  })
  it('con toda la casa, se toca la de arriba y su nombre tapa al de abajo', () => {
    const o = homeOrbit(2)
    const c = cameraOf(whole.bounds, o, { ...o, ...above }, size)
    const solids = solidsSeen(whole, sidesSeen(0))
    const study = whole.rooms.find((r) => r.spot.id === 'Estudio')!
    const [x, z] = [study.spot.x + 1800, study.spot.z + 1200]
    expect(shapeUnder(solids, c, at(c, x, z, study.spot.y))).toBe('Estudio')
    expect(isHidden(solids, c, study)).toBe(false)
    expect(isHidden(solids, c, whole.rooms.find((r) => r.spot.id === 'Aseo')!)).toBe(true)
  })
})

describe('los rótulos', () => {
  const room = ground.rooms.find((r) => r.spot.id === 'Entrada')!
  it('desde arriba tienen lo que mide el suelo, menos lo que tapan las paredes', () => {
    const c = cam(above)
    const [a, b] = [at(c, 0, 0), at(c, 2000, 3000)]
    const box = labelRoom(c, room, 16)!
    expect(box.width).toBeLessThanOrEqual(b.x - a.x + 0.01)
    expect(box.width).toBeGreaterThan((b.x - a.x) * 0.85)
    expect(box.height).toBeGreaterThan((b.y - a.y) * 0.85)
    expect(Math.abs(box.x - (a.x + b.x) / 2)).toBeLessThan(6)
  })
  it('girada en esquina caben menos, y muy de lado, nada', () => {
    expect(labelRoom(cam({ turn: Math.PI / 4 }), room, 16)!.width).toBeLessThan(labelRoom(cam({ turn: 0 }), room, 16)!.width)
    expect(labelRoom(cam({ tilt: TILT.min, zoom: ZOOM.min }), room, 16)!.width).toBeLessThan(20)
  })
})
