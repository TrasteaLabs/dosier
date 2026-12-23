import { BufferAttribute, BufferGeometry } from 'three'
import type { Box } from '../model3d'

/** De milímetros a metros: con números pequeños la tarjeta gráfica no pierde precisión. */
export const M = 0.001

/** Las caras de una caja: hacia dónde mira cada una y sus cuatro esquinas, en orden contrario al reloj. */
const FACES = {
  top: [{ n: [0, 1, 0], c: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] }],
  bottom: [{ n: [0, -1, 0], c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] }],
  sides: [
    { n: [1, 0, 0], c: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]] },
    { n: [-1, 0, 0], c: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]] },
    { n: [0, 0, 1], c: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },
    { n: [0, 0, -1], c: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]] },
  ],
} as const
export type Faces = keyof typeof FACES

/** Una sola malla con las caras pedidas de muchas cajas, medidas desde `floor` hacia arriba. */
export function boxesGeometry(boxes: Box[], which: Faces[], floor = 0): BufferGeometry {
  const faces = which.flatMap((w) => [...FACES[w]])
  const count = boxes.length * faces.length
  const position = new Float32Array(count * 12)
  const normal = new Float32Array(count * 12)
  const index = new Uint32Array(count * 6)
  let v = 0
  let t = 0
  for (const b of boxes)
    for (const f of faces) {
      const first = v / 3
      for (const [x, y, z] of f.c) {
        normal.set(f.n, v)
        position.set([(b.x + x * b.width) * M, (b.y - floor + y * b.height) * M, (b.z + z * b.depth) * M], v)
        v += 3
      }
      index.set([first, first + 1, first + 2, first, first + 2, first + 3], t)
      t += 6
    }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(position, 3))
  g.setAttribute('normal', new BufferAttribute(normal, 3))
  g.setIndex(new BufferAttribute(index, 1))
  return g
}
