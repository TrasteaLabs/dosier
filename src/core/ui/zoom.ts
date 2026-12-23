/** Las cuentas del zoom del visor: dónde queda la foto. El origen es el centro de la zona en que se ve. */

export interface View {
  scale: number
  x: number
  y: number
}
export interface Size {
  width: number
  height: number
}

export const FIT: View = { scale: 1, x: 0, y: 0 }
export const MAX_ZOOM = 6
/** Lo que acerca un doble toque: suficiente para leer la letra pequeña de un papel. */
export const TAP_ZOOM = 2.5

/** Cambia la escala dejando quieto el punto `p`, que es lo que está bajo los dedos. */
export function zoomAt(v: View, p: { x: number; y: number }, scale: number): View {
  const s = Math.min(MAX_ZOOM, Math.max(1, scale))
  const k = s / v.scale
  return { scale: s, x: p.x - (p.x - v.x) * k, y: p.y - (p.y - v.y) * k }
}

/** Lo que ocupa una foto entera dentro de la zona (object-fit: contain). */
export function fitted(photo: Size, stage: Size): Size {
  if (!photo.width || !photo.height) return stage
  const k = Math.min(stage.width / photo.width, stage.height / photo.height)
  return { width: photo.width * k, height: photo.height * k }
}

/** No deja llevarse la foto más allá de su borde: si cabe, se queda centrada. */
export function clampView(v: View, photo: Size, stage: Size): View {
  const limit = (size: number, room: number) => Math.max(0, (size * v.scale - room) / 2)
  const clamp = (n: number, max: number) => Math.min(max, Math.max(-max, n)) || 0
  const fit = fitted(photo, stage)
  return { scale: v.scale, x: clamp(v.x, limit(fit.width, stage.width)), y: clamp(v.y, limit(fit.height, stage.height)) }
}
