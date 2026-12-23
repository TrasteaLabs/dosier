import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { countLabel } from '../../../core/format'
import { Chip, EmptyState, ListGroup, ListItem, SectionHeader, SkeletonRows } from '../../../core/ui/components'
import { Icon } from '../../../core/ui/symbols/Icon'
import { Page, TopAppBar } from '../../../core/ui/TopAppBar'
import { floorBelow, placedOn, roomsOf } from './geometry'
import { PlanStage } from './PlanStage'
import { isPlaced, type Shape } from './types'
import { usePlan, type PlanData } from './usePlan'
import { floorArea, loadPlanPrefs, roomIconOf, roomLine, roomSpoken, savePlanPrefs, type PlanPrefs } from './view'

/** «Plano de la casa»: el dibujo de cada planta y, debajo, la lista de sus estancias, que vale por sí sola. */
export function PlanScreen() {
  const data = usePlan()
  return (
    <>
      <TopAppBar title="Plano de la casa" back />
      {data ? (
        <PlanBody data={data} />
      ) : (
        <Page>
          <SkeletonRows />
        </Page>
      )}
    </>
  )
}

export function PlanBody({ data }: { data: PlanData }) {
  const { plan, locations, counts, nameOf } = data
  const [params] = useSearchParams()
  const wanted = params.get('estancia')
  const [prefs, setPrefsState] = useState<PlanPrefs>(() => {
    const p = loadPlanPrefs()
    const room = wanted && plan.shapes.find((s) => s.locationId === wanted)
    const level = room && plan.floors.find((f) => f.id === room.floorId)?.level
    return typeof level === 'number' ? { ...p, level } : p
  })
  const setPrefs = (p: Partial<PlanPrefs>) => {
    const next = { ...prefs, ...p }
    savePlanPrefs(next)
    setPrefsState(next)
  }
  const [picked, setPicked] = useState<string | null>(() => plan.shapes.find((s) => wanted && s.locationId === wanted)?.id ?? null)
  const [numbers, setNumbers] = useState<Map<string, number>>(new Map())

  const floor = plan.floors.find((f) => f.level === prefs.level) ?? plan.floors[0]
  const rooms = useMemo(() => (floor ? roomsOf(plan.shapes, floor.id) : []), [plan, floor])

  if (!floor)
    return (
      <Page withFab>
        <EmptyState icon="square_foot" title="Aquí irá el plano de tu casa">
          Mide el ancho y el fondo de cada estancia y ve juntándolas.
        </EmptyState>
      </Page>
    )

  const under = floorBelow(plan.floors, floor)
  const hasBelow = !!under && placedOn(plan.shapes, under.id).length > 0
  const placed = rooms.filter((r) => r.shapes.some(isPlaced))
  const row = ({ key, shapes }: { key: string; shapes: Shape[] }) => {
    const n = shapes.map((s) => numbers.get(s.id)).find((x) => x)
    const things = counts.get(shapes[0].locationId) ?? 0
    return (
      <ListItem
        key={key}
        leading={roomIconOf(shapes[0], locations)}
        headline={
          <span className="plan-row__name">
            {n && (
              <span className="plan-number" aria-hidden>
                {n}
              </span>
            )}
            {nameOf(shapes[0])}
          </span>
        }
        supporting={
          <>
            <span aria-hidden>{roomLine(shapes)}</span>
            <span className="sr-only">{roomSpoken(shapes)}</span>
            {shapes[0].locationId && things > 0 && ` · ${countLabel(things, 'cosa', 'cosas')}`}
          </>
        }
        onClick={() => setPicked(shapes[0].id)}
      />
    )
  }

  return (
    <Page withFab>
      <div className="chip-row" role="group" aria-label="Plantas">
        {plan.floors.map((f) => (
          <Chip key={f.id} selected={f.id === floor.id} onClick={() => setPrefs({ level: f.level })}>
            {f.name}
          </Chip>
        ))}
      </div>
      <PlanStage
        plan={plan}
        floorId={floor.id}
        nameOf={nameOf}
        label={`Dibujo de ${floor.name}, con ${countLabel(placed.length, 'estancia', 'estancias')}. Sus medidas están en la lista de abajo.`}
        picked={picked}
        below={prefs.below}
        zoomable
        tools={
          hasBelow && (
            <button type="button" className={`chip plan-stage__below${prefs.below ? ' chip--selected' : ''}`} aria-pressed={prefs.below} onClick={() => setPrefs({ below: !prefs.below })}>
              <Icon name="layers" size="s" filled={prefs.below} />
              La de abajo
            </button>
          )
        }
        onPick={setPicked}
        onNumbers={setNumbers}
      />
      <SectionHeader>Estancias</SectionHeader>
      <ListGroup label="Estancias">{rooms.map(row)}</ListGroup>
      <p className="section-note plan-area">
        Superficie interior de {floor.name.toLowerCase()}: <strong>{floorArea(plan, floor.id)}</strong>. Cuenta el suelo de cada estancia, sin muros, escaleras ni exteriores, así que no coincide con la de la escritura.
      </p>
    </Page>
  )
}
