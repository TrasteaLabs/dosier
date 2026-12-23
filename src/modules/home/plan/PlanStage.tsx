import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { IconButton } from '../../../core/ui/components'
import { clampView, FIT, fitted, MAX_ZOOM, zoomAt, type Size, type View } from '../../../core/ui/zoom'
import { labelStyle, sceneOf, shapeAt, type PlanScene } from './drawing'
import type { Plan } from './types'
import { dims, type NameOf } from './view'
import './plan.css'

/** Lo que tiembla un dedo al tocar. */
const SLOP = 10
const ZOOM_STEP = 1.6
/** Aire a cada lado del nombre, en px. */
const LABEL_PAD = 4

/**
 * El dibujo de una planta. Los nombres van en HTML, encima del SVG, para que sigan la letra del sistema; el que no cabe
 * se cambia por un número, que explica la lista. Para el lector de pantalla es una imagen: lo que vale es la lista.
 *
 * Gestos: entero, un dedo desplaza la página y dos lo acercan; ya cerca, un dedo lo mueve. Los botones hacen lo mismo.
 */
export function PlanStage({
  plan,
  floorId,
  nameOf,
  label,
  picked,
  below,
  zoomable,
  small,
  tools,
  onPick,
  onNumbers,
}: {
  plan: Plan
  floorId: string
  nameOf: NameOf
  label: string
  picked?: string | null
  below?: boolean
  zoomable?: boolean
  /** Dentro de una hoja: más bajo. */
  small?: boolean
  /** Botones propios de la pantalla, junto a los de acercar. */
  tools?: ReactNode
  onPick?: (shapeId: string) => void
  /** Qué número lleva cada tramo cuyo nombre no cabe con el dibujo entero. */
  onNumbers?: (numbers: Map<string, number>) => void
}) {
  const scene = useMemo(() => sceneOf(plan, floorId, { below }), [plan, floorId, below])
  const stage = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState<Size>({ width: 0, height: 0 })
  const [view, setView] = useState<View>(FIT)
  const [seenFloor, setSeenFloor] = useState(floorId)
  if (seenFloor !== floorId) {
    setSeenFloor(floorId)
    setView(FIT)
  }

  useLayoutEffect(() => {
    const el = stage.current
    if (!el) return
    const measure = () => setSize((s) => (s.width === el.clientWidth && s.height === el.clientHeight ? s : { width: el.clientWidth, height: el.clientHeight }))
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [!scene]) // eslint-disable-line react-hooks/exhaustive-deps -- la zona solo existe con algo que dibujar

  const natural = { width: scene?.frame.width ?? 1, height: scene?.frame.depth ?? 1 }
  const fit = fitted(natural, size)
  const measure = useTextMeasure(stage, !!scene)
  const texts = useMemo(() => {
    const byId = new Map(plan.shapes.map((s) => [s.id, s]))
    return new Map((scene?.labels ?? []).map((l) => [l.id, { name: nameOf(byId.get(l.id)!), dims: dims(byId.get(l.id)!) }]))
  }, [scene, plan, nameOf])

  /** Qué etiqueta lleva cada estancia con el dibujo a esta escala. */
  const styles = (scale: number) =>
    new Map(
      (scene?.labels ?? []).map((l) => {
        const px = (fit.width * scale) / natural.width
        const t = texts.get(l.id)!
        return [l.id, labelStyle({ width: l.width * px - 2 * LABEL_PAD, height: l.depth * px - LABEL_PAD }, { name: measure.name(t.name), dims: measure.dims(t.dims) }, measure.line)] as const
      }),
    )
  // Los números, siempre los del dibujo entero: al acercar no bailan.
  const numbers = new Map([...styles(1)].filter(([, s]) => s === 'number').map(([id], i) => [id, i + 1]))
  const numbersKey = size.width ? [...numbers.keys()].join() : null
  useEffect(() => {
    if (numbersKey !== null) onNumbers?.(numbers)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo cuando cambian
  }, [numbersKey])

  const gestures = useGestures(stage, view, setView, natural, !!zoomable, (p) => {
    if (!scene || !onPick) return
    const px = (fit.width * view.scale) / natural.width
    const left = (size.width - fit.width * view.scale) / 2 + view.x
    const top = (size.height - fit.height * view.scale) / 2 + view.y
    const id = shapeAt(scene, scene.frame.x + (p.x + size.width / 2 - left) / px, scene.frame.y + (p.y + size.height / 2 - top) / px)
    if (id) onPick(id)
  })

  if (!scene) return null
  const { frame } = scene
  const width = fit.width * view.scale
  const height = fit.height * view.scale
  const shown = styles(view.scale)
  const pct = (n: number, of: number) => `${(n / of) * 100}%`

  return (
    <div className={`plan-stage${small ? ' plan-stage--small' : ''}`}>
      <div
        ref={stage}
        className="plan-stage__view"
        style={{ aspectRatio: `${frame.width} / ${frame.depth}` }}
        data-zoomed={view.scale > 1 || undefined}
        data-pick={onPick ? '' : undefined}
        role="img"
        aria-label={label}
        {...gestures}
      >
        {size.width > 0 && (
          <div
            className="plan-stage__sheet"
            aria-hidden
            style={{ width, height, transform: `translate(${(size.width - width) / 2 + view.x}px, ${(size.height - height) / 2 + view.y}px)` }}
          >
            <Drawing scene={scene} picked={picked ?? null} />
            {scene.labels.map((l) => {
              const style = shown.get(l.id)!
              const t = texts.get(l.id)!
              return (
                <span
                  key={l.id}
                  className={`plan-label plan-label--${l.kind}${picked === l.id ? ' plan-label--picked' : ''}`}
                  style={{ left: pct(l.x - frame.x, frame.width), top: pct(l.y - frame.y, frame.depth), width: pct(l.width, frame.width), height: pct(l.depth, frame.depth) }}
                >
                  {style === 'number' ? (
                    <span className="plan-number">{numbers.get(l.id) ?? '·'}</span>
                  ) : (
                    <>
                      <span className="plan-label__name">{t.name}</span>
                      {style === 'full' && <span className="plan-label__dims">{t.dims}</span>}
                    </>
                  )}
                </span>
              )
            })}
          </div>
        )}
      </div>
      {zoomable && (
        <div className="plan-stage__tools">
          {tools}
          {view.scale > 1 && <IconButton icon="fit_screen" label="Ver la planta entera" onClick={() => setView(FIT)} />}
          <IconButton icon="zoom_out" label="Alejar" disabled={view.scale <= 1} onClick={() => setView((v) => clampView(zoomAt(v, { x: 0, y: 0 }, v.scale / ZOOM_STEP), natural, size))} />
          <IconButton icon="zoom_in" label="Acercar" disabled={view.scale >= MAX_ZOOM} onClick={() => setView((v) => clampView(zoomAt(v, { x: 0, y: 0 }, v.scale * ZOOM_STEP), natural, size))} />
        </div>
      )}
    </div>
  )
}

function Drawing({ scene, picked }: { scene: PlanScene; picked: string | null }) {
  const { frame } = scene
  const box = (r: { x: number; y: number; width: number; depth: number }) => ({ x: r.x, y: r.y, width: r.width, height: r.depth })
  return (
    <svg className="plan-drawing" viewBox={`${frame.x} ${frame.y} ${frame.width} ${frame.depth}`} aria-hidden>
      {scene.walls.map((r, i) => (
        <rect key={i} className="plan-wall" {...box(r)} />
      ))}
      {scene.rooms.map((r) => (
        <g key={r.id}>
          <rect className={`plan-room plan-room--${r.kind}${picked === r.id ? ' plan-room--picked' : ''}`} {...box(r)} />
          {r.treads.map((t, i) => (
            <line key={i} className="plan-tread" {...t} />
          ))}
        </g>
      ))}
      {scene.edges.map((e, i) => (
        <line key={i} className="plan-edge" {...e} />
      ))}
      {scene.openings.map((o) => (
        <g key={o.id}>
          <rect className={`plan-opening plan-opening--${o.kind}`} {...box(o)} />
          {o.kind !== 'gap' && <line className={`plan-leaf plan-leaf--${o.kind}`} {...o.leaf} />}
        </g>
      ))}
      {scene.ghost.map((r, i) => (
        <rect key={i} className="plan-ghost" {...box(r)} />
      ))}
    </svg>
  )
}

/** Lo que ocupan los textos, medidos en la propia pantalla: el lienzo no da el mismo ancho con esta letra. En los tests, a ojo. */
function useTextMeasure(stage: React.RefObject<HTMLDivElement | null>, ready: boolean) {
  const [at, setAt] = useState<{ el: HTMLElement | null; line: { name: number; dims: number } }>({ el: null, line: { name: 16, dims: 16 } })
  useLayoutEffect(() => {
    const el = stage.current
    if (!el) return
    const read = () => {
      const probe = document.createElement('span')
      el.appendChild(probe)
      const lineOf = (className: string) => {
        probe.className = className
        return parseFloat(getComputedStyle(probe).lineHeight) || 16
      }
      const line = { name: lineOf('plan-label__name'), dims: lineOf('plan-label__dims') }
      probe.remove()
      setAt({ el, line })
    }
    read()
    // La letra de la app puede llegar después del primer dibujo.
    void document.fonts?.ready.then(read)
  }, [stage, ready])
  return useMemo(() => {
    const known = new Map<string, number>()
    const width = (text: string, className: string) => {
      const key = `${className} ${text}`
      const before = known.get(key)
      if (before !== undefined) return before
      let px = 0
      if (at.el) {
        const probe = document.createElement('span')
        probe.className = className
        probe.textContent = text
        Object.assign(probe.style, { position: 'absolute', visibility: 'hidden', whiteSpace: 'nowrap' })
        at.el.appendChild(probe)
        px = probe.offsetWidth && probe.offsetWidth + 1
        probe.remove()
      }
      known.set(key, px || text.length * 8)
      return known.get(key)!
    }
    return { name: (t: string) => width(t, 'plan-label__name'), dims: (t: string) => width(t, 'plan-label__dims'), line: at.line }
  }, [at])
}

type Point = { x: number; y: number }

function useGestures(
  stage: React.RefObject<HTMLDivElement | null>,
  view: View,
  setView: (v: View) => void,
  natural: Size,
  zoomable: boolean,
  onTap: (p: Point) => void,
) {
  const fingers = useRef(new Map<number, Point>())
  const start = useRef<{ at: Point; moved: boolean }>({ at: { x: 0, y: 0 }, moved: true })
  /** Entre dos movimientos seguidos la pantalla puede no haberse pintado: se parte de lo último pedido. */
  const latest = useRef(view)
  useLayoutEffect(() => {
    latest.current = view
  })

  // Con dos dedos el gesto es del plano desde el primer momento: si no, Android lo toma por un desplazamiento y lo corta.
  useEffect(() => {
    const el = stage.current
    if (!el || !zoomable) return
    const claim = (e: TouchEvent) => {
      if (e.touches.length > 1 && e.cancelable) e.preventDefault()
    }
    el.addEventListener('touchstart', claim, { passive: false })
    el.addEventListener('touchmove', claim, { passive: false })
    return () => {
      el.removeEventListener('touchstart', claim)
      el.removeEventListener('touchmove', claim)
    }
  }, [stage, zoomable])

  const at = (e: { clientX: number; clientY: number }): Point => {
    const r = stage.current!.getBoundingClientRect()
    return { x: e.clientX - r.left - r.width / 2, y: e.clientY - r.top - r.height / 2 }
  }
  const apply = (next: View) => {
    const el = stage.current!
    latest.current = clampView(next, natural, { width: el.clientWidth, height: el.clientHeight })
    setView(latest.current)
  }
  const spread = ([a, b]: Point[]) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, size: Math.hypot(a.x - b.x, a.y - b.y) || 1 })

  return {
    onPointerDown(e: React.PointerEvent) {
      const p = at(e)
      fingers.current.set(e.pointerId, p)
      start.current = { at: p, moved: fingers.current.size > 1 }
      if (zoomable && (fingers.current.size > 1 || latest.current.scale > 1)) e.currentTarget.setPointerCapture(e.pointerId)
    },
    onPointerMove(e: React.PointerEvent) {
      const was = fingers.current.get(e.pointerId)
      if (!was) return
      const now = at(e)
      const before = [...fingers.current.values()]
      fingers.current.set(e.pointerId, now)
      if (Math.hypot(now.x - start.current.at.x, now.y - start.current.at.y) > SLOP) start.current.moved = true
      if (!zoomable) return
      const v = latest.current
      if (before.length === 1) {
        if (v.scale > 1 && start.current.moved) apply({ ...v, x: v.x + now.x - was.x, y: v.y + now.y - was.y })
        return
      }
      const from = spread(before)
      const to = spread([...fingers.current.values()])
      const zoomed = zoomAt(v, from, (v.scale * to.size) / from.size)
      apply({ ...zoomed, x: zoomed.x + to.x - from.x, y: zoomed.y + to.y - from.y })
    },
    onPointerUp(e: React.PointerEvent) {
      if (fingers.current.delete(e.pointerId) && !start.current.moved && !fingers.current.size) onTap(at(e))
    },
    onPointerCancel(e: React.PointerEvent) {
      fingers.current.delete(e.pointerId)
      start.current.moved = true
    },
  }
}
