import { useEffect, useState } from 'react'
import { countLabel, displayName } from '../../../core/format'
import { Button, IconButton, ListItem, SegmentedButton } from '../../../core/ui/components'
import { ChoiceSheet, FieldSheet } from '../../../core/ui/editSheets'
import { SelectField, TextField } from '../../../core/ui/fields'
import { iconFor } from '../../../core/ui/icons'
import { useRecoverable } from '../../../core/ui/recover'
import { Sheet } from '../../../core/ui/Sheet'
import { Icon } from '../../../core/ui/symbols/Icon'
import { normalizeText } from '../../../core/util'
import { roomsOf } from './geometry'
import { MeterField, SourceField } from './planFields'
import { PlanStage } from './PlanStage'
import type { useThingActions } from './thingActions'
import { centerOf, changeThing, nudgeThing, thingsIn } from './thingGeometry'
import { ThingSize } from './ThingPanel'
import { kindOf, OTHER, THING_KINDS } from './things'
import { isPlaced, isPut, isSized, LIMITS, roomKey, type Plan, type PlanThing, type Shape, type Source } from './types'
import { centimeters, metersInput, readMeters } from './units'
import type { PlanData } from './usePlan'
import { itemIcon, roomIconOf } from './view'
import { elsewhere, type Elsewhere } from './whereabouts'

type Actions = ReturnType<typeof useThingActions>

/* ─────────── Mover con flechas ─────────── */

export function MoveThingSheet(props: { open: boolean; onClose: () => void; data: PlanData; thingId: string | null; actions: Actions; onRoom: () => void }) {
  const { view, close, finish } = useRecoverable(props)
  const { open, data, thingId, actions } = view
  /** Cómo va quedando. */
  const [moved, setMoved] = useState<Plan | null>(null)
  const [stuck, setStuck] = useState(false)
  const [step, setStep] = useState<'50' | '500'>('50')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!props.open) return
    setMoved(null)
    setStuck(false)
  }, [props.open, props.thingId])

  const was = data.plan.things.find((t) => t.id === thingId)
  const plan = moved ?? data.plan
  const now = plan.things.find((t) => t.id === thingId)
  const room = plan.shapes.find((s) => s.id === now?.shapeId)
  const [from, to] = was && now ? [centerOf(data.plan, was), centerOf(plan, now)] : [null, null]
  if (!was || !now || !room || !from || !to) return null

  const name = data.looks.nameOf(was)
  const by = { x: Math.round(to.x - from.x), y: Math.round(to.y - from.y) }
  const far = [by.x && `${centimeters(Math.abs(by.x))} cm a la ${by.x > 0 ? 'derecha' : 'izquierda'}`, by.y && `${centimeters(Math.abs(by.y))} cm hacia ${by.y > 0 ? 'abajo' : 'arriba'}`].filter(Boolean)
  const go = (x: number, y: number) => {
    const next = nudgeThing(plan, now.id, x * Number(step), y * Number(step))
    setStuck(next === plan)
    setMoved(next)
  }
  async function save() {
    if (!isPut(now!)) return
    setBusy(true)
    try {
      await actions.place(now.id, { shapeId: now.shapeId, x: now.x, y: now.y })
      finish()
    } catch {
      // El aviso ya lo da la escritura.
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet
      open={open}
      onClose={() => !busy && close(!!far.length, () => setMoved(moved))}
      title={`Mover ${name}`}
      footer={
        <div className="add-sheet__actions">
          <Button variant="text" className="edit-sheet__remove" disabled={busy} onClick={props.onRoom}>
            A otra estancia
          </Button>
          <Button disabled={!far.length || busy} onClick={() => void save()}>
            Guardar
          </Button>
        </div>
      }
    >
      <div className="form">
        <PlanStage plan={plan} floorId={room.floorId} nameOf={data.nameOf} looks={data.looks} pickedThing={now.id} label={`${name} en ${data.nameOf(room)}`} small />
        <p className="section-note" aria-live="polite">
          {[far.join(' y '), stuck && 'Por ahí no cabe más'].filter(Boolean).join('. ') || 'Con las flechas, sin salir de su estancia.'}
        </p>
        <div className="plan-arrows">
          <IconButton className="plan-arrows__top" variant="tonal" icon="arrow_upward" label="Arriba" onClick={() => go(0, -1)} />
          <IconButton className="plan-arrows__left" variant="tonal" icon="arrow_back" label="Izquierda" onClick={() => go(-1, 0)} />
          <IconButton className="plan-arrows__right" variant="tonal" icon="arrow_forward" label="Derecha" onClick={() => go(1, 0)} />
          <IconButton className="plan-arrows__bottom" variant="tonal" icon="arrow_downward" label="Abajo" onClick={() => go(0, 1)} />
        </div>
        <SegmentedButton
          label="Cada toque"
          value={step}
          onChange={setStep}
          options={[
            { value: '50', label: 'De 5 en 5 cm' },
            { value: '500', label: 'De 50 en 50 cm' },
          ]}
        />
      </div>
    </Sheet>
  )
}

/** En qué estancia se pone: las colocadas, de todas las plantas. */
export function ThingRoomSheet({ open, onClose, data, title, shapeId, onPick }: { open: boolean; onClose: () => void; data: PlanData; title: string; /** Donde está ahora. */ shapeId: string | null; onPick: (shapeId: string) => void }) {
  const { plan, nameOf, locations } = data
  const own = plan.shapes.find((s) => s.id === shapeId)
  const rooms = plan.floors.flatMap((f) => roomsOf(plan.shapes, f.id).flatMap((r) => r.shapes.filter(isPlaced).slice(0, 1)))
  return (
    <ChoiceSheet
      open={open}
      onClose={onClose}
      title={title}
      choices={rooms.map((s) => ({ value: s.id, label: nameOf(s), icon: roomIconOf(s, locations), supporting: plan.floors.length > 1 ? plan.floors.find((f) => f.id === s.floorId)!.name : undefined }))}
      current={rooms.find((s) => own && roomKey(s) === roomKey(own))?.id ?? null}
      onPick={(id) => {
        if (id) onPick(id)
      }}
    />
  )
}

/** El plano dice una habitación y la ficha otra: se elige cuál vale. */
export function WhereSheet({ open, onClose, data, thing, actions, onSee }: { open: boolean; onClose: () => void; data: PlanData; thing: PlanThing | null; actions: Actions; onSee: (thingId: string, shapeId: string) => void }) {
  const { plan } = data
  const shape = plan.shapes.find((s) => s.id === thing?.shapeId)
  const other = thing && shape && elsewhere(data, thing.itemId, shape)
  // Al decidir deja de haber diferencia: la hoja se va con lo que decía.
  const [last, setLast] = useState<{ thing: PlanThing; shape: Shape; other: Elsewhere } | null>(null)
  if (other && (last?.thing !== thing || last.other.item !== other.item)) setLast({ thing, shape, other })
  if (!last) return null
  const { from, to, item } = last.other
  const target = from && plan.shapes.find((s) => s.locationId === from.id && isPlaced(s))
  const pick = (then: () => Promise<unknown>) => {
    onClose()
    void then().catch(() => {})
  }
  return (
    <Sheet open={open} onClose={onClose} title={`Dónde está ${displayName(item.name, item.createdAt)}`}>
      <ul className="sheet-list">
        <ListItem leading={iconFor(to.icon, 'door_front')} headline={`En ${to.name}`} supporting="Como en el plano. Cambia su ficha" onClick={() => pick(() => actions.locate(last.other))} />
        {from && (
          <ListItem
            leading={iconFor(from.icon, 'door_front')}
            headline={`En ${from.name}`}
            supporting={target ? 'Como en su ficha. La lleva allí en el plano' : 'Como en su ficha. Esa habitación no está en el plano, así que la quita de él'}
            onClick={() => pick(() => (target ? actions.send(last.thing.id, target.id) : actions.remove(last.thing.id)))}
          />
        )}
        <ListItem leading="square_foot" leadingTone="neutral" headline="Verla en el plano" onClick={() => onSee(last.thing.id, last.shape.id)} />
      </ul>
    </Sheet>
  )
}

/* ─────────── Medidas ─────────── */

const kindChoices = THING_KINDS.map((k) => ({ value: k.id, label: k.name, icon: k.icon, supporting: `${metersInput(k.width)} × ${metersInput(k.depth)} m` }))

/** Sin tamaño, primero se dice qué es y se pone lo que suele medir. Con él, sus medidas. */
export function ThingSizeSheet(props: { open: boolean; onClose: () => void; data: PlanData; thingId: string | null; actions: Actions }) {
  const thing = props.data.plan.things.find((t) => t.id === props.thingId)
  const { looks } = props.data
  const [asking, setAsking] = useState(false)
  // Lo que se ve al abrir es lo que se queda hasta cerrar: al darle tamaño no salta a la otra hoja.
  const [seen, setSeen] = useState(props.open)
  if (seen !== props.open) {
    setSeen(props.open)
    if (props.open) setAsking(!!thing && !isSized(thing))
  }
  if (!thing) return null
  return (
    <>
      <ChoiceSheet
        open={props.open && asking}
        onClose={props.onClose}
        title={`Qué es ${looks.nameOf(thing)}`}
        choices={kindChoices}
        current={null}
        onPick={async (type) => {
          const k = kindOf(type!)
          await props.actions
            .change((p) => changeThing(p, thing.id, { type: k.id, width: k.width, depth: k.depth, sizeSource: 'assumed' }), `${looks.nameOf(thing)}, con la medida de costumbre`)
            .catch(() => {})
        }}
      />
      <MeasuresSheet {...props} open={props.open && !asking} />
    </>
  )
}

interface Draft {
  type: string
  label: string
  width: string
  depth: string
  source: Source
}

function MeasuresSheet(props: { open: boolean; onClose: () => void; data: PlanData; thingId: string | null; actions: Actions }) {
  const { view, close, finish } = useRecoverable(props)
  const { open, data, thingId, actions } = view
  const thing = data.plan.things.find((t) => t.id === thingId)
  const start = (t: PlanThing | undefined): Draft => ({
    type: t ? kindOf(t.type).id : OTHER,
    label: t?.label ?? '',
    width: t && isSized(t) ? metersInput(t.width) : '',
    depth: t && isSized(t) ? metersInput(t.depth) : '',
    source: t?.sizeSource ?? 'assumed',
  })
  const [draft, setDraft] = useState<Draft>(() => start(thing))
  const [errors, setErrors] = useState<Partial<Record<'width' | 'depth' | 'label', string>>>({})
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!props.open) return
    setDraft(start(props.data.plan.things.find((t) => t.id === props.thingId)))
    setErrors({})
    // eslint-disable-next-line react-hooks/exhaustive-deps -- lo escrito no se pisa si el plano cambia por detrás
  }, [props.open, props.thingId])

  if (!thing) return null
  const name = data.looks.nameOf(thing)
  const dirty = JSON.stringify(draft) !== JSON.stringify(start(thing))
  /** Lo que se escribe ya no es lo de costumbre. */
  const write = (patch: Partial<Draft>) => {
    setDraft({ ...draft, source: draft.source === 'assumed' ? 'measured' : draft.source, ...patch })
    setErrors({})
  }
  const pickType = (type: string) => {
    const [was, now] = [kindOf(draft.type), kindOf(type)]
    // Si nadie ha tocado las medidas, van con el tipo.
    const usual = draft.width === metersInput(was.width) && draft.depth === metersInput(was.depth) && draft.source === 'assumed'
    setDraft({ ...draft, type, ...(usual && { width: metersInput(now.width), depth: metersInput(now.depth) }) })
  }

  async function save(patch: Parameters<typeof changeThing>[2], done: string) {
    setBusy(true)
    try {
      await actions.change((p) => changeThing(p, thing!.id, patch), done)
      finish()
    } catch {
      // El aviso ya lo da la escritura.
    } finally {
      setBusy(false)
    }
  }
  function submit() {
    const [w, d] = [readMeters(draft.width, LIMITS.thing), readMeters(draft.depth, LIMITS.thing)]
    const long = draft.label.trim().length > LIMITS.name
    if ('error' in w || 'error' in d || long)
      return setErrors({ width: 'error' in w ? w.error : undefined, depth: 'error' in d ? d.error : undefined, label: long ? `Hasta ${LIMITS.name} letras` : undefined })
    void save({ type: draft.type, label: thing!.itemId ? thing!.label : draft.label.trim() || null, width: w.mm, depth: d.mm, sizeSource: draft.source }, `${name}, con sus medidas`)
  }

  return (
    <Sheet
      open={open}
      onClose={() => !busy && close(dirty, () => setDraft(draft))}
      title={`Medidas de ${name}`}
      footer={
        <div className="add-sheet__actions">
          {thing.itemId && (
            <Button variant="text" className="edit-sheet__remove" disabled={busy} onClick={() => void save({ width: null, depth: null, sizeSource: 'assumed' }, `${name}, como una marca`)}>
              Dejar solo la marca
            </Button>
          )}
          <Button disabled={busy} onClick={submit}>
            Guardar
          </Button>
        </div>
      }
    >
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        <SelectField label="Qué es" value={draft.type} options={kindChoices} onChange={(e) => pickType(e.target.value)} />
        {!thing.itemId && <TextField label="Nombre" value={draft.label} error={errors.label} supporting={`Vacío, «${kindOf(draft.type).name}»`} onChange={(e) => setDraft({ ...draft, label: e.target.value })} />}
        <div className="plan-pair">
          <MeterField label="Ancho" value={draft.width} error={errors.width} onChange={(width) => write({ width })} />
          <MeterField label="Fondo" value={draft.depth} error={errors.depth} onChange={(depth) => write({ depth })} />
        </div>
        <SourceField value={draft.source} onChange={(source) => setDraft({ ...draft, source })} />
        <button type="submit" hidden />
      </form>
    </Sheet>
  )
}

/* ─────────── Añadir ─────────── */

/** Lo que se enseña al buscar, como mucho. */
const FOUND = 30

/** «Añadir aquí»: una cosa que ya está guardada o un mueble del catálogo. */
export function AddThingSheet({ open, onClose, data, shape, actions, onAdded }: { open: boolean; onClose: () => void; data: PlanData; shape: Shape | null; actions: Actions; onAdded: (thingId: string) => void }) {
  const { plan, items, categories, locations, nameOf } = data
  const [from, setFrom] = useState<'mine' | 'new' | null>(null)
  const [query, setQuery] = useState('')
  const [naming, setNaming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [seen, setSeen] = useState(open)
  if (seen !== open) {
    setSeen(open)
    if (open) {
      setFrom(null)
      setQuery('')
    }
  }
  if (!shape) return null

  const icons = new Map(categories.map((c) => [c.id, iconFor(c.icon)]))
  // En un tramo por colocar no se ve, así que cuenta como que falta; en este mismo, no.
  const at = (t: PlanThing) => plan.shapes.find((s) => s.id === t.shapeId && (isPlaced(s) || s.id === shape.id))
  const roomOf = new Map(plan.things.flatMap((t) => (t.itemId && at(t) ? [[t.itemId, at(t)!] as const] : [])))
  const here = items.filter((i) => shape.locationId && i.locationId === shape.locationId && !roomOf.has(i.id))
  const words = normalizeText(query).split(/\s+/).filter(Boolean)
  const text = (i: (typeof items)[number]) => normalizeText([displayName(i.name, i.createdAt), i.brand, i.model].filter(Boolean).join(' '))
  const found = items.filter((i) => {
    const at = roomOf.get(i.id)
    return !(at && roomKey(at) === roomKey(shape)) && words.every((w) => text(i).includes(w))
  })
  const list = words.length ? found.slice(0, FOUND) : here
  const tab = from ?? (here.length ? 'mine' : 'new')

  async function add(input: Parameters<Actions['add']>[1]) {
    if (busy) return
    setBusy(true)
    try {
      const id = await actions.add(shape!.id, input)
      onClose()
      onAdded(id)
    } finally {
      setBusy(false)
    }
  }
  const addKind = (type: string, label: string | null = null) => {
    const k = kindOf(type)
    return add({ type: k.id, label, width: k.width, depth: k.depth, sizeSource: 'assumed' })
  }

  return (
    <>
      <Sheet open={open} onClose={onClose} title={`Añadir en ${nameOf(shape)}`}>
        <SegmentedButton
          label="Qué se añade"
          value={tab}
          onChange={setFrom}
          options={[
            { value: 'mine', label: 'Algo que ya tienes' },
            { value: 'new', label: 'Un mueble' },
          ]}
        />
        {tab === 'mine' ? (
          <>
            <div className="search-bar search-bar--in-sheet plan-search">
              <Icon name="search" size="l" />
              <label htmlFor="plan-thing-search" className="sr-only">
                Buscar entre todas tus cosas
              </label>
              <input id="plan-thing-search" type="search" placeholder="Busca entre todas tus cosas…" value={query} onChange={(e) => setQuery(e.target.value)} />
            </div>
            <p className="section-note" aria-live="polite">
              {words.length ? (found.length ? countLabel(found.length, 'cosa', 'cosas') : 'No encuentro nada con ese nombre.') : here.length ? 'Lo de esta habitación que no está en el plano.' : 'De esta habitación no falta nada por poner. Busca entre las demás.'}
            </p>
            <ul className="sheet-list">
              {list.map((i) => (
                <ListItem
                  key={i.id}
                  leading={itemIcon(i, icons)}
                  headline={displayName(i.name, i.createdAt)}
                  supporting={words.length ? [locations.find((l) => l.id === i.locationId)?.name ?? 'Sin habitación', roomOf.get(i.id) && 'ya en el plano'].filter(Boolean).join(' · ') : [i.brand, i.model].filter(Boolean).join(' ') || undefined}
                  onClick={() => void add({ itemId: i.id }).catch(() => {})}
                />
              ))}
            </ul>
          </>
        ) : (
          <ul className="sheet-list">
            {kindChoices.map((k) => (
              <ListItem key={k.value} leading={k.icon} headline={k.label} supporting={k.supporting} onClick={() => (k.value === OTHER ? setNaming(true) : void addKind(k.value).catch(() => {}))} />
            ))}
          </ul>
        )}
      </Sheet>
      <FieldSheet
        open={naming}
        onClose={() => setNaming(false)}
        title="Qué mueble es"
        fields={[{ key: 'name', label: 'Nombre', supporting: 'Por ejemplo, «Baúl»' }]}
        initial={{ name: '' }}
        validate={(v): Record<string, string> => (!v.name.trim() ? { name: 'Escribe qué es' } : v.name.trim().length > LIMITS.name ? { name: `Hasta ${LIMITS.name} letras` } : {})}
        onSave={(v) => addKind(OTHER, v.name.trim())}
      />
    </>
  )
}

/** Lo que hay puesto en una estancia: lo mismo que se toca en el dibujo. */
export function RoomThingsSheet({ open, onClose, data, shape, onPick }: { open: boolean; onClose: () => void; data: PlanData; shape: Shape | null; onPick: (thingId: string) => void }) {
  if (!shape) return null
  return (
    <Sheet open={open} onClose={onClose} title={`En ${data.nameOf(shape)}`}>
      <ul className="sheet-list">
        {thingsIn(data.plan, shape).map((t) => (
          <ListItem key={t.id} leading={data.looks.iconOf(t)} headline={data.looks.nameOf(t)} supporting={<ThingSize thing={t} />} onClick={() => onPick(t.id)} />
        ))}
      </ul>
    </Sheet>
  )
}
