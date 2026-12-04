import { useEffect, useSyncExternalStore, type CSSProperties } from 'react'
import { isTagColor } from '../colors'

/**
 * La escena (DESIGN.md › Escena): una sola, quieta, detrás de todo. Dos luces suaves, salvia arriba y arcilla abajo,
 * sobre el papel. Cambia con el dato, con un fundido: dentro de una carpeta, persona o categoría con color, la luz de
 * arriba toma ese color; en la ficha de una cosa o un vehículo con foto, el color medio de la foto. En formularios y
 * ajustes, «trabajo»: casi lisa. No se mueve al abrir.
 *
 * Cada pantalla dice la suya con `useScene`; manda la última que se montó.
 */
export interface SceneWish {
  /** Un color de etiqueta guardado («blue»…) o un color CSS ya calculado (el de una foto). */
  tint?: string | null
  work?: boolean
}

let stack: { id: number; wish: SceneWish }[] = []
let seq = 0
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())
let snapshot: SceneWish = {}
const recompute = () => {
  snapshot = stack.at(-1)?.wish ?? {}
  emit()
}

export function useScene(wish: SceneWish) {
  const { tint = null, work = false } = wish
  useEffect(() => {
    const id = ++seq
    stack.push({ id, wish: { tint, work } })
    recompute()
    return () => {
      stack = stack.filter((s) => s.id !== id)
      recompute()
    }
  }, [tint, work])
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

/** El color CSS de la luz de arriba para un tinte: una etiqueta se lee de su token; lo demás va tal cual. */
export function tintColor(tint: string | null | undefined): string | null {
  if (!tint) return null
  return isTagColor(tint) ? `var(--tag-${tint})` : tint
}

/** La escena en sí: va una vez, en el marco de la app. Pone además `data-scene="work"` en <html> para el cristal. */
export function Scene() {
  const wish = useSyncExternalStore(subscribe, () => snapshot)
  const color = tintColor(wish.tint)
  useEffect(() => {
    const root = document.documentElement
    if (wish.work) root.dataset.scene = 'work'
    else delete root.dataset.scene
  }, [wish.work])
  return (
    <div
      className="scene"
      aria-hidden="true"
      data-tint={color ? '' : undefined}
      style={color ? ({ '--scene-color': color } as CSSProperties) : undefined}
    />
  )
}
