/**
 * El color de la escena en la ficha de una cosa o un vehículo con foto (DESIGN.md › Escena): el color medio de la foto,
 * calculado una vez sobre una miniatura y guardado en este dispositivo (no en la base de datos). Se lleva a un tono
 * medio y con algo de color, para que la luz de arriba se note sin ensuciar el papel.
 */

/** Lado de la miniatura sobre la que se mide: basta para un color medio. */
export const SAMPLE_SIZE = 16
const STORE = 'dosier.foto.'

/** Color medio de unos píxeles RGBA, ya suavizado para la escena; null si no hay píxeles opacos. */
export function sceneColorFromPixels(data: ArrayLike<number>): string | null {
  let r = 0
  let g = 0
  let b = 0
  let n = 0
  for (let i = 0; i + 3 < data.length; i += 4) {
    if (data[i + 3] < 128) continue
    r += data[i]
    g += data[i + 1]
    b += data[i + 2]
    n++
  }
  if (!n) return null
  const [h, s] = rgbToHsl(r / n, g / n, b / n)
  // Tono medio (ni casi negro ni casi blanco) y un mínimo de color; un gris queda gris.
  const sat = s < 0.06 ? s : Math.min(0.6, Math.max(0.3, s))
  return `hsl(${Math.round(h)} ${Math.round(sat * 100)}% 50%)`
}

/** RGB 0..255 → [tono 0..360, saturación 0..1, luminosidad 0..1]. */
export function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255
  g /= 255
  b /= 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  if (max === min) return [0, 0, l]
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return [h * 60, s, l]
}

/** El color guardado de una foto, si ya se midió. */
export function storedPhotoTint(key: string): string | null {
  try {
    return localStorage.getItem(STORE + key)
  } catch {
    return null
  }
}

/** Mide el color medio de la imagen de `url` y lo guarda con `key` (la ruta del adjunto). */
export async function measurePhotoTint(key: string, url: string): Promise<string | null> {
  const img = new Image()
  img.decoding = 'async'
  img.src = url
  await img.decode()
  const canvas = document.createElement('canvas')
  canvas.width = SAMPLE_SIZE
  canvas.height = SAMPLE_SIZE
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null
  ctx.drawImage(img, 0, 0, SAMPLE_SIZE, SAMPLE_SIZE)
  const color = sceneColorFromPixels(ctx.getImageData(0, 0, SAMPLE_SIZE, SAMPLE_SIZE).data)
  if (color) {
    try {
      localStorage.setItem(STORE + key, color)
    } catch {
      // Sin almacenamiento, se vuelve a medir la próxima vez.
    }
  }
  return color
}
