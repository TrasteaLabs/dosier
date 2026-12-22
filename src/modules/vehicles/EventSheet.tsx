import { useEffect, useRef, useState } from 'react'
import { formatDate, formatDayMonth, formatInt, moneyInput, parseMoney } from '../../core/format'
import { useDbMutation, useDbQuery, useServices } from '../../core/services'
import { Button, ListItem } from '../../core/ui/components'
import { TextArea, TextField } from '../../core/ui/fields'
import { useRecoverable } from '../../core/ui/recover'
import { Sheet } from '../../core/ui/Sheet'
import { useSnackbar } from '../../core/ui/Snackbar'
import { Icon } from '../../core/ui/symbols/Icon'
import { todayIso } from '../../core/util'
import {
  addEvent,
  addItvPassed,
  EVENT_TYPES,
  eventTypeInfo,
  lastItvOn,
  nextItvDate,
  odometerConflict,
  updateEvent,
  type EventField,
  type EventInput,
  type EventType,
  type VehicleEvent,
} from './events'
import type { Vehicle } from './repo'

type Values = Record<'date' | 'title' | 'km' | 'cost' | 'place' | 'notes' | 'nextDate' | 'nextKm' | 'resolvedOn' | 'nextItv', string>

const EMPTY: Values = { date: '', title: '', km: '', cost: '', place: '', notes: '', nextDate: '', nextKm: '', resolvedOn: '', nextItv: '' }
const ALL_FIELDS: EventField[] = ['title', 'km', 'cost', 'place', 'next', 'notes']
const digits = (v: string) => v.replace(/\D/g, '')
const numOrNull = (v: string) => (digits(v) ? Number(digits(v)) : null)

function valuesOf(e: VehicleEvent): Values {
  return {
    date: e.date,
    title: e.title ?? '',
    km: e.km != null ? String(e.km) : '',
    cost: moneyInput(e.costCents),
    place: e.place ?? '',
    notes: e.notes ?? '',
    nextDate: e.nextDate ?? '',
    nextKm: e.nextKm != null ? String(e.nextKm) : '',
    resolvedOn: e.resolvedOn ?? '',
    nextItv: '',
  }
}

const TITLE_LABEL: Partial<Record<EventType, string>> = { fault: 'Qué le pasa', repair: 'Qué se ha arreglado' }

/**
 * «Apuntar» (encargo 003): primero el tipo y después lo justo para ese tipo (una lectura pide
 * los kilómetros; una revisión, kilómetros, coste y taller). Todo es opcional menos el tipo y la
 * fecha, que viene puesta a hoy; «Más datos» enseña el resto. Sirve también para corregir un apunte.
 */
export function EventSheet(props: {
  open: boolean
  onClose: () => void
  vehicle: Vehicle
  /** Apunte que se corrige (si no, uno nuevo). */
  event?: VehicleEvent | null
  /** Tipo ya elegido (p. ej. «Lectura de kilómetros» desde la tarjeta de los kilómetros). */
  initialType?: EventType
  places: string[]
  onSaved?: (id: string, type: EventType) => void
}) {
  const { view, close, finish } = useRecoverable(props)
  const { open, vehicle, event, initialType, places, onSaved } = view
  const { db } = useServices()
  const snackbar = useSnackbar()
  const [type, setType] = useState<EventType | null>(null)
  const [values, setValues] = useState<Values>(EMPTY)
  const [showAll, setShowAll] = useState(false)
  const [itvTouched, setItvTouched] = useState(false)
  const [errors, setErrors] = useState<Partial<Record<keyof Values, string>>>({})
  // La lectura que no cuadra se avisa una vez; si se vuelve a pulsar «Guardar» sin cambiarla, se guarda.
  const [warned, setWarned] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  /** Lo que había al abrirla, para saber si se ha escrito algo. */
  const started = useRef('')
  const editing = !!event
  const vehicleId = vehicle.item.id

  useEffect(() => {
    if (!props.open) return
    const start = { type: props.event?.type ?? props.initialType ?? null, values: props.event ? valuesOf(props.event) : { ...EMPTY, date: todayIso() } }
    started.current = JSON.stringify(start.values)
    setType(start.type)
    setValues(start.values)
    setShowAll(false)
    setItvTouched(false)
    setErrors({})
    setWarned(null)
  }, [props.open, props.event, props.initialType])

  // La próxima ITV se propone con la fecha de la que se acaba de pasar, y se puede cambiar. Si ya hay
  // apuntada una más reciente, esta es historia y la próxima no cambia; y nunca se propone adelantarla.
  const { data: lastItv } = useDbQuery(['vehicle-last-itv', vehicleId, event?.id], ({ db }) => lastItvOn(db, vehicleId, event?.id))
  const newerItv = type === 'itv' && lastItv && values.date && lastItv > values.date ? lastItv : null
  const fromPassed = type === 'itv' && values.date && !newerItv ? nextItvDate(vehicle.details, values.date) : ''
  // Al corregir la ITV que puso la próxima, se parte de la que había antes de ella: la suya puede ser justo el error.
  const wasItv = event?.type === 'itv'
  const own = wasItv && !!event.itvSet && event.itvSet === vehicle.details.nextItv
  const hadItv = own ? event.itvBefore : vehicle.details.nextItv
  const sameItv = wasItv && values.date === event.date
  const kept = sameItv || (!!fromPassed && !!hadItv && hadItv > fromPassed)
  const proposedItv = sameItv ? (vehicle.details.nextItv ?? '') : kept ? hadItv! : fromPassed
  const nextItv = itvTouched ? values.nextItv : proposedItv

  const set = (k: keyof Values) => (v: string) => {
    setValues((s) => ({ ...s, [k]: v }))
    if (k === 'km' || k === 'date') setWarned(null)
  }

  const save = useDbMutation(async ({ db }, p: { input: EventInput; nextItv: string | null }) => {
    if (editing) {
      await updateEvent(db, event!.id, p.input, p.nextItv)
      return event!.id
    }
    return p.input.type === 'itv' ? addItvPassed(db, vehicleId, p.input, p.nextItv) : addEvent(db, vehicleId, p.input)
  }, null)

  async function submit() {
    if (!type) return
    const next: Partial<Record<keyof Values, string>> = {}
    if (!values.date) next.date = 'Elige la fecha'
    if (values.cost.trim() && parseMoney(values.cost) === null) next.cost = 'Escribe un importe, por ejemplo 239,90'
    for (const k of ['km', 'nextKm'] as const) if (values[k].trim() && !/^[\d.\s]+$/.test(values[k].trim())) next[k] = 'Escribe solo cifras'
    if (type === 'odometer' && !digits(values.km)) next.km = 'Escribe los kilómetros'
    setErrors(next)
    if (Object.keys(next).length) return

    const km = numOrNull(values.km)
    if (km != null) {
      const key = `${values.date}|${km}`
      const c = warned === key ? null : await odometerConflict(db, vehicleId, values.date, km, event?.id)
      if (c) {
        setWarned(key)
        setErrors({
          km: `Son ${c.relation === 'less' ? 'menos' : 'más'} kilómetros que el ${formatDayMonth(c.date)}: ${formatInt(c.km)}. Si está bien, pulsa «Guardar» otra vez.`,
        })
        return
      }
    }

    const input: EventInput = {
      date: values.date,
      type,
      title: values.title,
      km,
      costCents: values.cost.trim() ? parseMoney(values.cost) : null,
      place: values.place,
      notes: values.notes,
      nextDate: values.nextDate || null,
      nextKm: numOrNull(values.nextKm),
      resolvedOn: type === 'fault' ? values.resolvedOn || null : null,
    }
    setBusy(true)
    try {
      const id = await save.mutateAsync({ input, nextItv: (!newerItv && (itvTouched || !sameItv) && nextItv) || null })
      finish()
      onSaved?.(id, type)
    } catch {
      snackbar('No se pudo guardar')
    } finally {
      setBusy(false)
    }
  }

  const info = type ? eventTypeInfo(type) : null
  const fields = showAll || editing ? ALL_FIELDS : (info?.fields ?? [])
  // Lo ya escrito se sigue viendo aunque se cambie a un tipo que no lo pide: lo que se guarda, se ve.
  const filled = (f: EventField) => (f === 'next' ? !!(values.nextDate || values.nextKm.trim()) : !!values[f].trim())
  const has = (f: EventField) => fields.includes(f) || filled(f)
  const hidden = info && !editing ? ALL_FIELDS.filter((f) => !has(f)) : []

  const choosing = !type
  const initialValues = started.current
  return (
    <Sheet
      open={open}
      onClose={() => {
        // Guardando no se cierra: si falla, lo escrito sigue ahí.
        if (busy) return
        close(JSON.stringify(values) !== started.current || type !== (event?.type ?? initialType ?? null), () => {
          setType(type)
          setValues(values)
          setShowAll(showAll)
          setItvTouched(itvTouched)
          started.current = initialValues
        })
      }}
      title={choosing ? 'Apuntar' : editing ? 'Corregir el apunte' : info!.label}
      footer={
        choosing ? undefined : (
          <div className="add-sheet__actions">
            <Button variant="filled" onClick={submit} disabled={busy}>
              Guardar
            </Button>
          </div>
        )
      }
    >
      {choosing ? (
        <ul className="sheet-list" aria-label="Qué apuntas">
          {EVENT_TYPES.map((t) => (
            <ListItem key={t.value} leading={t.icon} leadingTone="primary" headline={t.label} onClick={() => setType(t.value)} />
          ))}
        </ul>
      ) : (
        <form
          className="form"
          onSubmit={(e) => {
            e.preventDefault()
            void submit()
          }}
        >
          <button type="button" className="chip event-type-chip" onClick={() => setType(null)} aria-label={`${info!.label}. Cambiar el tipo`}>
            <Icon name={info!.icon} size="s" />
            {info!.label}
          </button>
          <TextField label="Fecha" type="date" value={values.date} error={errors.date} onChange={(e) => set('date')(e.target.value)} />
          {newerItv && (
            <p className="section-note">Ya hay una ITV más reciente, la del {formatDate(newerItv)}. {own ? 'La próxima será la suya.' : 'La próxima no cambia.'}</p>
          )}
          {has('title') && (
            <TextField label={TITLE_LABEL[type] ?? 'Qué se ha hecho'} value={values.title} onChange={(e) => set('title')(e.target.value)} />
          )}
          {has('km') && (
            <TextField label="Kilómetros" inputMode="numeric" suffix="km" value={values.km} error={errors.km} onChange={(e) => set('km')(e.target.value)} />
          )}
          {has('cost') && (
            <TextField label="Coste" inputMode="decimal" suffix="€" value={values.cost} error={errors.cost} onChange={(e) => set('cost')(e.target.value)} />
          )}
          {has('place') && (
            <TextField
              label={type === 'fuel' ? 'Gasolinera' : 'Taller o sitio'}
              value={values.place}
              suggestions={places}
              onChange={(e) => set('place')(e.target.value)}
            />
          )}
          {type === 'itv' && !newerItv && (
            <TextField
              label="Próxima ITV"
              type="date"
              value={nextItv}
              supporting={
                kept
                  ? 'Es la que ya tiene la ficha. Cámbiala si en la tarjeta pone otra.'
                  : 'La propone la app según la antigüedad del vehículo. Cámbiala si en la tarjeta pone otra.'
              }
              onChange={(e) => {
                setItvTouched(true)
                set('nextItv')(e.target.value)
              }}
            />
          )}
          {type === 'fault' && (editing || showAll || values.resolvedOn) && (
            <TextField
              label="Resuelta el"
              type="date"
              value={values.resolvedOn}
              supporting="Vacío mientras siga abierta"
              onChange={(e) => set('resolvedOn')(e.target.value)}
            />
          )}
          {has('next') && (
            <fieldset className="event-next">
              <legend className="event-next__legend">Lo siguiente</legend>
              <p className="section-note">Cuándo toca otra vez, por fecha o por kilómetros. Saldrá en lo que vence.</p>
              <TextField label="Fecha" type="date" value={values.nextDate} onChange={(e) => set('nextDate')(e.target.value)} />
              <TextField
                label="O a los"
                inputMode="numeric"
                suffix="km"
                value={values.nextKm}
                error={errors.nextKm}
                onChange={(e) => set('nextKm')(e.target.value)}
              />
            </fieldset>
          )}
          {has('notes') && <TextArea label="Notas" value={values.notes} onChange={(e) => set('notes')(e.target.value)} />}
          {!showAll && hidden.length > 0 && (
            <Button variant="text" icon="add" className="align-start" onClick={() => setShowAll(true)}>
              Más datos
            </Button>
          )}
          <button type="submit" hidden />
        </form>
      )}
    </Sheet>
  )
}
