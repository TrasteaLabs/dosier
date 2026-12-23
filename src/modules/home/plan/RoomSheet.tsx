import { useState } from 'react'
import { useNavigate } from 'react-router'
import { countLabel } from '../../../core/format'
import { useDbMutation } from '../../../core/services'
import { Button, Chip, ListItem } from '../../../core/ui/components'
import { ChoiceSheet, FieldSheet } from '../../../core/ui/editSheets'
import { iconFor, roomIcon } from '../../../core/ui/icons'
import { Sheet } from '../../../core/ui/Sheet'
import { useSnackbar } from '../../../core/ui/Snackbar'
import { createLocation } from '../../inventory/repo'
import type { Measure } from './CorrectSheet'
import { floorBelow, placedOn, roomsOf, underOf } from './geometry'
import { openingTitle } from './issues'
import { deleteShape, renameRoom, restoreShape, undoChange, updateShape, type PlanChange, type RoomChoice } from './repo'
import { isPlaced, LIMITS, roomKey, type Shape } from './types'
import { marked } from './units'
import { thingsIn } from './thingGeometry'
import type { PlanData } from './usePlan'
import { isOrphan } from './view'
import { openingsAround } from './walls'

/** Lo que se puede hacer con una estancia del plano. Con dos tramos, primero se elige cuál. */
export function RoomSheet({
  open,
  onClose,
  data,
  shapeId,
  onPick,
  onPlace,
  onMove,
  onPiece,
  onAddThing,
  onThings,
  onCorrect,
  onOpening,
}: {
  open: boolean
  onClose: () => void
  data: PlanData
  shapeId: string | null
  onPick: (shapeId: string) => void
  onPlace: (shapeId: string) => void
  onMove: (shapeId: string) => void
  onPiece: (shapeId: string) => void
  onAddThing: () => void
  onThings: () => void
  onCorrect: (measure: Measure) => void
  onOpening: (o: { shapeId: string; openingId: string | null }) => void
}) {
  const { plan, locations, nameOf, counts } = data
  const navigate = useNavigate()
  const snackbar = useSnackbar()
  const [sub, setSub] = useState<'who' | 'label' | 'over' | null>(null)

  const rename = useDbMutation(({ db }, p: { id: string; room: Exclude<RoomChoice, { pieceOf: string }> }) => renameRoom(db, p.id, p.room))
  const create = useDbMutation(({ db }, n: string) => createLocation(db, 'home', n, roomIcon(n)))
  const undo = useDbMutation(({ db }, c: PlanChange) => undoChange(db, c), 'No se pudo deshacer')
  const setOver = useDbMutation(({ db }, p: { id: string; over: Pick<Shape, 'overShapeId' | 'overX' | 'overY'> }) => updateShape(db, p.id, p.over))
  const remove = useDbMutation(({ db }, id: string) => deleteShape(db, id))
  const restore = useDbMutation(({ db }, id: string) => restoreShape(db, id), 'No se pudo deshacer')

  const shape = plan.shapes.find((s) => s.id === shapeId)
  if (!shape) return null
  const name = nameOf(shape)
  const pieces = plan.shapes.filter((s) => roomKey(s) === roomKey(shape))
  const piece = pieces.length > 1 ? `, tramo ${pieces.indexOf(shape) + 1}` : ''
  const orphan = isOrphan(shape, locations)
  const placed = isPlaced(shape)
  const things = counts.get(shape.locationId) ?? 0
  const drawn = thingsIn(plan, shape).length

  const floor = plan.floors.find((f) => f.id === shape.floorId)
  const below = floor && floorBelow(plan.floors, floor)
  const under = underOf(plan, shape)
  const beneath = below ? roomsOf(plan.shapes, below.id).flatMap((r) => r.shapes.map((s, i): [Shape, string] => [s, r.shapes.length > 1 ? `${nameOf(s)}, tramo ${i + 1}` : nameOf(s)])) : []

  const taken = new Set(plan.shapes.filter((s) => roomKey(s) !== roomKey(shape)).map((s) => s.locationId))
  const rooms = locations.filter((l) => l.kind !== 'whole_home' && !taken.has(l.id))
  const who = async (room: Exclude<RoomChoice, { pieceOf: string }>, done: string) => {
    const c = await rename.mutateAsync({ id: shape.id, room }).catch(() => null)
    if (c) snackbar(done, { label: 'Deshacer', onClick: () => undo.mutate(c) })
  }

  async function takeOut(s: Shape) {
    await remove.mutateAsync(s.id)
    onClose()
    snackbar(`${name}${piece}, fuera del plano`, { label: 'Deshacer', onClick: () => restore.mutate(s.id) })
  }

  return (
    <>
      <Sheet
        open={open}
        onClose={onClose}
        title={name}
        footer={
          <div className="add-sheet__actions">
            <Button variant="text" className="btn--text-danger edit-sheet__remove" disabled={remove.isPending} onClick={() => void takeOut(shape).catch(() => {})}>
              {piece ? 'Quitar este tramo' : 'Quitar del plano'}
            </Button>
            {!placed && <Button onClick={() => onPlace(shape.id)}>Colocar</Button>}
          </div>
        }
      >
        {pieces.length > 1 && (
          <div className="chip-row" role="group" aria-label="Tramo">
            {pieces.map((s, i) => (
              <Chip key={s.id} selected={s.id === shape.id} onClick={() => onPick(s.id)}>
                Tramo {i + 1}
              </Chip>
            ))}
          </div>
        )}
        {orphan && <p className="section-note">Su habitación se quitó en Ajustes. Di cuál es ahora o déjala solo en el plano.</p>}
        <ul className="sheet-list">
          {placed && <ListItem leading="chair" leadingTone="primary" headline="Añadir aquí" supporting="Un mueble o algo que ya tienes" onClick={onAddThing} />}
          {drawn > 0 && <ListItem leading="weekend" headline="Lo que hay en el plano" supporting={countLabel(drawn, 'mueble o cosa', 'muebles y cosas')} chevron onClick={onThings} />}
          <ListItem headline="Ancho" trailing={`${marked(shape.width, shape.widthSource)} m`} onClick={() => onCorrect('width')} />
          <ListItem headline="Fondo" trailing={`${marked(shape.depth, shape.depthSource)} m`} onClick={() => onCorrect('depth')} />
          <ListItem
            headline="Altura"
            supporting={shape.height === null ? 'La de su planta' : undefined}
            trailing={`${shape.height === null ? marked(floor!.height, floor!.heightSource) : marked(shape.height, shape.heightSource ?? 'assumed')} m`}
            onClick={() => onCorrect('height')}
          />
          {openingsAround(plan, shape.id).map(({ opening: o, otherId }) => (
            <ListItem
              key={o.id}
              leading={o.kind === 'window' ? 'window' : o.kind === 'door' ? 'door_front' : 'door_open'}
              headline={openingTitle(o.kind, otherId && nameOf(plan.shapes.find((s) => s.id === otherId)!))}
              trailing={`${marked(o.width, o.source)} m`}
              onClick={() => onOpening({ shapeId: o.shapeId, openingId: o.id })}
            />
          ))}
          <ListItem leading="add" leadingTone="primary" headline="Añadir puerta o ventana" onClick={() => onOpening({ shapeId: shape.id, openingId: null })} />
          {placed && <ListItem leading="open_with" headline="Mover unos centímetros" onClick={() => onMove(shape.id)} />}
          {placed && placedOn(plan.shapes, shape.floorId).length > 1 && <ListItem leading="square_foot" headline="Colocarla en otro sitio" onClick={() => onPlace(shape.id)} />}
          {shape.kind !== 'stairs' && <ListItem leading="add" headline="Añadir otro tramo" supporting="Si tiene forma de L" onClick={() => onPiece(shape.id)} />}
          {beneath.length > 0 && (
            <ListItem
              leading="layers"
              headline="Encima de"
              supporting={under ? (beneath.find(([s]) => s.id === under.id)?.[1] ?? nameOf(under)) : 'Sin decir. Sirve para que las dos plantas coincidan'}
              onClick={() => setSub('over')}
            />
          )}
          {shape.kind !== 'stairs' && (
            <ListItem leading="door_open" headline="Qué habitación es" supporting={orphan ? 'Ninguna' : shape.locationId ? name : 'Solo en el plano'} onClick={() => setSub('who')} />
          )}
          {!shape.locationId && <ListItem leading="edit" headline="Nombre en el plano" supporting={name} onClick={() => setSub('label')} />}
          {shape.locationId && !orphan && (
            <ListItem
              leading="package_2"
              headline="Ver lo que hay"
              supporting={things ? (things === 1 ? '1 cosa' : `${things} cosas`) : 'Nada todavía'}
              chevron
              onClick={() => navigate(`/hogar/estancia/${shape.locationId}`)}
            />
          )}
        </ul>
      </Sheet>
      <ChoiceSheet
        open={sub === 'who'}
        onClose={() => setSub(null)}
        title="Qué habitación es"
        choices={rooms.map((l) => ({ value: l.id, label: l.name, icon: iconFor(l.icon) }))}
        current={shape.locationId}
        noneLabel="Solo en el plano"
        onPick={(id) => (id ? who({ locationId: id }, 'Cambiada') : who({ label: orphan ? 'Estancia' : name }, 'Ya solo está en el plano'))}
        create={{
          label: 'Nueva…',
          field: 'Nombre de la habitación',
          onCreate: (n) => create.mutateAsync(n),
        }}
      />
      <ChoiceSheet
        open={sub === 'over'}
        onClose={() => setSub(null)}
        title="Encima de"
        choices={beneath.map(([s, label]) => ({ value: s.id, label }))}
        current={under?.id ?? null}
        noneLabel="Sin decir"
        onPick={async (over) => {
          const { overShapeId, overX, overY } = shape
          await setOver.mutateAsync({ id: shape.id, over: { overShapeId: over, overX: 0, overY: 0 } }).catch(() => {})
          snackbar('Cambiado', { label: 'Deshacer', onClick: () => setOver.mutate({ id: shape.id, over: { overShapeId, overX, overY } }) })
        }}
      />
      <FieldSheet
        open={sub === 'label'}
        onClose={() => setSub(null)}
        title="Nombre en el plano"
        fields={[{ key: 'name', label: 'Nombre' }]}
        initial={{ name: shape.label ?? '' }}
        validate={(v): Record<string, string> => (v.name.trim().length > LIMITS.name ? { name: `Hasta ${LIMITS.name} letras` } : {})}
        onSave={async (v) => void (await rename.mutateAsync({ id: shape.id, room: { label: v.name } }))}
      />
    </>
  )
}
