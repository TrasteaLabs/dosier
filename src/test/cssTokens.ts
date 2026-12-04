/**
 * Para los tests de diseño: lee tokens.css y saca los valores de cada bloque (claro, oscuro…), y calcula contrastes.
 */
import { readFileSync } from 'node:fs'

export const TOKENS_PATH = new URL('../core/ui/tokens.css', import.meta.url)
export const tokensCss = (): string => readFileSync(TOKENS_PATH, 'utf8')

/** El cuerpo del primer bloque `{…}` que sigue a `selector` (contando llaves). */
export function block(css: string, selector: string, from = 0): string {
  const at = css.indexOf(selector, from)
  if (at < 0) throw new Error(`No está el bloque «${selector}»`)
  const open = css.indexOf('{', at)
  let depth = 0
  for (let i = open; i < css.length; i++) {
    if (css[i] === '{') depth++
    else if (css[i] === '}' && --depth === 0) return css.slice(open + 1, i)
  }
  throw new Error(`Bloque sin cerrar: «${selector}»`)
}

/** Las variables de un bloque: `--nombre: valor;`. */
export function vars(body: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const m of body.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/g)) out[m[1]] = m[2].trim()
  return out
}

/** Los tokens del claro y los del oscuro (el oscuro, encima del claro). */
export function themes(): { light: Record<string, string>; dark: Record<string, string> } {
  const css = tokensCss().replace(/\/\*[\s\S]*?\*\//g, '')
  const light = vars(block(css, ':root {'))
  const darkBody = block(block(css, '@media (prefers-color-scheme: dark) {'), ':root {')
  return { light, dark: { ...light, ...vars(darkBody) } }
}

export type Rgba = [number, number, number, number]

/** Un color de tokens.css (hex o `rgb(r g b / a)`), siguiendo `var(--x)` si hace falta. */
export function parseColor(value: string, t: Record<string, string> = {}): Rgba {
  const v = value.trim()
  const ref = v.match(/^var\((--[a-z0-9-]+)\)$/)
  if (ref) return parseColor(t[ref[1]] ?? '', t)
  const hex = v.match(/^#([0-9a-f]{6})$/i)
  if (hex) return [0, 2, 4].map((i) => parseInt(hex[1].slice(i, i + 2), 16)).concat(1) as Rgba
  const rgb = v.match(/^rgb\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*(?:\/\s*([\d.]+))?\s*\)$/)
  if (rgb) return [+rgb[1], +rgb[2], +rgb[3], rgb[4] === undefined ? 1 : +rgb[4]]
  throw new Error(`Color que no sé leer: «${value}»`)
}

/** `top` encima de `bottom` (opaco). */
export function over(top: Rgba, bottom: Rgba): Rgba {
  const a = top[3]
  return [0, 1, 2].map((i) => top[i] * a + bottom[i] * (1 - a)).concat(1) as Rgba
}

/** Mezcla al estilo de `color-mix(in srgb, a p%, b)`. */
export function mix(a: Rgba, p: number, b: Rgba): Rgba {
  return [0, 1, 2].map((i) => a[i] * p + b[i] * (1 - p)).concat(1) as Rgba
}

function lum([r, g, b]: Rgba): number {
  const lin = (c: number) => {
    const s = c / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
}

/** Contraste WCAG entre dos colores opacos. */
export function contrast(a: Rgba, b: Rgba): number {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}
