import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { IconButton } from '../../../core/ui/components'
import { Icon } from '../../../core/ui/symbols/Icon'
import { clampView, FIT, fitted, MAX_ZOOM, zoomAt, type Size, type View } from '../../../core/ui/zoom'
import { labelSpot, labelStyle, sceneOf, shapeAt, thingAt, thingsOf, type PlanScene, type SceneThing } from './drawing'
import { useTextMeasure } from './textMeasure'
import { drawThing, type Mark } from './thingDrawing'
import { dropThing, type Spot } from './thingGeometry'
import { isPut, roomKey, type Plan, type Shape } from './types'
import { roomDims, type NameOf, type ThingLook } from './view'
import './plan.css'

/** Lo que tiembla un dedo al tocar. */
const SLOP = 10
const ZOOM_STEP = 1.6
/** Aire a cada lado del nombre, en px. */
const LABEL_PAD = 4
/** Lo que se perdona al tocar una marca o un mueble que se ve pequeño, en px. */
const REACH = { mark: 22, thing: 9 }
/** Lo que atrae el imán, en px; y en mm, entre qué valores. */
const MAGNET = { px: 10, min: 40, max: 150 }
/** Lo que tapa una marca con su aro, en px. */
const MARK_BOX = 36
/** El asidero de lo elegido nunca es más pequeño que un dedo. */
const GRIP = 44

/**
 * El dibujo de una planta. Los nombres van en HTML, encima del SVG, para que sigan la letra del sistema; el que no cabe
 * se cambia por un número, que explica la lista. Para el lector de pantalla es una imagen: lo que vale es la lista.
 *
 * Gestos: entero, un dedo desplaza la página y dos lo acercan; ya cerca, un dedo lo mueve. Los botones hacen lo mismo.
 * Un mueble o una cosa solo se arrastra si está elegido: lleva encima un asidero que se queda con el dedo.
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
  panel,
  looks,
  pickedThing,
  onPick,
  onPickThing,
  onMoveThing,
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
  /** Lo que se dice de lo elegido, pegado al dibujo: así se ve mientras se arrastra. */
  panel?: ReactNode
  /** Con esto se pintan los muebles y las cosas; sin ello, solo las paredes. */
  looks?: ThingLook
  pickedThing?: string | null
  onPick?: (shapeId: string) => void
  onPickThing?: (thingId: string) => void
  /** Dónde ha quedado lo que se arrastraba. */
  onMoveThing?: (thingId: string, to: Spot) => Promise<unknown>
  /** Qué número lleva cada tramo cuyo nombre no cabe con el dibujo entero. */
  onNumbers?: (numbers: Map<string, number>) => void
}) {
  const scene = useMemo(() => sceneOf(plan, floorId, { below }), [plan, floorId, below])
  /** Lo que se está arrastrando, sobre qué plano: en cuanto llega otro (ya guardado), deja de valer. */
  const [drag, setDrag] = useState<{ id: string; to: Point; snap: number; plan: Plan } | null>(null)
  const dragging = drag?.plan === plan ? drag : null
  const shownPlan = useMemo(() => (dragging ? dropThing(plan, dragging.id, floorId, dragging.to, dragging.snap) : plan), [plan, floorId, dragging])
  const things = useMemo(() => (looks ? thingsOf(shownPlan, floorId) : []), [looks, shownPlan, floorId])
  /** Los nombres de las estancias esquivan los muebles donde estaban: mientras se arrastra uno, no bailan. */
  const settled = useMemo(() => (looks ? thingsOf(plan, floorId) : []), [looks, plan, floorId])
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
    const dimsOf = (s: Shape) => roomDims(plan.shapes.filter((x) => roomKey(x) === roomKey(s)))
    return new Map((scene?.labels ?? []).map((l) => [l.id, { name: nameOf(byId.get(l.id)!), dims: dimsOf(byId.get(l.id)!) }]))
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

  /** Px por milímetro, tal como se ve ahora. */
  const px = (fit.width * view.scale) / natural.width
  const held = things.find((t) => t.id === pickedThing)
  const dragOf = (from: Point, by: Point) => ({ id: pickedThing!, to: { x: from.x + by.x / px, y: from.y + by.y / px }, snap: Math.min(MAGNET.max, Math.max(MAGNET.min, MAGNET.px / px)), plan })
  const gestures = useGestures(stage, view, setView, natural, !!zoomable, {
    onTap: (p) => {
      if (!scene) return
      const x = scene.frame.x + (p.x - view.x + (fit.width * view.scale) / 2) / px
      const y = scene.frame.y + (p.y - view.y + (fit.height * view.scale) / 2) / px
      const thing = onPickThing && thingAt(things, x, y, { mark: REACH.mark / px, thing: REACH.thing / px })
      if (thing) return onPickThing(thing)
      const id = shapeAt(scene, x, y)
      if (id) onPick?.(id)
    },
    grab: () => (held && onMoveThing ? { x: held.x, y: held.y } : null),
    onDrag: (from, by) => setDrag(dragOf(from, by)),
    onDrop: (from, by) => {
      const last = dragOf(from, by)
      const next = dropThing(plan, last.id, floorId, last.to, last.snap)
      const t = next.things.find((x) => x.id === last.id)
      // Sin moverse de su sitio no hay nada que guardar. Si falla, vuelve a donde estaba.
      if (next === plan || !t || !isPut(t)) return setDrag(null)
      setDrag(last)
      void onMoveThing!(t.id, { shapeId: t.shapeId, x: t.x, y: t.y }).catch(() => setDrag(null))
    },
    onDragCancel: () => setDrag(null),
  })

  if (!scene) return null
  const { frame } = scene
  const width = fit.width * view.scale
  const height = fit.height * view.scale
  const shown = styles(view.scale)
  const pct = (n: number, of: number) => `${(n / of) * 100}%`
  const place = (r: { x: number; y: number; width: number; depth: number }) => ({ left: pct(r.x - frame.x, frame.width), top: pct(r.y - frame.y, frame.depth), width: pct(r.width, frame.width), height: pct(r.depth, frame.depth) })
  // Una marca mide lo mismo de cerca que de lejos: a esta escala, esto.
  const mark = MARK_BOX / px
  const boxes = settled.map((t) => (t.width === null ? { x: t.x - mark / 2, y: t.y - mark / 2, width: mark, depth: mark } : t.box))
  /** El nombre de una estancia, apartado de los muebles si puede. */
  const spotOf = (l: PlanScene['labels'][number], style: string, t: { name: string; dims: string }) => {
    const text =
      style === 'number'
        ? { width: 2 * measure.line.name, height: 2 * measure.line.name }
        : { width: Math.max(measure.name(t.name), style === 'full' ? measure.dims(t.dims) : 0), height: measure.line.name + (style === 'full' ? measure.line.dims : 0) }
    return labelSpot(l, { width: (text.width + 2 * LABEL_PAD) / px, depth: text.height / px }, boxes)
  }
  /** En qué estancia caería si no es la suya: se enciende mientras se arrastra. */
  const target = dragging && shownPlan.things.find((t) => t.id === dragging.id)?.shapeId
  const lit = target && target !== plan.things.find((t) => t.id === dragging.id)?.shapeId ? target : (picked ?? null)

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
            <Drawing scene={scene} picked={lit} />
            {things.length > 0 && <Things frame={frame} things={things} picked={pickedThing ?? null} />}
            {scene.labels.map((l) => {
              const style = shown.get(l.id)!
              const t = texts.get(l.id)!
              const spot = spotOf(l, style, t)
              return (
                <span
                  key={l.id}
                  className={`plan-label plan-label--${l.kind}${lit === l.id ? ' plan-label--picked' : ''}${spot.over ? ' plan-label--over' : ''}`}
                  style={place({ x: spot.x - l.width / 2, y: spot.y - l.depth / 2, width: l.width, depth: l.depth })}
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
            {looks && things.map((t) => {
              const thing = shownPlan.things.find((x) => x.id === t.id)!
              const state = t.id === pickedThing ? ' is-picked' : ''
              if (t.width === null)
                return (
                  <span key={t.id} className={`plan-mark${state}`} style={{ left: pct(t.x - frame.x, frame.width), top: pct(t.y - frame.y, frame.depth) }}>
                    <Icon name={looks.iconOf(thing)} size="s" />
                  </span>
                )
              const name = looks.nameOf(thing)
              if (measure.dims(name) > t.box.width * px - 2 * LABEL_PAD || measure.line.dims > t.box.depth * px - LABEL_PAD) return null
              return (
                <span key={t.id} className={`plan-thing-name${state}`} style={place(t.box)}>
                  <span>{name}</span>
                </span>
              )
            })}
            {held && onMoveThing && (
              <span
                className="plan-grip"
                style={{ left: pct(held.x - frame.x, frame.width), top: pct(held.y - frame.y, frame.depth), width: Math.max(GRIP, held.box.width * px), height: Math.max(GRIP, held.box.depth * px) }}
              />
            )}
          </div>
        )}
      </div>
      {panel}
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

const Drawing = memo(function Drawing({ scene, picked }: { scene: PlanScene; picked: string | null }) {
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
})

/** Los muebles. Las marcas van aparte, en HTML: miden lo mismo de cerca que de lejos. */
const Things = memo(function Things({ frame, things, picked }: { frame: PlanScene['frame']; things: SceneThing[]; picked: string | null }) {
  return (
    <svg className="plan-drawing" viewBox={`${frame.x} ${frame.y} ${frame.width} ${frame.depth}`} aria-hidden>
      {things.map((t) => t.width !== null && <Thing key={t.id} thing={t} picked={t.id === picked} />)}
    </svg>
  )
})

function Thing({ thing: { type, x, y, width, depth, rotation }, picked }: { thing: SceneThing; picked: boolean }) {
  const marks = useMemo(() => drawThing(type, width!, depth!), [type, width, depth])
  return (
    <g className={`plan-thing${type === 'rug' ? ' plan-thing--rug' : ''}${picked ? ' plan-thing--picked' : ''}`} transform={`translate(${x} ${y}) rotate(${rotation}) translate(${-width! / 2} ${-depth! / 2})`}>
      {marks.map((m, i) => (
        <Stroke key={i} mark={m} />
      ))}
      {picked && <rect className="plan-thing__ring" x={0} y={0} width={width!} height={depth!} />}
    </g>
  )
}

function Stroke({ mark }: { mark: Mark }) {
  if (mark.as === 'line') return <line x1={mark.x1} y1={mark.y1} x2={mark.x2} y2={mark.y2} />
  const cls = mark.solid ? 'plan-thing__body' : undefined
  if (mark.as === 'ellipse') return <ellipse className={cls} cx={mark.cx} cy={mark.cy} rx={mark.rx} ry={mark.ry} />
  return <rect className={cls} x={mark.x} y={mark.y} width={mark.width} height={mark.height} rx={mark.rx} />
}

type Point = { x: number; y: number }

interface Gestures {
  onTap: (p: Point) => void
  /** Desde dónde se arrastra lo elegido (su centro, en mm), o null si no hay nada que arrastrar. */
  grab: () => Point | null
  /** `by`, lo que se ha movido el dedo, en px. */
  onDrag: (from: Point, by: Point) => void
  /** Donde se levanta el dedo, que puede ir por delante del último movimiento. */
  onDrop: (from: Point, by: Point) => void
  onDragCancel: () => void
}

function useGestures(stage: React.RefObject<HTMLDivElement | null>, view: View, setView: (v: View) => void, natural: Size, zoomable: boolean, on: Gestures) {
  const fingers = useRef(new Map<number, Point>())
  const start = useRef<{ at: Point; moved: boolean; grabbed: Point | null }>({ at: { x: 0, y: 0 }, moved: true, grabbed: null })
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
      const second = fingers.current.size > 1
      // Con el segundo dedo se deja de arrastrar: dos dedos siempre acercan.
      if (start.current.grabbed && second) on.onDragCancel()
      const grabbed = !second && (e.target as Element).classList.contains('plan-grip') ? on.grab() : null
      start.current = { at: p, moved: second, grabbed }
      if (grabbed || (zoomable && (fingers.current.size > 1 || latest.current.scale > 1))) e.currentTarget.setPointerCapture(e.pointerId)
    },
    onPointerMove(e: React.PointerEvent) {
      const was = fingers.current.get(e.pointerId)
      if (!was) return
      const now = at(e)
      const before = [...fingers.current.values()]
      fingers.current.set(e.pointerId, now)
      if (Math.hypot(now.x - start.current.at.x, now.y - start.current.at.y) > SLOP) start.current.moved = true
      if (start.current.grabbed) {
        if (start.current.moved) on.onDrag(start.current.grabbed, { x: now.x - start.current.at.x, y: now.y - start.current.at.y })
        return
      }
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
      fingers.current.delete(e.pointerId)
      const { grabbed, moved, at: from } = start.current
      const now = at(e)
      if (grabbed && moved) on.onDrop(grabbed, { x: now.x - from.x, y: now.y - from.y })
      start.current.grabbed = null
    },
    // Con el clic y no al levantar el dedo: en Android el clic llega después, y cerraría la hoja recién abierta.
    onClick(e: React.MouseEvent) {
      if (!start.current.moved) on.onTap(at(e))
    },
    onPointerCancel(e: React.PointerEvent) {
      fingers.current.delete(e.pointerId)
      if (start.current.grabbed) on.onDragCancel()
      start.current = { ...start.current, moved: true, grabbed: null }
    },
  }
}
