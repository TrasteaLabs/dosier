import { useCallback, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { countLabel } from '../../../core/format'
import { Button, Chip, DataList, DataRow, EmptyState, ListGroup, ListItem, SectionHeader, SkeletonRows } from '../../../core/ui/components'
import { Sheet } from '../../../core/ui/Sheet'
import { Page, TopAppBar } from '../../../core/ui/TopAppBar'
import { roomsOf } from './geometry'
import { HouseStage } from './HouseStage'
import { modelOf, unplacedRooms } from './model3d'
import type { CreateHouseView } from './stage3d'
import { isPlaced, roomKey, type Shape, type Source } from './types'
import { marked } from './units'
import { usePlan, type PlanData } from './usePlan'
import { handToPlan, loadPlanPrefs, roomDims, roomIconOf, roomLine, roomSpoken, savePlanPrefs, type PlanPrefs } from './view'

const PLAN = '/hogar/plano'

/** «La casa en 3D»: la maqueta que sale del plano, para girarla. No guarda nada: una medida se corrige en el plano. */
export function HouseScreen() {
  const data = usePlan()
  return (
    <>
      <TopAppBar title="La casa en 3D" back />
      {data ? (
        <HouseBody data={data} />
      ) : (
        <Page>
          <SkeletonRows />
        </Page>
      )}
    </>
  )
}

export function HouseBody({ data, load }: { data: PlanData; load?: () => Promise<CreateHouseView> }) {
  const { plan, locations, nameOf } = data
  const navigate = useNavigate()
  const { state } = useLocation()
  /** Se vuelve al plano del que se vino: abrir otro encima obligaría a dar «atrás» dos veces. */
  const toPlan = () => void (state?.fromPlan ? navigate(-1) : navigate(PLAN, { replace: true }))
  const [prefs, setPrefsState] = useState<PlanPrefs>(() => loadPlanPrefs())
  const setPrefs = (p: Partial<PlanPrefs>) => {
    const next = { ...prefs, ...p }
    savePlanPrefs(next)
    setPrefsState(next)
  }
  const [picked, setPicked] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  const [numbers, setNumbers] = useState<Map<string, number>>(new Map())
  const [failed, setFailed] = useState(false)

  const several = plan.floors.length > 1
  const whole = several && prefs.whole
  const floor = plan.floors.find((f) => f.level === prefs.level) ?? plan.floors[0]
  const only = whole ? undefined : floor?.id
  const model = useMemo(() => (whole || only ? modelOf(plan, only) : null), [plan, whole, only])
  const names = useMemo(() => {
    const byId = new Map(plan.shapes.map((s) => [s.id, s]))
    const dimsOf = (key: string) => roomDims(plan.shapes.filter((s) => roomKey(s) === key))
    return new Map((model?.rooms ?? []).map((r) => [r.key, { name: nameOf(byId.get(r.spot.id)!), dims: dimsOf(r.key) }]))
  }, [plan, model, nameOf])
  const fail = useCallback(() => setFailed(true), [])

  if (!floor || !plan.shapes.some(isPlaced))
    return (
      <Page>
        <EmptyState icon="deployed_code" title="Aquí se levantará tu casa" action={<Button onClick={toPlan}>Ir al plano</Button>}>
          La maqueta sale del plano. Mide y coloca allí la primera estancia.
        </EmptyState>
      </Page>
    )

  const show = (id: string) => {
    setPicked(id)
    setOpen(true)
  }
  const view = (p: Partial<PlanPrefs>) => {
    setPrefs(p)
    setNumbers(new Map())
    setPicked(null)
  }
  const shown = plan.floors.filter((f) => model?.floors.some((m) => m.id === f.id)).sort((a, b) => b.level - a.level)
  const missing = unplacedRooms(plan, only)
  const roomsIn = (floorId: string) => roomsOf(plan.shapes, floorId).filter((r) => r.shapes.some(isPlaced))
  const summary = shown.map((f) => `${f.name}, con ${countLabel(roomsIn(f.id).length, 'estancia', 'estancias')}`).join('; ')

  return (
    <Page>
      <div className="chip-row" role="group" aria-label="Plantas">
        {several && (
          <Chip icon="layers" selected={whole} onClick={() => !whole && view({ whole: true })}>
            Toda la casa
          </Chip>
        )}
        {plan.floors.map((f) => {
          const selected = !whole && f.id === floor.id
          return (
            <Chip key={f.id} selected={selected} onClick={() => !selected && view({ level: f.level, whole: false })}>
              {f.name}
            </Chip>
          )
        })}
      </div>

      {failed ? (
        <EmptyState icon="deployed_code" title="Este móvil no puede enseñar el 3D" action={<Button onClick={toPlan}>Volver al plano</Button>}>
          El plano y sus medidas siguen como estaban.
        </EmptyState>
      ) : model ? (
        <HouseStage
          viewKey={only ?? 'whole'}
          model={model}
          names={names}
          label={`Maqueta de la casa. ${summary}. Sus medidas están en la lista de abajo.`}
          picked={picked}
          onPick={show}
          onNumbers={setNumbers}
          onFail={fail}
          load={load}
        />
      ) : (
        <EmptyState icon="deployed_code" title={`Nada colocado en ${floor.name.toLowerCase()}`}>
          Lo que coloques en el plano saldrá aquí.
        </EmptyState>
      )}

      {missing > 0 && (
        <ListGroup label="Por colocar">
          <ListItem
            leading="warning"
            leadingTone="warning"
            headline={missing === 1 ? 'Falta una estancia por colocar' : `Faltan ${missing} estancias por colocar`}
            supporting="Colócalas en el plano para verlas aquí"
            chevron
            onClick={toPlan}
          />
        </ListGroup>
      )}

      {shown.map((f) => (
        <div key={f.id}>
          <SectionHeader>{whole ? f.name : 'Estancias'}</SectionHeader>
          <ListGroup label={whole ? f.name : 'Estancias'}>
            {roomsIn(f.id).map(({ key, shapes }) => (
              <ListItem
                key={key}
                leading={roomIconOf(shapes[0], locations)}
                headline={
                  <span className="plan-row__name">
                    {numbers.has(key) && (
                      <span className="plan-number" aria-hidden>
                        {numbers.get(key)}
                      </span>
                    )}
                    {nameOf(shapes[0])}
                  </span>
                }
                supporting={
                  <>
                    <span aria-hidden>{roomLine(shapes)}</span>
                    <span className="sr-only">{roomSpoken(shapes)}</span>
                  </>
                }
                onClick={() => show(shapes.find(isPlaced)!.id)}
              />
            ))}
          </ListGroup>
        </div>
      ))}

      <FactsSheet
        open={open}
        onClose={() => {
          setOpen(false)
          setPicked(null)
        }}
        data={data}
        shapeId={picked}
        onPlan={(s) => {
          setPrefs({ level: plan.floors.find((f) => f.id === s.floorId)!.level })
          handToPlan(s.id)
          toPlan()
        }}
      />
    </Page>
  )
}

const FROM: Record<Source, string> = { measured: 'con metro', estimated: 'a ojo', assumed: 'de costumbre' }

/** Lo que mide una estancia y de dónde sale cada medida. Aquí solo se mira: se corrige en el plano. */
function FactsSheet({ open, onClose, data, shapeId, onPlan }: { open: boolean; onClose: () => void; data: PlanData; shapeId: string | null; onPlan: (s: Shape) => void }) {
  const { plan, nameOf } = data
  const shape = plan.shapes.find((s) => s.id === shapeId)
  const floor = plan.floors.find((f) => f.id === shape?.floorId)
  const parts = shape ? plan.shapes.filter((s) => roomKey(s) === roomKey(shape) && isPlaced(s)) : []
  const value = (mm: number, source: Source) => (
    <>
      <span className="house-fact">{marked(mm, source)} m</span>
      <span className="house-fact__from">{FROM[source]}</span>
    </>
  )
  return (
    <Sheet
      open={open && !!shape}
      onClose={onClose}
      title={shape ? nameOf(shape) : undefined}
      footer={
        shape && (
          <Button variant="tonal" icon="square_foot" onClick={() => onPlan(shape)}>
            Ver en el plano
          </Button>
        )
      }
    >
      {floor && (
        <DataList>
          {parts.flatMap((s, i) => {
            const of = parts.length > 1 ? `, tramo ${i + 1}` : ''
            return [
              <DataRow key={`${s.id}w`} label={`Ancho${of}`}>
                {value(s.width, s.widthSource)}
              </DataRow>,
              <DataRow key={`${s.id}d`} label={`Fondo${of}`}>
                {value(s.depth, s.depthSource)}
              </DataRow>,
              s.kind === 'outdoor' ? null : (
                <DataRow key={`${s.id}h`} label={`Altura${of}`}>
                  {s.height === null ? value(floor.height, floor.heightSource) : value(s.height, s.heightSource ?? 'assumed')}
                </DataRow>
              ),
            ]
          })}
        </DataList>
      )}
    </Sheet>
  )
}
