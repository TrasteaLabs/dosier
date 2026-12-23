import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router'
import { Chip, IconButton } from '../../../core/ui/components'
import { Icon } from '../../../core/ui/symbols/Icon'
import type { useThingActions } from './thingActions'
import { turnThing } from './thingGeometry'
import { isSized, type PlanThing } from './types'
import { marked, spoken } from './units'
import type { PlanData } from './usePlan'

/** «2,00 × 0,90 m», o que no tiene medida. */
export function ThingSize({ thing: t }: { thing: PlanThing }) {
  if (!isSized(t)) return <>Sin medida</>
  return (
    <>
      <span aria-hidden>{`${marked(t.width, t.sizeSource)} × ${marked(t.depth, t.sizeSource)} m`}</span>
      <span className="sr-only">{`Ancho ${spoken(t.width, t.sizeSource)}; fondo ${spoken(t.depth, t.sizeSource)}`}</span>
    </>
  )
}

/** Lo elegido en el dibujo y lo que se puede hacer con ello. No tapa nada: con esto a la vista se arrastra. */
export function ThingPanel({
  data,
  thing,
  focus,
  actions,
  onClose,
  onMove,
  onSize,
}: {
  data: PlanData
  thing: PlanThing
  /** Se eligió en una lista y no en el dibujo: el lector de pantalla viene aquí. */
  focus: boolean
  actions: ReturnType<typeof useThingActions>
  onClose: () => void
  onMove: () => void
  onSize: () => void
}) {
  const navigate = useNavigate()
  const panel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (focus) panel.current?.focus({ preventScroll: true })
    panel.current?.closest('.plan-stage')?.scrollIntoView?.({ block: 'nearest' })
  }, [thing.id, focus])

  const name = data.looks.nameOf(thing)
  const room = data.plan.shapes.find((s) => s.id === thing.shapeId)
  return (
    <div ref={panel} className="plan-panel" role="group" aria-label={name} tabIndex={-1}>
      <div className="plan-panel__head">
        <Icon name={data.looks.iconOf(thing)} size="l" />
        <span className="plan-panel__text">
          <strong>{name}</strong>
          <span>
            {room && `${data.nameOf(room)} · `}
            <ThingSize thing={thing} />
          </span>
        </span>
        <IconButton icon="close" label="Soltar" onClick={onClose} />
      </div>
      <div className="chip-row chip-row--wrap">
        {isSized(thing) && (
          <Chip icon="rotate_90_degrees_cw" onClick={() => void actions.change((p) => turnThing(p, thing.id), `${name}, con un cuarto de vuelta`).catch(() => {})}>
            Girar
          </Chip>
        )}
        <Chip icon="open_with" onClick={onMove}>
          Mover
        </Chip>
        <Chip icon="straighten" onClick={onSize}>
          {isSized(thing) ? 'Medidas' : 'Darle tamaño'}
        </Chip>
        {thing.itemId && (
          <Chip icon="package_2" onClick={() => navigate(`/cosa/${thing.itemId}`)}>
            Abrir
          </Chip>
        )}
        <Chip icon="close" onClick={() => void actions.remove(thing.id).catch(() => {})}>
          Quitar del plano
        </Chip>
      </div>
    </div>
  )
}
