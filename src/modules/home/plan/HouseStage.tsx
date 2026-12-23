import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { IconButton } from '../../../core/ui/components'
import { tokenColor, watchTheme } from '../../../core/ui/cssColor'
import { reducedMotion, tokenMs } from '../../../core/ui/motion'
import type { Size } from '../../../core/ui/zoom'
import { cameraOf, clampOrbit, homeOrbit, isHidden, labelRoom, nearestFirst, nearestTurn, panBy, shapeUnder, sidesSeen, solidsSeen, turnBy, type Orbit } from './camera3d'
import { labelStyle } from './drawing'
import type { HouseModel, ModelRoom } from './model3d'
import { PALETTE_TOKENS, type CreateHouseView, type HouseView, type Palette } from './stage3d'
import { useTextMeasure } from './textMeasure'
import './plan.css'

/** Lo que tiembla un dedo al tocar. */
const SLOP = 10
const ZOOM_STEP = 1.4
const TURN_STEP = Math.PI / 6
/** Aire alrededor del nombre, en px. */
const LABEL_PAD = 6
/** Lo que ocupa un número, en renglones (`.plan-number`). */
const NUMBER_EM = 1.4
/** Si el sistema se lleva el dibujo y en este tiempo no lo devuelve, no va a volver. */
const LOST_WAIT = 4000

const loadView = async (): Promise<CreateHouseView> => (await import('./three/scene')).createHouseView

const palette = () => Object.fromEntries(Object.entries(PALETTE_TOKENS).map(([k, token]) => [k, tokenColor(token)])) as Palette

/**
 * La maqueta y sus controles. Quien la pinta (`three/`) se pide al abrirla; aquí van los gestos, la cámara y los rótulos,
 * que son HTML para que sigan la letra del sistema. Para el lector de pantalla es una imagen: lo que vale es la lista.
 */
export function HouseStage({
  viewKey,
  model,
  names,
  label,
  picked,
  onPick,
  onNumbers,
  onFail,
  load = loadView,
}: {
  /** Qué se enseña: al cambiar, la cámara vuelve a su sitio. */
  viewKey: string
  model: HouseModel
  /** El nombre y las medidas de cada estancia, por su clave. */
  names: Map<string, { name: string; dims: string }>
  label: string
  picked: string | null
  onPick: (shapeId: string) => void
  /** Las estancias que han salido con número porque su nombre no cabía. */
  onNumbers: (numbers: Map<string, number>) => void
  /** Este móvil no puede con ella. */
  onFail: () => void
  /** Para la demo y los tests. */
  load?: () => Promise<CreateHouseView>
}) {
  const host = useRef<HTMLDivElement>(null)
  const view = useRef<HouseView | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'lost'>('loading')
  const [size, setSize] = useState<Size>({ width: 0, height: 0 })
  const home = useMemo(() => homeOrbit(model.floors.length), [model.floors.length])
  const orbit = useRef<Orbit>(home)
  /** Los botones suman sobre a dónde se iba, no sobre por dónde se va. */
  const aim = useRef<Orbit | null>(null)
  const sides = useRef(0)
  const spin = useRef(0)
  const labels = useRef(new Map<string, HTMLSpanElement>())
  /** Lo primero que se ve sale ya en su sitio: las paredes solo se mueven al girar. */
  const fresh = useRef(true)
  const numbered = useRef(new Map<string, number>())
  const measure = useTextMeasure(host, true)

  const failed = useRef(onFail)
  const told = useRef(onNumbers)
  useLayoutEffect(() => {
    failed.current = onFail
    told.current = onNumbers
  })

  /* Traer a quien pinta, y soltarlo al salir (aunque se salga a mitad). */
  useEffect(() => {
    let gone = false
    let waiting = 0
    /** Con la app detrás, el sistema puede no devolverlo hasta que se vuelve: ese rato no cuenta. */
    const giveUp = () => {
      if (document.hidden) document.addEventListener('visibilitychange', wait, { once: true })
      else failed.current()
    }
    const wait = () => void (waiting = window.setTimeout(giveUp, LOST_WAIT))
    const stopWaiting = () => {
      window.clearTimeout(waiting)
      document.removeEventListener('visibilitychange', wait)
    }
    load().then(
      (create) => {
        if (gone) return
        try {
          view.current = create(host.current!, {
            onContext(lost) {
              stopWaiting()
              if (lost) wait()
              setState(lost ? 'lost' : 'ready')
            },
          })
        } catch (e) {
          console.error(e)
          return failed.current()
        }
        view.current.setColors(palette())
        setState('ready')
      },
      (e) => {
        console.error(e)
        if (!gone) failed.current()
      },
    )
    const unwatch = watchTheme(() => view.current?.setColors(palette()))
    return () => {
      gone = true
      stopWaiting()
      unwatch()
      view.current?.dispose()
      view.current = null
    }
  }, [load])

  useLayoutEffect(() => {
    const el = host.current!
    const read = () => setSize((s) => (s.width === el.clientWidth && s.height === el.clientHeight ? s : { width: el.clientWidth, height: el.clientHeight }))
    read()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(read)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const solids = useRef<{ model: HouseModel; sides: number; list: ReturnType<typeof solidsSeen> } | null>(null)
  const seen = useCallback(() => {
    if (solids.current?.model !== model || solids.current.sides !== sides.current) solids.current = { model, sides: sides.current, list: solidsSeen(model, sides.current) }
    return solids.current.list
  }, [model])
  const camera = useCallback(() => cameraOf(model.bounds, home, orbit.current, size), [model, home, size])

  /** Pone la cámara y los rótulos donde toca. No pasa por React: se llama en cada movimiento del dedo. */
  const refresh = useCallback(() => {
    if (!view.current || !size.width || !size.height) return
    const cam = camera()
    sides.current = sidesSeen(orbit.current.turn, sides.current)
    view.current.setSides(sides.current, fresh.current || reducedMotion() ? 0 : tokenMs('--dur'))
    fresh.current = false
    view.current.setCamera(cam)
    let more = false
    const taken: { x: number; y: number; width: number; height: number }[] = []
    for (const room of nearestFirst(cam, model.rooms)) {
      const el = labels.current.get(room.key)
      const text = names.get(room.key)
      if (!el || !text) continue
      const at = labelRoom(cam, room, measure.line.name)
      const show = !!at && at.x > 0 && at.x < size.width && at.y > 0 && at.y < size.height
      el.hidden = true
      if (!show) continue
      const [name, dims] = [measure.name(text.name), measure.dims(text.dims)]
      let style = labelStyle({ width: at.width - LABEL_PAD, height: at.height }, { name, dims }, measure.line)
      const box = () => {
        const { line } = measure
        const width = style === 'number' ? NUMBER_EM * line.name : style === 'full' ? Math.max(name, dims) : name
        return { x: at.x, y: at.y, width, height: style === 'full' ? line.name + line.dims : style === 'name' ? line.name : NUMBER_EM * line.name }
      }
      const clashes = () => taken.some((o) => Math.abs(o.x - box().x) * 2 < o.width + box().width && Math.abs(o.y - box().y) * 2 < o.height + box().height)
      if (clashes()) style = 'number'
      // Mirar si algo la tapa es lo que más cuesta: al final, y solo de las que caben.
      if (clashes() || isHidden(seen(), cam, room)) continue
      el.hidden = false
      taken.push(box())
      if (style === 'number' && !numbered.current.has(room.key)) {
        numbered.current.set(room.key, model.rooms.indexOf(room) + 1)
        more = true
      }
      el.dataset.style = style
      el.style.transform = `translate(${at.x}px, ${at.y}px) translate(-50%, -50%)`
    }
    if (more) told.current(new Map(numbered.current))
  }, [camera, measure, model, names, seen, size])

  // La planta cambia, o se corrige una medida: la misma vista, sobre la casa nueva.
  useEffect(() => {
    if (state !== 'ready') return
    view.current?.setModel(model)
    fresh.current = true
  }, [state, model])
  useEffect(() => {
    numbered.current = new Map()
    orbit.current = home
    aim.current = null
    cancelAnimationFrame(spin.current)
  }, [viewKey, home])
  useEffect(() => {
    if (state === 'ready') refresh()
  }, [state, refresh])
  useEffect(() => {
    if (state !== 'ready') return
    const room = model.rooms.find((r) => picked && r.shapeIds.includes(picked))
    view.current?.setPicked(room?.shapeIds ?? [])
  }, [state, model, picked])
  useEffect(() => () => cancelAnimationFrame(spin.current), [])

  /** Si la pantalla cambia de tamaño a mitad de un giro, el giro sigue en el tamaño nuevo. */
  const latest = useRef(refresh)
  useLayoutEffect(() => {
    latest.current = refresh
  })
  const move = (next: Orbit) => {
    orbit.current = clampOrbit(next, model.bounds)
    latest.current()
  }
  /** Lleva la cámara hasta allí; sin animaciones, de golpe. */
  const goTo = (next: Orbit) => {
    cancelAnimationFrame(spin.current)
    const ms = reducedMotion() ? 0 : tokenMs('--dur')
    const to = clampOrbit(next, model.bounds)
    if (!ms) return move(to)
    const from = orbit.current
    const start = performance.now()
    const step = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start) / ms))
      const k = 1 - (1 - t) ** 3
      const mix = (key: keyof Orbit) => from[key] + (to[key] - from[key]) * k
      move({ turn: mix('turn'), tilt: mix('tilt'), zoom: mix('zoom'), x: mix('x'), z: mix('z') })
      if (t < 1) spin.current = requestAnimationFrame(step)
    }
    spin.current = requestAnimationFrame(step)
  }
  const nudge = (change: (o: Orbit) => Orbit) => {
    aim.current = clampOrbit(change(aim.current ?? orbit.current), model.bounds)
    goTo(aim.current)
  }

  const gestures = useOrbitGestures({
    onStart: () => {
      cancelAnimationFrame(spin.current)
      aim.current = null
    },
    onTurn: (dx, dy) => move(turnBy(orbit.current, dx, dy, size)),
    onPinch: (dx, dy, k) => move(panBy({ ...orbit.current, zoom: orbit.current.zoom * k }, camera(), dx, dy)),
    onTap: (x, y) => {
      if (state !== 'ready' || !size.width) return
      const id = shapeUnder(seen(), camera(), { x, y })
      if (id) onPick(id)
    },
  })

  return (
    <div className="plan-stage">
      <div ref={host} className="house-view" role="img" aria-label={label} aria-busy={state !== 'ready'} {...gestures}>
        <div className="house-view__labels" aria-hidden hidden={state !== 'ready'}>
          {model.rooms.map((room: ModelRoom, i) => (
            <span
              key={room.key}
              ref={(el) => {
                if (el) labels.current.set(room.key, el)
                else labels.current.delete(room.key)
              }}
              className="house-label"
              hidden
            >
              <span className="plan-number">{i + 1}</span>
              <span className="plan-label__name">{names.get(room.key)?.name}</span>
              <span className="plan-label__dims">{names.get(room.key)?.dims}</span>
            </span>
          ))}
        </div>
      </div>
      {state !== 'ready' && (
        <div className="house-view__wait" role="status">
          <span className="sr-only">{state === 'lost' ? 'Volviendo a dibujar' : 'Levantando la maqueta'}</span>
        </div>
      )}
      <div className="plan-stage__tools">
        <IconButton icon="rotate_left" label="Girar a la izquierda" disabled={state !== 'ready'} onClick={() => nudge((o) => ({ ...o, turn: o.turn - TURN_STEP }))} />
        <IconButton icon="rotate_right" label="Girar a la derecha" disabled={state !== 'ready'} onClick={() => nudge((o) => ({ ...o, turn: o.turn + TURN_STEP }))} />
        <IconButton icon="zoom_out" label="Alejar" disabled={state !== 'ready'} onClick={() => nudge((o) => ({ ...o, zoom: o.zoom / ZOOM_STEP }))} />
        <IconButton icon="zoom_in" label="Acercar" disabled={state !== 'ready'} onClick={() => nudge((o) => ({ ...o, zoom: o.zoom * ZOOM_STEP }))} />
        <IconButton icon="fit_screen" label="Centrar" disabled={state !== 'ready'} onClick={() => nudge((o) => ({ ...home, turn: nearestTurn(home.turn, o.turn) }))} />
      </div>
    </div>
  )
}

/** Un dedo gira; dos acercan y desplazan; un toque elige. */
function useOrbitGestures(on: {
  onStart: () => void
  onTurn: (dx: number, dy: number) => void
  onPinch: (dx: number, dy: number, k: number) => void
  onTap: (x: number, y: number) => void
}) {
  const fingers = useRef(new Map<number, { x: number; y: number }>())
  const start = useRef({ x: 0, y: 0, moved: true })
  const spread = ([a, b]: { x: number; y: number }[]) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, size: Math.hypot(a.x - b.x, a.y - b.y) || 1 })
  return {
    onPointerDown(e: ReactPointerEvent) {
      if (fingers.current.size === 2) return
      fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
      start.current = { x: e.clientX, y: e.clientY, moved: fingers.current.size > 1 }
      e.currentTarget.setPointerCapture?.(e.pointerId)
      on.onStart()
    },
    onPointerMove(e: ReactPointerEvent) {
      const was = fingers.current.get(e.pointerId)
      if (!was) return
      const now = { x: e.clientX, y: e.clientY }
      const before = [...fingers.current.values()]
      if (before.length === 1) {
        if (!start.current.moved && Math.hypot(now.x - start.current.x, now.y - start.current.y) <= SLOP) return
        start.current.moved = true
        fingers.current.set(e.pointerId, now)
        return on.onTurn(now.x - was.x, now.y - was.y)
      }
      fingers.current.set(e.pointerId, now)
      const [from, to] = [spread(before), spread([...fingers.current.values()])]
      on.onPinch(to.x - from.x, to.y - from.y, to.size / from.size)
    },
    onPointerUp(e: ReactPointerEvent) {
      fingers.current.delete(e.pointerId)
    },
    // Con el clic y no al levantar el dedo: en Android el clic llega después, y cerraría la hoja recién abierta.
    onClick(e: ReactMouseEvent) {
      if (start.current.moved) return
      const r = e.currentTarget.getBoundingClientRect()
      on.onTap(e.clientX - r.left, e.clientY - r.top)
    },
    onPointerCancel(e: ReactPointerEvent) {
      fingers.current.delete(e.pointerId)
      start.current.moved = true
    },
  }
}
