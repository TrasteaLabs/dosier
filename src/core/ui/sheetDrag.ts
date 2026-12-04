import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react'
import { reducedMotion, tokenEase, tokenMs } from './motion'

/**
 * La hoja de la web de Cristal (cristal.md §3, D27; código de partida: Cuaderno, `motion/sheetDrag.ts`).
 * Sube desde abajo en 500 ms y se cierra en 350 con `--ease-hoja`, sin rebote. Se baja arrastrándola 1:1 con el dedo,
 * desde la cabecera o desde el contenido si está arriba del todo; hacia arriba, una goma. Al soltar: se cierra si ha
 * bajado más del 40 % de su alto o si se suelta bajando a más de 0,11 px/ms, y sale a la velocidad del dedo; si no,
 * vuelve a su sitio. Agarrada a medio camino, sigue desde donde está. El velo sale de su posición (0 a 1).
 * Con «menos animaciones», un fundido de 150 ms.
 */

/** Por debajo de esta parte de su alto, se cierra. */
export const CLOSE_AT = 0.4
/** px/ms: soltada bajando más deprisa que esto, se cierra. */
export const FLING = 0.11
/** ms: lo que tiene que llevar el contenido arriba del todo, quieto, para que bajar sea cerrar. */
export const PULL_DELAY = 100
/** px que tiene que moverse el dedo desde el contenido antes de que el gesto sea de la hoja. */
const SLOP = 4
/** La goma hacia arriba: cuanto más se tira, menos sube. */
const RESISTANCE = 0.55
/** ms: lo menos que tarda en salir, aunque el dedo la lance muy deprisa. */
const MIN_EXIT = 150
/** --ease-hoja arranca a unas 2,25 veces su velocidad media: con esa duración sale a la velocidad del dedo. */
const HOJA_START = 2.25
/** ms de muestras con las que se calcula la velocidad al soltar. */
const VELOCITY_WINDOW = 100

export function sheetShouldClose(y: number, vPxMs: number, height: number): boolean {
  return y > CLOSE_AT * height || vPxMs > FLING
}

/** Lo que tarda en salir lo que le queda (`rest` px) para irse a la velocidad del dedo, entre 150 ms y `max`. */
export function exitMs(rest: number, vPxMs: number, max: number): number {
  if (!(vPxMs > 0) || rest <= 0) return max
  return Math.max(Math.min(MIN_EXIT, max), Math.min(max, (HOJA_START * rest) / vPxMs))
}

/** Hacia abajo, 1:1; hacia arriba, una goma que crece con lo que se tira (nunca pasa de `height`). */
export function dragOffset(raw: number, height: number): number {
  if (raw >= 0) return raw
  const d = -raw
  const h = Math.max(1, height)
  return -((d * h * RESISTANCE) / (h + RESISTANCE * d))
}

export function pullReady(scrollTop: number, sinceScrollMs: number): boolean {
  return scrollTop <= 0 && sinceScrollMs >= PULL_DELAY
}

type Motion = { y: number; anim: Animation | null; veilAnim: Animation | null }

/**
 * Los gestos y el movimiento de `Sheet`. Abre al montarse con `open`, cierra cuando `open` pasa a false y avisa con
 * `onExited` cuando se ha ido del todo. Si al soltarla con el dedo toca cerrar, llama a `onClose`.
 */
export function useSheetDrag(
  ref: RefObject<HTMLElement | null>,
  o: { head: RefObject<HTMLElement | null>; body: RefObject<HTMLElement | null>; veil: RefObject<HTMLElement | null>; open: boolean; onClose(): void; onExited(): void },
): void {
  const latest = useRef(o)
  useLayoutEffect(() => {
    latest.current = o
  })
  const m = useRef<Motion>({ y: 0, anim: null, veilAnim: null })
  const flung = useRef(0)

  const height = () => ref.current?.offsetHeight || 1
  const stop = () => {
    const s = m.current
    const el = ref.current
    // Se queda donde la animación la había llevado.
    if (s.anim && el) {
      const t = getComputedStyle(el).transform
      const match = t.match(/matrix\(([^)]+)\)/)
      s.y = match ? parseFloat(match[1].split(',')[5]) : s.y
      el.style.transform = `translateY(${s.y}px)`
    }
    s.anim?.cancel()
    s.veilAnim?.cancel()
    s.anim = null
    s.veilAnim = null
  }
  const paint = (y: number) => {
    m.current.y = y
    const el = ref.current
    if (el) el.style.transform = y === 0 ? '' : `translateY(${y}px)`
    const veil = latest.current.veil.current
    if (veil) veil.style.opacity = String(Math.min(1, Math.max(0, 1 - y / height())))
  }
  const animateTo = (to: number, ms: number, ease: string, done?: () => void) => {
    const el = ref.current
    const veil = latest.current.veil.current
    if (!el) return
    if (typeof el.animate !== 'function' || ms <= 0) {
      stop()
      paint(to)
      done?.()
      return
    }
    const from = m.current.y
    const h = height()
    const fade = reducedMotion()
    const kf = fade
      ? [{ opacity: to === 0 ? 0 : 1 }, { opacity: to === 0 ? 1 : 0 }]
      : [{ transform: `translateY(${from}px)` }, { transform: `translateY(${to}px)` }]
    stop()
    if (fade) el.style.transform = ''
    else el.style.transform = `translateY(${to}px)`
    m.current.y = to
    const anim = el.animate(kf, { duration: ms, easing: ease, fill: 'none' })
    m.current.anim = anim
    if (veil) {
      const v0 = fade ? (to === 0 ? 0 : 1) : 1 - from / h
      const v1 = to === 0 ? 1 : 0
      veil.style.opacity = String(v1)
      m.current.veilAnim = veil.animate([{ opacity: v0 }, { opacity: v1 }], { duration: ms, easing: ease })
    }
    anim.onfinish = () => {
      if (m.current.anim !== anim) return
      m.current.anim = null
      if (to === 0) el.style.transform = ''
      done?.()
    }
  }

  // Abrir y cerrar.
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    if (o.open) {
      if (!m.current.anim && m.current.y === 0) paint(height())
      animateTo(0, tokenMs('--dur-sheet-open'), tokenEase('--ease-hoja'))
      return
    }
    const v = flung.current
    flung.current = 0
    const rest = height() - m.current.y
    animateTo(height(), exitMs(rest, v, tokenMs('--dur-sheet-close')), tokenEase('--ease-hoja'), () => latest.current.onExited())
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al abrir o cerrar
  }, [o.open])

  // El dedo.
  useEffect(() => {
    const el = ref.current
    if (!el || !o.open) return
    let g: { startY: number; baseY: number; dragging: boolean; scrolled: boolean; moved: boolean; pts: { y: number; t: number }[] } | null = null
    let scrolledAt = -Infinity
    const body = latest.current.body.current
    const onScroll = () => void (scrolledAt = performance.now())
    body?.addEventListener('scroll', onScroll, { passive: true })
    const ignore = (t: EventTarget | null) => {
      const n = t instanceof Element ? t : null
      if (!n || n.closest('input, textarea, select, [contenteditable], [data-gesture]')) return true
      return !!(latest.current.head.current?.contains(n) && n.closest('button:not(.sheet__grip)'))
    }
    const velocity = () => {
      if (!g || g.pts.length < 2) return 0
      const a = g.pts[0]
      const b = g.pts[g.pts.length - 1]
      if (performance.now() - b.t > VELOCITY_WINDOW) return 0
      return b.t > a.t ? (b.y - a.y) / (b.t - a.t) : 0
    }
    const track = (y: number) => {
      if (!g) return
      const t = performance.now()
      g.pts.push({ y, t })
      g.pts = g.pts.filter((p) => t - p.t <= VELOCITY_WINDOW)
    }
    const begin = (clientY: number, target: EventTarget | null) => {
      if (!latest.current.open || ignore(target)) return
      const fromHead = !!latest.current.head.current?.contains(target as Node)
      g = { startY: clientY, baseY: m.current.y, dragging: fromHead, scrolled: false, moved: false, pts: [] }
      track(clientY)
      if (fromHead) {
        stop()
        g.baseY = m.current.y
      }
    }
    const move = (clientY: number) => {
      if (!g) return false
      const dy = clientY - g.startY
      if (!g.dragging) {
        if (g.scrolled || dy === 0) return false
        const b = latest.current.body.current
        if (dy > 0 && (!b || pullReady(b.scrollTop, performance.now() - scrolledAt))) {
          if (dy < SLOP) return true
          g.dragging = true
          g.startY = clientY
          stop()
          g.baseY = m.current.y
        } else {
          if (Math.abs(dy) >= SLOP) g.scrolled = true
          return false
        }
      }
      track(clientY)
      g.moved = true
      paint(dragOffset(g.baseY + (clientY - g.startY), height()))
      return true
    }
    const end = () => {
      const was = g?.dragging
      const moved = g?.moved
      const v = velocity()
      g = null
      if (!was) return
      const back = () => animateTo(0, tokenMs('--dur-sheet-back'), tokenEase('--ease-out'))
      if (!moved || !sheetShouldClose(m.current.y, v, height())) return back()
      flung.current = v
      latest.current.onClose()
      // Si quien la abrió no la ha cerrado, vuelve a su sitio.
      window.setTimeout(() => {
        if (latest.current.open) back()
      }, 0)
    }
    const onTouchStart = (e: TouchEvent) => (e.touches.length === 1 ? begin(e.touches[0].clientY, e.target) : void (g = null))
    const onTouchMove = (e: TouchEvent) => {
      if (g && e.touches.length === 1 && move(e.touches[0].clientY) && e.cancelable) e.preventDefault()
    }
    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch' || e.button !== 0) return
      if (!latest.current.head.current?.contains(e.target as Node)) return
      begin(e.clientY, e.target)
      if (g) el.setPointerCapture?.(e.pointerId)
    }
    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== 'touch' && move(e.clientY)) e.preventDefault()
    }
    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerType !== 'touch') end()
    }
    el.addEventListener('touchstart', onTouchStart, { passive: true })
    el.addEventListener('touchmove', onTouchMove, { passive: false })
    el.addEventListener('touchend', end)
    el.addEventListener('touchcancel', end)
    el.addEventListener('pointerdown', onPointerDown)
    el.addEventListener('pointermove', onPointerMove)
    el.addEventListener('pointerup', onPointerUp)
    el.addEventListener('pointercancel', onPointerUp)
    return () => {
      body?.removeEventListener('scroll', onScroll)
      el.removeEventListener('touchstart', onTouchStart)
      el.removeEventListener('touchmove', onTouchMove)
      el.removeEventListener('touchend', end)
      el.removeEventListener('touchcancel', end)
      el.removeEventListener('pointerdown', onPointerDown)
      el.removeEventListener('pointermove', onPointerMove)
      el.removeEventListener('pointerup', onPointerUp)
      el.removeEventListener('pointercancel', onPointerUp)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- se ponen al abrirla; lo demás se lee de `latest`
  }, [o.open])
}
