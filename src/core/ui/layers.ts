import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react'

/**
 * Las capas (Cristal 1.4 §12; encargo 011): hojas, diálogos, el visor y las cubiertas. Un solo gestor, una pila, para
 * todas:
 * - Con una capa abierta, todo lo de detrás queda `inert` (ni foco, ni toques, ni lector de pantalla): el tabulador
 *   no se sale. Se marcan los hermanos de la capa y de cada uno de sus antepasados hasta `body`, salvo lo que es de
 *   la propia capa (su velo) y lo que ya estaba `inert`; los avisos (`data-layer-keep`) se quedan al alcance.
 * - Escape cierra solo la de arriba.
 * - Al cerrarse, el foco vuelve a donde estaba al abrirla.
 * Lo de detrás se cuenta: si dos capas lo marcan, sigue `inert` hasta que se cierran las dos.
 * El foco inicial lo dice cada capa (la hoja, en sí misma; el diálogo de borrar, en su salida segura).
 */

interface Layer {
  close: () => void
  /** Hasta cuándo un Esc más no hace nada: la capa que se está yendo (su salida dura ~300 ms) sigue arriba. */
  busyUntil: number
}

/** Lo que dura una salida, con margen (`--dur` 300 ms): un segundo Esc seguido no cierra también lo de debajo. */
const CLOSING_MS = 450

const stack: Layer[] = []
const FOCUSABLE = 'button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])'
const held = new Map<Element, number>()

function hold(el: Element): boolean {
  const n = held.get(el)
  if (n) {
    held.set(el, n + 1)
    return true
  }
  if (el.hasAttribute('inert') || el.hasAttribute('data-layer-keep')) return false
  el.setAttribute('inert', '')
  held.set(el, 1)
  return true
}

function release(el: Element) {
  const n = held.get(el) ?? 0
  if (n > 1) return void held.set(el, n - 1)
  held.delete(el)
  el.removeAttribute('inert')
}

/** Lo que hay que dejar `inert` para que solo `own` (la capa y su velo) reciba el foco. */
function behind(own: Element[]): Element[] {
  const out: Element[] = []
  const keep = new Set<Element>()
  for (const el of own) for (let n: Element | null = el; n && n !== document.body; n = n.parentElement) keep.add(n)
  for (const el of own) {
    for (let n: Element | null = el; n && n !== document.body && n.parentElement; n = n.parentElement) {
      for (const sib of n.parentElement.children) if (!keep.has(sib) && !out.includes(sib)) out.push(sib)
    }
  }
  return out.filter((el) => !(el instanceof HTMLScriptElement || el instanceof HTMLStyleElement || el instanceof HTMLLinkElement))
}

function onKey(e: KeyboardEvent) {
  if (e.key !== 'Escape' || e.defaultPrevented) return
  const top = stack.at(-1)
  if (!top) return
  e.preventDefault()
  e.stopPropagation()
  // Si no se ha ido (p. ej., preguntó «¿descartar?»), el siguiente Esc, pasado el margen, vuelve a contar.
  if (e.timeStamp < top.busyUntil) return
  top.busyUntil = e.timeStamp + CLOSING_MS
  top.close()
}

/** Fotogramas que espera, como mucho, a que lo de detrás deje de estar `inert` para devolverle el foco. */
const RETURN_FRAMES = 60

/**
 * Devuelve el foco a `el`, sin desplazar (si al cerrar se navega a otro punto, p. ej., las fuentes de una guía, no se
 * deshace). Si aún está `inert` (una hoja de la pila: `Shell` suelta lo de detrás cuando ha acabado de salir), lo
 * intenta en los siguientes fotogramas, salvo que el foco se haya ido ya a otra parte.
 */
function giveBack(el: HTMLElement | null) {
  if (!el) return
  let left = RETURN_FRAMES
  const at = document.activeElement
  const tryNow = () => {
    if (!el.isConnected) return
    if (!el.closest('[inert]')) return el.focus({ preventScroll: true })
    // Si alguien ya ha puesto el foco en otro sitio vivo, se respeta.
    const now = document.activeElement
    if (now && now !== at && now !== document.body && now.isConnected && !now.closest('[inert]')) return
    if (--left > 0 && typeof requestAnimationFrame === 'function') requestAnimationFrame(tryNow)
  }
  tryNow()
}

/** Las capas abiertas, de abajo arriba (para los tests). */
export function openLayers(): number {
  return stack.length
}

/**
 * Registra una capa mientras `active`: `refs` son sus elementos (la capa y, si tiene, su velo; el primero es la capa).
 * `onClose` es lo que hace Escape (lo mismo que su cruz o atrás). `focus` da dónde va el foco al abrirla: se pone aquí,
 * después de apuntar dónde estaba, y no con `autoFocus`, que llega antes y haría volver el foco a la propia capa.
 * `opener` es a dónde vuelve el foco, si quien la abre lo apuntó antes de que su contenido se lo llevara (una pantalla de
 * la pila con un campo con `autoFocus`); si no, a donde estaba el foco al abrirla.
 */
export function useLayer(
  active: boolean,
  refs: RefObject<HTMLElement | null>[],
  onClose: () => void,
  focus?: () => HTMLElement | null | undefined,
  opener?: () => HTMLElement | null | undefined,
) {
  const closeRef = useRef(onClose)
  const refsRef = useRef(refs)
  const focusRef = useRef(focus)
  const openerRef = useRef(opener)
  useLayoutEffect(() => {
    closeRef.current = onClose
    refsRef.current = refs
    focusRef.current = focus
    openerRef.current = opener
  })
  useEffect(() => {
    if (!active) return
    const given = openerRef.current?.()
    const prev = given !== undefined ? given : document.activeElement instanceof HTMLElement ? document.activeElement : null
    const own = refsRef.current.map((r) => r.current).filter((el): el is HTMLElement => !!el)
    const layer: Layer = { close: () => closeRef.current(), busyUntil: 0 }
    stack.push(layer)
    if (stack.length === 1) window.addEventListener('keydown', onKey)
    const marked = behind(own).filter(hold)
    // Sin `focus`, lo primero que se toca de la capa (su cruz, casi siempre): el foco no se queda en lo de detrás.
    const first = focusRef.current ? focusRef.current() : own[0]?.querySelector<HTMLElement>(FOCUSABLE)
    first?.focus({ preventScroll: true })
    return () => {
      const i = stack.lastIndexOf(layer)
      if (i >= 0) stack.splice(i, 1)
      if (stack.length === 0) window.removeEventListener('keydown', onKey)
      for (const el of marked) release(el)
      giveBack(prev)
    }
  }, [active])
}
