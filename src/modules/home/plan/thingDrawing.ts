/**
 * El dibujo de cada tipo del catálogo, visto desde arriba. En un marco de `w` por `d` con el fondo (lo que va a la pared)
 * arriba; quien lo pinta lo gira. Los trazos van a proporción, para que un sofá de tres plazas siga siendo un sofá.
 */
export type Mark =
  | { as: 'rect'; x: number; y: number; width: number; height: number; rx: number; solid?: boolean }
  | { as: 'ellipse'; cx: number; cy: number; rx: number; ry: number; solid?: boolean }
  | { as: 'line'; x1: number; y1: number; x2: number; y2: number }

/** De cuánto es la esquina redondeada de una pieza. */
const round = (w: number, d: number, k = 0.08) => Math.min(w, d) * k

export function drawThing(type: string, w: number, d: number): Mark[] {
  const short = Math.min(w, d)
  // En fracciones del marco, de esquina a esquina.
  const rect = (x1: number, y1: number, x2: number, y2: number, k?: number, solid?: boolean): Mark => {
    const [width, height] = [(x2 - x1) * w, (y2 - y1) * d]
    return { as: 'rect', x: x1 * w, y: y1 * d, width, height, rx: round(width, height, k), solid }
  }
  const line = (x1: number, y1: number, x2: number, y2: number): Mark => ({ as: 'line', x1: x1 * w, y1: y1 * d, x2: x2 * w, y2: y2 * d })
  const circle = (x: number, y: number, r: number): Mark => ({ as: 'ellipse', cx: x * w, cy: y * d, rx: r * short, ry: r * short })
  const body = rect(0, 0, 1, 1, 0.08, true)
  /** Repartidas a partes iguales entre dos puntos, sin los extremos. */
  const between = (from: number, to: number, size: number) => {
    const n = Math.max(1, Math.min(12, Math.round(((to - from) * w) / size)))
    return Array.from({ length: n - 1 }, (_, i) => from + ((to - from) * (i + 1)) / n)
  }

  switch (type) {
    case 'double-bed':
      return [body, rect(0.08, 0.05, 0.47, 0.2, 0.3), rect(0.53, 0.05, 0.92, 0.2, 0.3), line(0, 0.27, 1, 0.27), line(0, 0.35, 1, 0.35)]
    case 'single-bed':
      return [body, rect(0.14, 0.05, 0.86, 0.2, 0.3), line(0, 0.27, 1, 0.27), line(0, 0.35, 1, 0.35)]
    case 'crib':
      return [body, rect(0.06, 0.12, 0.94, 0.88, 0.1), rect(0.12, 0.3, 0.27, 0.7, 0.4)]
    case 'nightstand':
      return [body, circle(0.5, 0.5, 0.3), circle(0.5, 0.5, 0.1)]
    case 'wardrobe':
      return [body, line(0.04, 0.45, 0.96, 0.45), ...between(0.04, 0.96, 160).map((x) => line(x - 0.012, 0.2, x + 0.012, 0.7)), line(0, 0.88, 1, 0.88)]
    case 'dresser':
      return [body, line(0, 0.78, 1, 0.78), line(0.5, 0.78, 0.5, 1), line(0.2, 0.89, 0.3, 0.89), line(0.7, 0.89, 0.8, 0.89)]
    case 'bookcase':
      return [body, ...between(0, 1, 300).map((x) => line(x, 0, x, 1)), line(0, 0.2, 1, 0.2)]
    case 'desk':
      return [body, rect(0.3, 0.14, 0.7, 0.24, 0.2), rect(0.34, 0.5, 0.66, 0.74, 0.15)]
    case 'table':
      return [body, rect(0.06, 0.1, 0.94, 0.9, 0.06)]
    case 'chair':
      return [rect(0.04, 0.12, 0.96, 1, 0.2, true), rect(0, 0, 1, 0.2, 0.45, true)]
    case 'sofa':
      return [rect(0, 0, 1, 1, 0.14, true), line(0.1, 0.3, 0.9, 0.3), line(0.1, 0.3, 0.1, 1), line(0.9, 0.3, 0.9, 1), ...between(0.1, 0.9, 800).map((x) => line(x, 0.3, x, 1))]
    case 'armchair':
      return [rect(0, 0, 1, 1, 0.2, true), line(0.18, 0.28, 0.82, 0.28), line(0.18, 0.28, 0.18, 1), line(0.82, 0.28, 0.82, 1)]
    case 'tv-stand':
      return [body, line(0, 0.82, 1, 0.82), ...between(0, 1, 530).map((x) => line(x, 0.82, x, 1))]
    case 'tv':
      return [body, line(0.03, 0.7, 0.97, 0.7)]
    case 'fridge':
      return [body, line(0, 0.86, 1, 0.86), line(0.1, 0.93, 0.3, 0.93), line(0.5, 0.2, 0.5, 0.66), line(0.27, 0.32, 0.73, 0.54), line(0.73, 0.32, 0.27, 0.54)]
    case 'washer':
      return [body, circle(0.5, 0.42, 0.32), circle(0.5, 0.42, 0.2), line(0, 0.86, 1, 0.86)]
    case 'dishwasher':
      return [body, line(0, 0.86, 1, 0.86), ...[0.2, 0.4, 0.6].map((y) => line(0.18, y, 0.82, y))]
    case 'stove':
      return [body, circle(0.28, 0.27, 0.15), circle(0.72, 0.27, 0.15), circle(0.28, 0.65, 0.15), circle(0.72, 0.65, 0.15), line(0, 0.88, 1, 0.88)]
    case 'sink':
      return [body, rect(0.14, 0.24, 0.86, 0.84, 0.2), circle(0.5, 0.54, 0.05), line(0.5, 0.08, 0.5, 0.34)]
    case 'toilet':
      return [{ as: 'ellipse', cx: 0.5 * w, cy: 0.62 * d, rx: 0.46 * w, ry: 0.38 * d, solid: true }, { as: 'ellipse', cx: 0.5 * w, cy: 0.63 * d, rx: 0.3 * w, ry: 0.26 * d }, rect(0, 0, 1, 0.28, 0.2, true)]
    case 'washbasin':
      return [body, { as: 'ellipse', cx: 0.5 * w, cy: 0.56 * d, rx: 0.38 * w, ry: 0.32 * d }, line(0.5, 0.06, 0.5, 0.42)]
    case 'shower':
      return [body, line(0, 0, 1, 1), line(1, 0, 0, 1), circle(0.5, 0.5, 0.08)]
    case 'bathtub':
      return [body, rect(0.05, 0.1, 0.95, 0.9, 0.45), circle(0.5, 0.24, 0.05)]
    case 'rug':
      return [body, rect(0.05, 0.07, 0.95, 0.93, 0.04)]
    default:
      return [body]
  }
}
