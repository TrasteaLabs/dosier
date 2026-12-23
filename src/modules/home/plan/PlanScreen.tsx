import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { countLabel } from '../../../core/format'
import { useDbMutation } from '../../../core/services'
import { Button, Chip, EmptyState, Fab, IconButton, ListGroup, ListItem, SectionHeader, SkeletonRows } from '../../../core/ui/components'
import { saveTextFile } from '../../../core/textFile'
import { todayIso } from '../../../core/util'
import { ChoiceSheet } from '../../../core/ui/editSheets'
import { useOpenFromLink } from '../../../core/ui/openFromLink'
import { Sheet } from '../../../core/ui/Sheet'
import { useSnackbar } from '../../../core/ui/Snackbar'
import { Icon } from '../../../core/ui/symbols/Icon'
import { Page, TopAppBar } from '../../../core/ui/TopAppBar'
import { CorrectSheet, type Measure } from './CorrectSheet'
import { canAdjustScale, flipPlan, floorBelow, placedOn, roomsOf, rotatePlan } from './geometry'
import { FloorSheet } from './FloorSheet'
import { issuesOf, MAX_ISSUES, unchecked, type Issue } from './issues'
import { MeasureSheet } from './MeasureSheet'
import { MoveSheet } from './MoveSheet'
import { OpeningSheet } from './OpeningSheet'
import { PlaceSheet } from './PlaceSheet'
import { PlanStage } from './PlanStage'
import { writePlanFile } from './planFile'
import { usePlanChange } from './planChange'
import { createFloor, levelName, recoverPrevious } from './repo'
import { RoomSheet } from './RoomSheet'
import { ScaleSheet } from './ScaleSheet'
import { useThingActions } from './thingActions'
import { ThingPanel, ThingSize } from './ThingPanel'
import { AddThingSheet, MoveThingSheet, RoomThingsSheet, ThingRoomSheet, ThingSizeSheet, WhereSheet } from './thingSheets'
import { isPlaced, roomKey, type Shape } from './types'
import { elsewhere } from './whereabouts'
import { marked } from './units'
import { usePlan, type PlanData } from './usePlan'
import { floorArea, handedToPlan, handToPlan, isOrphan, loadPlanPrefs, roomIconOf, roomLine, roomSpoken, savePlanPrefs, type PlanPrefs } from './view'

/** «Plano de la casa»: el dibujo de cada planta y, debajo, la lista de sus estancias, que vale por sí sola. */
export function PlanScreen() {
  const data = usePlan()
  const [menu, setMenu] = useState(false)
  return (
    <>
      <TopAppBar title="Plano de la casa" back actions={data ? <IconButton icon="more_horiz" label="Opciones del plano" onClick={() => setMenu(true)} /> : undefined} />
      {data ? (
        <PlanBody data={data} menu={menu} onMenuClose={() => setMenu(false)} />
      ) : (
        <Page>
          <SkeletonRows />
        </Page>
      )}
    </>
  )
}

type SheetKind = 'measure' | 'piece' | 'place' | 'move' | 'room' | 'floor' | 'newFloor' | 'correct' | 'opening' | 'unchecked' | 'scale' | 'addThing' | 'roomThings' | 'moveThing' | 'sizeThing' | 'thingRoom' | 'where'

export function PlanBody({ data, menu = false, onMenuClose = () => {} }: { data: PlanData; menu?: boolean; onMenuClose?: () => void }) {
  const { plan, locations, counts, nameOf, looks } = data
  const [params] = useSearchParams()
  // Se llega a una estancia por su habitación, por una cosa que hay en ella o, al volver de la maqueta, por su tramo.
  const [handed] = useState(handedToPlan)
  useEffect(() => handToPlan(null), [])
  const cosa = params.get('cosa')
  const wantedThing = handed ? undefined : plan.things.find((t) => cosa && t.itemId === cosa)
  const wanted = plan.shapes.find((s) => (handed || wantedThing?.shapeId ? s.id === (handed ?? wantedThing?.shapeId) : s.locationId && s.locationId === params.get('estancia')))
  const [prefs, setPrefsState] = useState<PlanPrefs>(() => {
    const p = loadPlanPrefs()
    const level = wanted && plan.floors.find((f) => f.id === wanted.floorId)?.level
    return { ...p, ...(typeof level === 'number' && { level }), ...(wantedThing && { things: true }) }
  })
  const setPrefs = (p: Partial<PlanPrefs>) => {
    const next = { ...prefs, ...p }
    savePlanPrefs(next)
    setPrefsState(next)
  }
  const [picked, setPicked] = useState<string | null>(wanted?.id ?? null)
  const [numbers, setNumbers] = useState<Map<string, number>>(new Map())
  /** Una hoja cada vez. Lo elegido (`picked`) se queda al cerrarla, y así sale con su contenido. */
  const [sheet, setSheet] = useState<SheetKind | null>(null)
  /** De dónde se vino: al cerrar una medida se vuelve a su estancia o a la lista de lo que falta. */
  const [back, setBack] = useState<SheetKind | null>(null)
  const [measure, setMeasure] = useState<Measure>('width')
  const [opening, setOpening] = useState<{ shapeId: string; openingId: string | null } | null>(null)
  const show = (kind: SheetKind, shapeId?: string, from: SheetKind | null = null) => {
    if (shapeId) setPicked(shapeId)
    setBack(from)
    setSheet(kind)
  }
  const closeOf = (kind: SheetKind) => () => {
    if (sheet !== kind) return
    setSheet(back)
    setBack(null)
  }

  /** El mueble o la cosa elegida, y si se eligió en una lista. */
  const [thing, setThing] = useState<{ id: string; listed: boolean } | null>(wantedThing ? { id: wantedThing.id, listed: true } : null)
  useOpenFromLink((what) => {
    if (what === 'anadir' && wanted && isPlaced(wanted)) show('addThing', wanted.id)
  })
  const actions = useThingActions(data)
  /** La enseña en el dibujo, elegida y lista para arrastrar. */
  const goToThing = (id: string, shapeId: string) => {
    const floorId = plan.shapes.find((s) => s.id === shapeId)?.floorId
    setPrefs({ things: true, level: plan.floors.find((f) => f.id === floorId)?.level ?? prefs.level })
    setThing({ id, listed: true })
    setBack(null)
    setSheet(null)
  }

  const change = usePlanChange()
  const navigate = useNavigate()
  const snackbar = useSnackbar()
  const recovering = useDbMutation(({ db }) => recoverPrevious(db), 'No se pudo recuperar')
  const addFloor = useDbMutation(({ db }, level: number) => createFloor(db, { name: '', level }))

  const floor = plan.floors.find((f) => f.level === prefs.level) ?? plan.floors[0]
  const rooms = useMemo(() => (floor ? roomsOf(plan.shapes, floor.id) : []), [plan, floor])

  const fromMenu = (then: () => void) => {
    onMenuClose()
    then()
  }
  const recover = () => {
    // Se cruzan: el de ahora pasa a ser el anterior, y repetirlo lo deshace.
    const swap = () => recovering.mutateAsync(undefined)
    void swap().then(
      () => snackbar('Plano anterior, recuperado', { label: 'Deshacer', onClick: () => void swap().catch(() => {}) }),
      () => {},
    )
  }
  async function saveFile() {
    const known = new Set(locations.map((l) => l.id))
    // Lo que se quedó sin habitación sale con un nombre que se pueda volver a traer.
    const text = writePlanFile(plan, (s) => (isOrphan(s, locations) ? 'Estancia' : nameOf(s)), (id) => known.has(id), looks.nameOf)
    try {
      if (await saveTextFile(`dosier-plano-${todayIso()}.json`, 'application/json', text)) snackbar('Plano guardado')
    } catch (e) {
      console.error(e)
      snackbar('No se pudo guardar el fichero')
    }
  }
  const menuSheet = (
    <Sheet open={menu} onClose={onMenuClose} title="El plano">
      <ul className="sheet-list">
        <ListItem leading="file_open" headline="Traer un fichero" supporting="Un plano hecho fuera o guardado antes" onClick={() => fromMenu(() => navigate('/hogar/plano/importar'))} />
        {plan.shapes.length > 0 && (
          <>
            <ListItem leading="download" headline="Guardar en un fichero" supporting="Con las estancias, los muebles y las cosas, sus nombres y sus medidas" onClick={() => fromMenu(() => void saveFile())} />
            <ListItem leading="flip" headline="Voltear" supporting="Si ha salido como en un espejo" onClick={() => fromMenu(() => void change(flipPlan, 'Volteado').catch(() => {}))} />
            <ListItem leading="rotate_90_degrees_cw" headline="Girar" supporting="Un cuarto de vuelta, todas las plantas" onClick={() => fromMenu(() => void change(rotatePlan, 'Girado').catch(() => {}))} />
          </>
        )}
        {canAdjustScale(plan) && <ListItem leading="straighten" headline="Ajustar la escala" supporting="Mide una pared y lo demás se reajusta" onClick={() => fromMenu(() => show('scale'))} />}
        {data.previous && <ListItem leading="history" headline="Recuperar el plano anterior" supporting="El de antes de traer el último fichero" onClick={() => fromMenu(recover)} />}
      </ul>
    </Sheet>
  )

  const measuring = (
    <MeasureSheet
      open={sheet === 'measure' || sheet === 'piece'}
      onClose={() => (sheet === 'measure' || sheet === 'piece') && setSheet(null)}
      data={data}
      floorId={floor?.id ?? null}
      pieceOf={sheet === 'piece' ? plan.shapes.find((s) => s.id === picked) : null}
      onPlace={(id) => show('place', id)}
    />
  )

  if (!floor)
    return (
      <Page>
        <EmptyState
          icon="square_foot"
          title="Aquí irá el plano de tu casa"
          action={
            <div className="plan-choose">
              <Button icon="straighten" onClick={() => show('measure')}>
                Medir la primera estancia
              </Button>
              <Button variant="text" icon="file_open" onClick={() => navigate('/hogar/plano/importar')}>
                Traer un fichero
              </Button>
              {data.previous && (
                <Button variant="text" icon="history" onClick={recover}>
                  Recuperar el plano anterior
                </Button>
              )}
            </div>
          }
        >
          Mide el ancho y el fondo de cada estancia y ve juntándolas.
        </EmptyState>
        {measuring}
        {menuSheet}
      </Page>
    )

  const under = floorBelow(plan.floors, floor)
  const hasBelow = !!under && placedOn(plan.shapes, under.id).length > 0
  const here = new Set(plan.shapes.filter((s) => s.floorId === floor.id && isPlaced(s)).map((s) => s.id))
  const hasThings = plan.things.some((t) => t.shapeId && here.has(t.shapeId))
  const chosen = plan.things.find((t) => t.id === thing?.id)
  const held = prefs.things && chosen?.shapeId && here.has(chosen.shapeId) ? chosen : undefined
  const waiting = plan.shapes.some(isPlaced) ? plan.things.filter((t) => !t.shapeId) : []
  const placed = rooms.filter((r) => r.shapes.some(isPlaced))
  const loose = rooms.flatMap((r) => r.shapes.filter((s) => !isPlaced(s)))
  const levels = plan.floors.map((f) => f.level)
  const [up, down] = [Math.max(...levels) + 1, Math.min(...levels) - 1]
  /** Las de en medio que falten (se quitó una, o el fichero no la traía). */
  const between = Array.from({ length: up - down - 1 }, (_, i) => up - 1 - i).filter((l) => !levels.includes(l))

  const found: Issue[] = [
    ...issuesOf(plan, nameOf, looks.nameOf),
    ...plan.shapes.filter((s) => isOrphan(s, locations)).map((s) => ({ key: `orphan:${s.id}`, floorId: s.floorId, shapeId: s.id, text: 'Una estancia se ha quedado sin habitación' })),
  ]
  for (const t of plan.things) {
    const s = plan.shapes.find((x) => x.id === t.shapeId)
    const other = s && isPlaced(s) && elsewhere(data, t.itemId, s)
    // Sin habitación en su ficha no hay contradicción.
    if (other && other.from) found.push({ key: `where:${t.id}`, floorId: s.floorId, shapeId: s.id, thingId: t.id, text: `${looks.nameOf(t)} está en ${other.to.name} en el plano y en ${other.from.name} en su ficha` })
  }
  const todo = unchecked(plan, floor.id, nameOf)

  const nameWithPiece = (s: Shape) => (placed.some((r) => r.key === roomKey(s)) ? `${nameOf(s)}, otro tramo` : nameOf(s))
  const measuresOf = (shapes: Shape[]) => (
    <>
      <span aria-hidden>{roomLine(shapes)}</span>
      <span className="sr-only">{roomSpoken(shapes)}</span>
    </>
  )

  /** Sin nada colocado en la planta no hay a qué pegarla: es la primera. */
  function place(s: Shape) {
    if (placed.length) return show('place', s.id)
    setSheet(null)
    void change((p) => ({ ...p, shapes: p.shapes.map((x) => (x.id === s.id ? { ...x, x: 0, y: 0 } : x)) }), `${nameOf(s)}, en su sitio`).catch(() => {})
  }

  return (
    <Page withFab>
      <div className="chip-row" role="group" aria-label="Plantas">
        {plan.floors.map((f) => (
          <Chip key={f.id} selected={f.id === floor.id} onClick={() => {
              setThing(null)
              setPrefs({ level: f.level })
            }}>
            {f.name}
          </Chip>
        ))}
        <Chip icon="add" onClick={() => show('newFloor')}>
          Nueva planta
        </Chip>
      </div>
      <PlanStage
        plan={plan}
        floorId={floor.id}
        nameOf={nameOf}
        label={`Dibujo de ${floor.name}, con ${countLabel(placed.length, 'estancia', 'estancias')}. Sus medidas están en la lista de abajo.`}
        picked={held ? null : picked}
        below={prefs.below}
        zoomable
        looks={prefs.things ? looks : undefined}
        tools={
          <>
            {hasBelow && (
              <button type="button" className={`chip plan-stage__below${prefs.below ? ' chip--selected' : ''}`} aria-pressed={prefs.below} onClick={() => setPrefs({ below: !prefs.below })}>
                <Icon name="layers" size="s" filled={prefs.below} />
                La de abajo
              </button>
            )}
            {hasThings && <IconButton icon="chair" label="Muebles y cosas" variant={prefs.things ? 'tonal' : 'standard'} aria-pressed={prefs.things} onClick={() => setPrefs({ things: !prefs.things })} />}
          </>
        }
        pickedThing={held?.id ?? null}
        // Con algo elegido, tocar fuera lo suelta y nada más.
        onPick={(id) => (held ? setThing(null) : show('room', id))}
        onPickThing={(id) => setThing({ id, listed: false })}
        onMoveThing={actions.place}
        panel={held && <ThingPanel data={data} thing={held} focus={thing!.listed} actions={actions} onClose={() => setThing(null)} onMove={() => show('moveThing')} onSize={() => show('sizeThing')} />}
        onNumbers={setNumbers}
      />
      {plan.shapes.some(isPlaced) && (
        <Button variant="tonal" icon="deployed_code" className="plan-to-3d" onClick={() => navigate('/hogar/plano/3d', { state: { fromPlan: true } })}>
          Ver en 3D
        </Button>
      )}
      {!rooms.length && (
        <EmptyState icon="square_foot" title={`Nada en ${floor.name.toLowerCase()} todavía`}>
          Empieza por la escalera, que es lo que la une con la otra planta.
        </EmptyState>
      )}
      {found.length > 0 && (
        <>
          <SectionHeader>Por revisar</SectionHeader>
          <ListGroup label="Por revisar">
            {found.slice(0, MAX_ISSUES).map((i) => (
              <ListItem
                key={i.key}
                leading="warning"
                leadingTone="warning"
                headline={i.text}
                supporting={plan.floors.length > 1 ? plan.floors.find((f) => f.id === i.floorId)!.name : undefined}
                onClick={() => {
                  if (i.thingId && i.key.startsWith('where:')) {
                    setThing({ id: i.thingId, listed: true })
                    return show('where')
                  }
                  if (i.thingId) return goToThing(i.thingId, i.shapeId)
                  setPrefs({ level: plan.floors.find((f) => f.id === i.floorId)!.level })
                  show('room', i.shapeId)
                }}
              />
            ))}
            {found.length > MAX_ISSUES && <ListItem headline="Y más" supporting="Saldrán al arreglar estos" />}
          </ListGroup>
        </>
      )}
      {loose.length + waiting.length > 0 && (
        <>
          <SectionHeader>Por colocar</SectionHeader>
          <ListGroup label="Por colocar">
            {loose.map((s) => (
              <ListItem
                key={s.id}
                leading={roomIconOf(s, locations)}
                leadingTone="primary"
                headline={nameWithPiece(s)}
                supporting={measuresOf([s])}
                trailing="Colocar"
                onClick={() => place(s)}
                action={<IconButton icon="more_horiz" label={`Opciones de ${nameWithPiece(s)}`} onClick={() => show('room', s.id)} />}
              />
            ))}
            {waiting.map((t) => (
              <ListItem
                key={t.id}
                leading={looks.iconOf(t)}
                leadingTone="primary"
                headline={looks.nameOf(t)}
                supporting={<ThingSize thing={t} />}
                trailing="Colocar"
                onClick={() => {
                  setThing({ id: t.id, listed: true })
                  show('thingRoom')
                }}
                action={<IconButton icon="close" label={`Quitar ${looks.nameOf(t)} del plano`} onClick={() => void actions.remove(t.id).catch(() => {})} />}
              />
            ))}
          </ListGroup>
        </>
      )}
      {placed.length > 0 && (
        <>
          <SectionHeader>Estancias</SectionHeader>
          <ListGroup label="Estancias">
            {placed.map(({ key, shapes }) => {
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
                      {measuresOf(shapes)}
                      {shapes[0].locationId && things > 0 && ` · ${countLabel(things, 'cosa', 'cosas')}`}
                    </>
                  }
                  onClick={() => show('room', shapes.find(isPlaced)!.id)}
                />
              )
            })}
          </ListGroup>
        </>
      )}
      <SectionHeader>La planta</SectionHeader>
      <ListGroup label="La planta">
        <ListItem leading="layers" headline={floor.name} supporting={`Techo a ${marked(floor.height, floor.heightSource)} m · Superficie interior ${floorArea(plan, floor.id)}`} onClick={() => show('floor')} />
        {todo.length > 0 && <ListItem leading="straighten" headline="Por comprobar" supporting={`${countLabel(todo.length, 'medida', 'medidas')} sin pasar por el metro`} onClick={() => show('unchecked')} />}
      </ListGroup>
      <p className="section-note plan-note">La superficie interior es el suelo de cada estancia, sin muros, escaleras ni exteriores, así que no coincide con la de la escritura.</p>

      {measuring}
      <PlaceSheet open={sheet === 'place'} onClose={closeOf('place')} data={data} shapeId={picked} />
      <MoveSheet open={sheet === 'move'} onClose={closeOf('move')} data={data} shapeId={picked} />
      <RoomSheet
        open={sheet === 'room'}
        onClose={closeOf('room')}
        data={data}
        shapeId={picked}
        onPick={setPicked}
        onPlace={(id) => place(plan.shapes.find((s) => s.id === id)!)}
        onMove={(id) => show('move', id)}
        onPiece={(id) => show('piece', id)}
        onAddThing={() => show('addThing', undefined, 'room')}
        onThings={() => show('roomThings', undefined, 'room')}
        onCorrect={(m) => {
          setMeasure(m)
          show('correct', undefined, 'room')
        }}
        onOpening={(o) => {
          setOpening(o)
          show('opening', undefined, 'room')
        }}
      />
      <AddThingSheet open={sheet === 'addThing'} onClose={closeOf('addThing')} data={data} shape={plan.shapes.find((s) => s.id === picked) ?? null} actions={actions} onAdded={(id) => goToThing(id, picked!)} />
      <RoomThingsSheet open={sheet === 'roomThings'} onClose={closeOf('roomThings')} data={data} shape={plan.shapes.find((s) => s.id === picked) ?? null} onPick={(id) => goToThing(id, picked!)} />
      <MoveThingSheet open={sheet === 'moveThing'} onClose={closeOf('moveThing')} data={data} thingId={thing?.id ?? null} actions={actions} onRoom={() => show('thingRoom')} />
      <ThingSizeSheet open={sheet === 'sizeThing'} onClose={closeOf('sizeThing')} data={data} thingId={thing?.id ?? null} actions={actions} />
      <ThingRoomSheet
        open={sheet === 'thingRoom'}
        onClose={closeOf('thingRoom')}
        data={data}
        title={chosen ? `Dónde está ${looks.nameOf(chosen)}` : 'Dónde está'}
        shapeId={chosen?.shapeId ?? null}
        onPick={(shapeId) =>
          void actions.send(thing!.id, shapeId).then(
            () => goToThing(thing!.id, shapeId),
            () => {},
          )
        }
      />
      <WhereSheet open={sheet === 'where'} onClose={closeOf('where')} data={data} thing={chosen ?? null} actions={actions} onSee={goToThing} />
      <CorrectSheet open={sheet === 'correct'} onClose={closeOf('correct')} data={data} shapeId={picked} measure={measure} />
      <OpeningSheet open={sheet === 'opening'} onClose={closeOf('opening')} data={data} shapeId={opening?.shapeId ?? null} openingId={opening?.openingId ?? null} />
      <Sheet open={sheet === 'unchecked'} onClose={closeOf('unchecked')} title={`Por comprobar en ${floor.name.toLowerCase()}`}>
        <p className="section-note">«≈» es a ojo o de un plano; «¿?», la de costumbre. Tócalas con el metro en la mano.</p>
        <ul className="sheet-list">
          {todo.map((t) => (
            <ListItem
              key={t.key}
              headline={t.text}
              trailing={`${t.value} m`}
              onClick={() => {
                const c = t.check
                if (c.kind === 'floor') return show('floor', undefined, 'unchecked')
                if (c.kind === 'opening') {
                  setOpening(c)
                  return show('opening', c.shapeId, 'unchecked')
                }
                setMeasure(c.axis)
                show('correct', c.shapeId, 'unchecked')
              }}
            />
          ))}
        </ul>
        {!todo.length && <p className="section-note">Todo comprobado.</p>}
      </Sheet>
      {menuSheet}
      <ScaleSheet open={sheet === 'scale'} onClose={closeOf('scale')} plan={plan} nameOf={nameOf} onApply={(fn) => change(fn, 'Escala ajustada').catch(() => {})} />
      <FloorSheet open={sheet === 'floor'} onClose={closeOf('floor')} floor={floor} />
      <ChoiceSheet
        open={sheet === 'newFloor'}
        onClose={closeOf('newFloor')}
        title="Nueva planta"
        choices={[
          { value: String(up), label: levelName(up), supporting: 'Encima de las demás', icon: 'arrow_upward' },
          ...between.map((l) => ({ value: String(l), label: levelName(l), supporting: 'Entre las que ya hay', icon: 'layers' as const })),
          { value: String(down), label: levelName(down), supporting: 'Debajo de las demás', icon: 'arrow_downward' },
        ]}
        current={null}
        onPick={async (v) => {
          const level = Number(v)
          await addFloor.mutateAsync(level).then(
            () => setPrefs({ level }),
            () => {},
          )
        }}
      />
      <Fab icon="add" label="Añadir estancia" onClick={() => show('measure')} />
    </Page>
  )
}
