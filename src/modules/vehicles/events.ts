import type { Db } from '../../core/db/types'
import type { UpcomingEntry } from '../../core/modules/types'
import type { IconName } from '../../core/ui/symbols/names'
import { formatInt } from '../../core/format'
import { dismissedDue } from '../../core/reminders'
import { addDays, addYears, daysBetween, newId, nowIso } from '../../core/util'
import { vehicleTitle, type VehicleDetails } from './repo'
import { historyYears, type InsuranceCost } from './yearCosts'

/**
 * Historial de un vehículo (encargo 003): lo que se le va haciendo y le va pasando, con sus
 * kilómetros, coste, taller y «lo siguiente». Cada lectura del cuentakilómetros es un apunte;
 * `veh_details.odometer_km` y `odometer_date` siguen siendo «la última lectura» y se ponen al
 * día solas (`syncOdometer`). Ver docs/decisiones/0016-historial-y-avisos-locales.md.
 */

export type EventType = 'service' | 'oil' | 'tyres' | 'brakes' | 'battery' | 'itv' | 'fault' | 'repair' | 'fuel' | 'odometer' | 'other'

/** Qué pide cada tipo al apuntarlo, además del tipo y la fecha (lo demás sigue a mano en «Más datos»). */
export type EventField = 'title' | 'km' | 'cost' | 'place' | 'next' | 'notes'

export interface EventTypeInfo {
  value: EventType
  label: string
  icon: IconName
  /** Campos que se enseñan de entrada. */
  fields: EventField[]
}

export const EVENT_TYPES: EventTypeInfo[] = [
  { value: 'service', label: 'Revisión', icon: 'build', fields: ['km', 'cost', 'place', 'next'] },
  { value: 'oil', label: 'Cambio de aceite', icon: 'oil_barrel', fields: ['km', 'cost', 'place', 'next'] },
  { value: 'tyres', label: 'Neumáticos', icon: 'tire_repair', fields: ['km', 'cost', 'place', 'next'] },
  { value: 'brakes', label: 'Frenos', icon: 'car_repair', fields: ['km', 'cost', 'place', 'next'] },
  { value: 'battery', label: 'Batería', icon: 'battery_charging_full', fields: ['cost', 'place', 'next'] },
  { value: 'itv', label: 'ITV pasada', icon: 'fact_check', fields: ['km', 'cost', 'place'] },
  { value: 'fault', label: 'Avería', icon: 'warning', fields: ['title', 'km', 'notes'] },
  { value: 'repair', label: 'Reparación', icon: 'handyman', fields: ['title', 'km', 'cost', 'place'] },
  { value: 'fuel', label: 'Repostaje', icon: 'local_gas_station', fields: ['km', 'cost'] },
  { value: 'odometer', label: 'Lectura de kilómetros', icon: 'speed', fields: ['km'] },
  { value: 'other', label: 'Otro', icon: 'more_horiz', fields: ['title', 'km', 'cost', 'place', 'notes'] },
]

const isEventType = (v: unknown): v is EventType => EVENT_TYPES.some((t) => t.value === v)
export const eventTypeInfo = (t: EventType): EventTypeInfo => EVENT_TYPES.find((x) => x.value === t) ?? EVENT_TYPES[EVENT_TYPES.length - 1]

export interface VehicleEvent {
  id: string
  vehicleId: string
  /** `YYYY-MM-DD` */
  date: string
  type: EventType
  title: string | null
  km: number | null
  costCents: number | null
  place: string | null
  notes: string | null
  nextDate: string | null
  nextKm: number | null
  /** Solo averías: null = abierta. */
  resolvedOn: string | null
  /** Solo ITV: la próxima que dejó en la ficha y la que había antes. */
  itvSet: string | null
  itvBefore: string | null
  createdAt: string
  updatedAt: string
}

export interface EventInput {
  date: string
  type: EventType
  title?: string | null
  km?: number | null
  costCents?: number | null
  place?: string | null
  notes?: string | null
  nextDate?: string | null
  nextKm?: number | null
  resolvedOn?: string | null
}

interface EventRow {
  id: string
  vehicle_id: string
  date: string
  type: string
  title: string | null
  km: number | null
  cost_cents: number | null
  place: string | null
  notes: string | null
  next_date: string | null
  next_km: number | null
  resolved_on: string | null
  itv_set: string | null
  itv_before: string | null
  created_at: string
  updated_at: string
}

const fromRow = (r: EventRow): VehicleEvent => ({
  id: r.id,
  vehicleId: r.vehicle_id,
  date: r.date,
  type: isEventType(r.type) ? r.type : 'other',
  title: r.title,
  km: r.km,
  costCents: r.cost_cents,
  place: r.place,
  notes: r.notes,
  nextDate: r.next_date,
  nextKm: r.next_km,
  resolvedOn: r.resolved_on,
  itvSet: r.itv_set,
  itvBefore: r.itv_before,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
})

const clean = (v: string | null | undefined) => (v?.trim() ? v.trim() : null)
const int = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? null : Math.round(v))

function params(input: EventInput) {
  if (!isEventType(input.type)) throw new Error(`Tipo de apunte desconocido: ${input.type}`)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) throw new Error('El apunte necesita una fecha')
  return [
    input.date,
    input.type,
    clean(input.title),
    int(input.km),
    int(input.costCents),
    clean(input.place),
    clean(input.notes),
    input.nextDate || null,
    int(input.nextKm),
    input.type === 'fault' ? input.resolvedOn || null : null,
  ]
}

export const eventRef = (id: string) => ({ module: 'vehicles', type: 'event', id })

/** Pone «la última lectura» de veh_details al día con el apunte más reciente que trae kilómetros. */
export async function syncOdometer(db: Db, vehicleId: string): Promise<void> {
  const [last] = await db.query<{ km: number; date: string }>(
    `SELECT km, date FROM veh_events WHERE vehicle_id = ? AND deleted_at IS NULL AND km IS NOT NULL
     ORDER BY date DESC, created_at DESC LIMIT 1`,
    [vehicleId],
  )
  await db.run('UPDATE veh_details SET odometer_km = ?, odometer_date = ?, updated_at = ? WHERE item_id = ?', [
    last?.km ?? null,
    last?.date ?? null,
    nowIso(),
    vehicleId,
  ])
}

export async function addEvent(db: Db, vehicleId: string, input: EventInput): Promise<string> {
  return db.transaction(async (tx) => {
    const id = newId()
    const now = nowIso()
    await tx.run(
      `INSERT INTO veh_events (id, vehicle_id, date, type, title, km, cost_cents, place, notes, next_date, next_km,
        resolved_on, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, vehicleId, ...params(input), now, now],
    )
    await syncOdometer(tx, vehicleId)
    return id
  })
}

export async function getEvent(db: Db, id: string): Promise<VehicleEvent | null> {
  const rows = await db.query<EventRow>('SELECT * FROM veh_events WHERE id = ? AND deleted_at IS NULL', [id])
  return rows[0] ? fromRow(rows[0]) : null
}

/**
 * Corrige un apunte. `nextItv`: si es una ITV y su fecha o su tipo han cambiado, la próxima que se ha visto y aceptado;
 * sin ella, la próxima solo cambia si la había puesto este apunte y ya no le toca.
 */
export async function updateEvent(db: Db, id: string, input: EventInput, nextItv: string | null = null): Promise<void> {
  await db.transaction(async (tx) => {
    const row = await getEvent(tx, id)
    if (!row) return
    const before = await nextItvOf(tx, row)
    await tx.run(
      `UPDATE veh_events SET date = ?, type = ?, title = ?, km = ?, cost_cents = ?, place = ?, notes = ?, next_date = ?,
        next_km = ?, resolved_on = ?, updated_at = ? WHERE id = ?`,
      [...params(input), nowIso(), id],
    )
    await syncOdometer(tx, row.vehicleId)
    const newest = await lastItvOn(tx, row.vehicleId, id)
    if (input.type === 'itv' && nextItv && !(newest && newest > input.date)) {
      const own = row.type === 'itv' && row.itvSet !== null && row.itvSet === before.now
      await tx.run('UPDATE veh_events SET itv_set = ?, itv_before = ? WHERE id = ?', [nextItv, own ? row.itvBefore : before.now, id])
      await setNextItv(tx, row.vehicleId, nextItv)
    } else {
      if (row.itvSet && input.date !== row.date && (input.type !== 'itv' || (newest && newest > input.date))) await moveItvSet(tx, row, input.date)
      await followItv(tx, { ...row, date: input.date }, before)
    }
  })
}

/** Borrado lógico. Devuelve la marca de borrado, para poder deshacerlo. */
export async function deleteEvent(db: Db, id: string): Promise<string | null> {
  return db.transaction(async (tx) => {
    const row = await getEvent(tx, id)
    if (!row) return null
    const before = await nextItvOf(tx, row)
    const now = nowIso()
    await tx.run('UPDATE veh_events SET deleted_at = ?, updated_at = ? WHERE id = ?', [now, now, id])
    await followItv(tx, row, before)
    await syncOdometer(tx, row.vehicleId)
    return now
  })
}

export async function restoreEvent(db: Db, id: string, deletedAt: string): Promise<void> {
  await db.transaction(async (tx) => {
    const [r] = await tx.query<EventRow>('SELECT * FROM veh_events WHERE id = ? AND deleted_at = ?', [id, deletedAt])
    if (!r) return
    const row = fromRow(r)
    const before = await nextItvOf(tx, row)
    await tx.run('UPDATE veh_events SET deleted_at = NULL, updated_at = ? WHERE id = ?', [nowIso(), id])
    await followItv(tx, row, before)
    await syncOdometer(tx, row.vehicleId)
  })
}

/** El historial de un vehículo, del más reciente al más antiguo. */
export async function listEvents(db: Db, vehicleId: string): Promise<VehicleEvent[]> {
  const rows = await db.query<EventRow>(
    'SELECT * FROM veh_events WHERE vehicle_id = ? AND deleted_at IS NULL ORDER BY date DESC, created_at DESC',
    [vehicleId],
  )
  return rows.map(fromRow)
}

/** El historial de todos los vehículos, para el buscador. */
export async function listAllEvents(db: Db): Promise<VehicleEvent[]> {
  return (await db.query<EventRow>('SELECT * FROM veh_events WHERE deleted_at IS NULL ORDER BY date DESC, created_at DESC')).map(fromRow)
}

/** Talleres y sitios ya usados (para proponerlos al escribir), del más usado al menos. */
export async function listPlaces(db: Db): Promise<string[]> {
  const rows = await db.query<{ place: string }>(
    `SELECT place FROM veh_events WHERE deleted_at IS NULL AND place IS NOT NULL GROUP BY place ORDER BY COUNT(*) DESC, MAX(date) DESC LIMIT 20`,
  )
  return rows.map((r) => r.place)
}

/** La última «ITV pasada» apuntada (sin contar `except`, la que se está corrigiendo), o null si no hay ninguna. */
export async function lastItvOn(db: Db, vehicleId: string, except = ''): Promise<string | null> {
  const [row] = await db.query<{ date: string | null }>(
    `SELECT MAX(date) AS date FROM veh_events WHERE vehicle_id = ? AND deleted_at IS NULL AND type = 'itv' AND id <> ?`,
    [vehicleId, except],
  )
  return row?.date ?? null
}

/** ITV que cuentan: apuntadas, sin borrar y que cambiaron la próxima de la ficha. */
const ITV_COUNTS = `type = 'itv' AND deleted_at IS NULL AND itv_set IS NOT NULL`

const setNextItv = (tx: Db, vehicleId: string, next: string | null) =>
  tx.run('UPDATE veh_details SET next_itv = ?, updated_at = ? WHERE item_id = ?', [next, nowIso(), vehicleId])

/**
 * La próxima ITV según los apuntes, vista desde `e`: la que puso una posterior, apuntada después; si no hay, la de `e` si cuenta; y si no
 * cuenta (borrada, ya es otra cosa, o hay una posterior que no dice cuál puso, como las de antes de la 0.7), la que había
 * antes de ella, saltando las que tampoco cuentan ya. Con la misma fecha y hora de alta decide `rowid`, el orden en que
 * entraron: el `id` es aleatorio.
 * `adopt`: la ITV que no contaba y pasa a contar (`laterEntered`).
 */
async function itvFromEvents(tx: Db, e: VehicleEvent): Promise<{ next: string | null; adopt?: { id: string; before: string | null } }> {
  const [later] = await tx.query<{ itv_set: string; after: number }>(
    `SELECT itv_set, (created_at, rowid) > (?, (SELECT rowid FROM veh_events WHERE id = ?)) AS after FROM veh_events WHERE vehicle_id = ? AND ${ITV_COUNTS} AND (date, created_at, rowid) > (?, ?, (SELECT rowid FROM veh_events WHERE id = ?))
     ORDER BY date DESC, created_at DESC, rowid DESC LIMIT 1`,
    [e.createdAt, e.id, e.vehicleId, e.date, e.createdAt, e.id],
  )
  // Si se apuntó antes que `e`, la que había antes de `e` ya la cuenta, y también lo que se pusiera a mano entre las dos.
  if (later?.after) return { next: later.itv_set }
  const [self] = await tx.query<{ itv_set: string }>(`SELECT itv_set FROM veh_events WHERE id = ? AND ${ITV_COUNTS}`, [e.id])
  const newest = await lastItvOn(tx, e.vehicleId, e.id)
  if (self && !(newest && newest > e.date)) return { next: self.itv_set }
  const gone = await tx.query<{ id: string; date: string; itv_set: string; itv_before: string | null; counts: number }>(
    `SELECT id, date, itv_set, itv_before, (${ITV_COUNTS}) AS counts FROM veh_events WHERE vehicle_id = ? AND itv_set IS NOT NULL ORDER BY created_at DESC, rowid DESC`,
    [e.vehicleId],
  )
  const seen = new Set([e.id])
  let value = e.itvBefore
  let origin = e.id
  while (!gone.some((x) => x.counts && x.itv_set === value)) {
    const from = gone.find((x) => !seen.has(x.id) && x.itv_set === value)
    if (!from) break
    seen.add(from.id)
    origin = from.id
    value = from.itv_before
  }
  const from = gone.find((x) => x.counts && x.itv_set === value && x.itv_set !== x.itv_before)
  const entered = await laterEntered(tx, e, origin, value, from ? addDays(from.date, 1) : value && addDays(value, -ITV_EARLY_DAYS))
  if (entered) return { next: entered.next, adopt: entered.counted ? undefined : { id: entered.id, before: value } }
  return { next: value }
}

/** Lo que puede adelantarse una ITV a su fecha, con margen: una pasada antes de esto no es la que tocaba en ella. */
const ITV_EARLY_DAYS = 92

/** La próxima para una ITV pasada el `date`, con el mismo plazo que se aceptó en otra. */
function sameTerm(from: { date: string; itv_set: string }, date: string): string {
  const days = daysBetween(from.date, from.itv_set)
  return days >= 300 ? addYears(date, Math.max(1, Math.round(days / 365.25))) : addDays(date, days)
}

/**
 * La ITV más reciente que queda sin contar `e`, si es la que tocaba en `value`, la fecha que había antes de `origin`, y
 * esa fecha no la tiene en cuenta: se apuntó después, o se apuntó sobre ella misma. Es la buena cuando la primera se apuntó
 * con el día equivocado y, al haber una más reciente, esta no cambió la próxima. Una de años atrás es historia y no la
 * cambia: tiene que ser de `since` o de después.
 */
async function laterEntered(tx: Db, e: VehicleEvent, origin: string, value: string | null, since: string | null): Promise<{ id: string; next: string; counted: boolean } | null> {
  const [row] = await tx.query<{ id: string; date: string; itv_set: string | null; itv_before: string | null; after: number; o_date: string; o_set: string | null }>(
    `SELECT l.id, l.date, l.itv_set, l.itv_before, (l.created_at, l.rowid) > (o.created_at, o.rowid) AS after, o.date AS o_date, o.itv_set AS o_set
     FROM veh_events l JOIN veh_events o ON o.id = ?
     WHERE l.vehicle_id = ? AND l.type = 'itv' AND l.deleted_at IS NULL AND l.id <> ?
     ORDER BY l.date DESC, l.created_at DESC, l.rowid DESC LIMIT 1`,
    [origin, e.vehicleId, e.id],
  )
  if (!row || !(row.after || (row.itv_set && row.itv_before === value))) return null
  if (since && row.date < since) return null
  const next = row.itv_set ?? (row.o_set && sameTerm({ date: row.o_date, itv_set: row.o_set }, row.date))
  return next && (!value || next > value) ? { id: row.id, next, counted: row.itv_set !== null } : null
}

/**
 * Se corrige el día de `e` sin aceptar una próxima, porque ya no le toca ponerla: si la que puso la calculó la app, se
 * calcula otra vez con el día bueno, por si más adelante vuelve a contar. Las apuntadas después sobre ella siguen
 * apuntando a ella. La escrita a mano, o la que ya había, no se toca.
 */
async function moveItvSet(tx: Db, e: VehicleEvent, date: string): Promise<void> {
  const [d] = await tx.query<{ vehicle_type: string; registration_date: string | null; year: number | null }>(
    'SELECT vehicle_type, registration_date, year FROM veh_details WHERE item_id = ?',
    [e.vehicleId],
  )
  if (!d) return
  const details = { vehicleType: d.vehicle_type as VehicleDetails['vehicleType'], registrationDate: d.registration_date, year: d.year }
  if (e.itvSet === e.itvBefore || e.itvSet !== nextItvDate(details, e.date)) return
  const calculated = nextItvDate(details, date)
  const moved = e.itvBefore && e.itvBefore > calculated ? e.itvBefore : calculated
  await tx.run('UPDATE veh_events SET itv_set = ? WHERE id = ?', [moved, e.id])
  await tx.run(
    `UPDATE veh_events SET itv_before = ? WHERE vehicle_id = ? AND itv_before = ? AND (created_at, rowid) > (?, (SELECT rowid FROM veh_events WHERE id = ?))`,
    [moved, e.vehicleId, e.itvSet, e.createdAt, e.id],
  )
}

/** La próxima ITV de la ficha, y la que sale de los apuntes vista desde este. */
async function nextItvOf(tx: Db, e: VehicleEvent): Promise<{ now: string | null; fromEvents: string | null }> {
  const [d] = await tx.query<{ next_itv: string | null }>('SELECT next_itv FROM veh_details WHERE item_id = ?', [e.vehicleId])
  return { now: d?.next_itv ?? null, fromEvents: e.itvSet ? (await itvFromEvents(tx, e)).next : null }
}

/** Tras cambiar, borrar o recuperar `e`: la próxima le sigue, salvo que se cambiara a mano (ya no era la de los apuntes). */
async function followItv(tx: Db, e: VehicleEvent, before: { now: string | null; fromEvents: string | null }): Promise<void> {
  if (!e.itvSet || before.now !== before.fromEvents) return
  const { next, adopt } = await itvFromEvents(tx, e)
  if (adopt) await tx.run('UPDATE veh_events SET itv_set = ?, itv_before = ? WHERE id = ?', [next, adopt.before, adopt.id])
  if (next !== before.now) await setNextItv(tx, e.vehicleId, next)
}

/**
 * Apunta «ITV pasada» y deja la fecha de la siguiente en la ficha, en una sola transacción.
 * La fecha la propone la app (`nextItvDate`) y el usuario la ve y la puede cambiar antes.
 * Si ya hay apuntada una más reciente, esta es historia: la próxima no cambia.
 */
export async function addItvPassed(db: Db, vehicleId: string, input: EventInput, nextItv: string | null): Promise<string> {
  return db.transaction(async (tx) => {
    const last = await lastItvOn(tx, vehicleId)
    const id = await addEvent(tx, vehicleId, { ...input, type: 'itv' })
    if (nextItv && !(last && last > input.date)) {
      await tx.run('UPDATE veh_events SET itv_set = ?, itv_before = (SELECT next_itv FROM veh_details WHERE item_id = ?) WHERE id = ?', [
        nextItv,
        vehicleId,
        id,
      ])
      await setNextItv(tx, vehicleId, nextItv)
    }
    return id
  })
}

export interface OdometerReading {
  date: string
  km: number
}

/** Lecturas de kilómetros (todo apunte que los trae), de la más antigua a la más reciente. */
export async function odometerReadings(db: Db, vehicleId: string): Promise<OdometerReading[]> {
  return db.query<OdometerReading>(
    `SELECT date, km FROM veh_events WHERE vehicle_id = ? AND deleted_at IS NULL AND km IS NOT NULL
     ORDER BY date, created_at`,
    [vehicleId],
  )
}

export interface OdometerConflict extends OdometerReading {
  /** 'less': son menos km que una lectura anterior · 'more': más que una posterior. */
  relation: 'less' | 'more'
}

/**
 * Una lectura que no cuadra con las demás (menos kilómetros que una anterior o más que una
 * posterior). Se acepta igual: la app solo lo dice para que se pueda corregir.
 */
export async function odometerConflict(db: Db, vehicleId: string, date: string, km: number, excludeId?: string): Promise<OdometerConflict | null> {
  const others = await db.query<OdometerReading>(
    `SELECT date, km FROM veh_events WHERE vehicle_id = ? AND deleted_at IS NULL AND km IS NOT NULL AND id <> ?`,
    [vehicleId, excludeId ?? ''],
  )
  const before = others.filter((r) => r.date <= date && r.km > km).sort((a, b) => b.date.localeCompare(a.date))[0]
  if (before) return { ...before, relation: 'less' }
  const after = others.filter((r) => r.date >= date && r.km < km).sort((a, b) => a.date.localeCompare(b.date))[0]
  return after ? { ...after, relation: 'more' } : null
}

/** «lo siguiente» por kilómetros entra en los vencimientos cuando faltan esta distancia o menos. */
export const NEXT_KM_NOTICE = 1000
/** Lo que se tarda, a ojo, en hacer esos kilómetros: para compararlo con una fecha y ver qué va antes. */
const NEXT_KM_NOTICE_DAYS = 30

/** «faltan 600 km», «ya toca», «pasado por 400 km». */
export const kmLeftText = (left: number) => (left > 0 ? `${left === 1 ? 'falta' : 'faltan'} ${formatInt(left)} km` : left === 0 ? 'ya toca' : `pasado por ${formatInt(-left)} km`)

interface VehicleNameRow {
  v_name: string
  v_brand: string | null
  v_model: string | null
  v_created_at: string
}

/** Los apuntes con «lo siguiente» aún por hacer, de los vehículos en uso o de uno solo (esté como esté). */
const pendingNext = (db: Db, vehicleId: string | null) =>
  db.query<EventRow & VehicleNameRow & { odometer_km: number | null }>(
    `SELECT e.*, i.name AS v_name, i.brand AS v_brand, i.model AS v_model, i.created_at AS v_created_at, d.odometer_km FROM veh_events e
     JOIN inv_items i ON i.id = e.vehicle_id
     JOIN veh_details d ON d.item_id = e.vehicle_id
     WHERE e.deleted_at IS NULL AND i.deleted_at IS NULL AND ${vehicleId ? 'e.vehicle_id = ?' : "i.status = 'active'"}
       AND (e.next_date IS NOT NULL OR e.next_km IS NOT NULL)
       -- Un apunte posterior del mismo tipo lo sustituye; en los que llevan título (avería, reparación,
       -- otro), solo si es del mismo título: una reparación nueva no tapa lo siguiente de otra.
       AND NOT EXISTS (
         SELECT 1 FROM veh_events l WHERE l.vehicle_id = e.vehicle_id AND l.deleted_at IS NULL AND l.type = e.type
           AND (l.date > e.date OR (l.date = e.date AND l.created_at > e.created_at))
           AND (e.type NOT IN ('other', 'repair', 'fault') OR lower(trim(COALESCE(l.title, ''))) = lower(trim(COALESCE(e.title, ''))))
       )`,
    vehicleId ? [vehicleId] : [],
  )

/** Qué toca: los que llevan título se distinguen por él («Correa»), como en la regla de arriba. */
const nextKind = (e: VehicleEvent) => ((e.type === 'other' || e.type === 'repair' || e.type === 'fault') && e.title ? e.title : eventTypeInfo(e.type).label)
/** Por dónde lo conoce «Ya no hace falta»: su apunte, y qué fecha y kilómetros tenía. */
const nextId = (e: VehicleEvent) => ({ key: `vehicles:next:${e.id}`, mark: `${e.nextDate ?? ''}|${e.nextKm ?? ''}` })
/** Días que se calcula que faltan para hacer esos kilómetros. */
const kmToDays = (left: number) => (left > 0 ? (left / NEXT_KM_NOTICE) * NEXT_KM_NOTICE_DAYS : 0)

export interface NextDue {
  event: VehicleEvent
  /** «Cambio de aceite». */
  kind: string
  /** Kilómetros que faltan (negativo si se ha pasado); null si no va por kilómetros o no hay lectura. */
  kmLeft: number | null
  /** Cuándo toca, o cuándo se calcula que tocará por kilómetros; null si no se sabe. */
  date: string | null
}

/** Todo lo que le toca a un vehículo según su historial, lo más urgente primero, falte lo que falte. */
export async function vehicleNext(db: Db, vehicleId: string, today: string): Promise<NextDue[]> {
  const dismissed = await dismissedDue(db)
  const out: NextDue[] = []
  for (const r of await pendingNext(db, vehicleId)) {
    const event = fromRow(r)
    if (dismissed({ ...nextId(event), date: event.nextDate ?? today })) continue
    const kmLeft = event.nextKm != null && r.odometer_km != null ? event.nextKm - r.odometer_km : null
    const dates = [event.nextDate, kmLeft != null ? addDays(today, Math.ceil(kmToDays(kmLeft))) : null].filter((d) => d != null)
    out.push({ event, kind: nextKind(event), kmLeft, date: dates.sort()[0] ?? null })
  }
  return out.sort((a, b) => (a.date ?? '9').localeCompare(b.date ?? '9') || a.kind.localeCompare(b.kind, 'es') || a.event.id.localeCompare(b.event.id))
}

/** Lo que toca otra vez (por fecha, o por kilómetros con la última lectura). */
export async function upcomingNext(db: Db, today: string, days: number): Promise<UpcomingEntry[]> {
  const limit = addDays(today, days)
  const out: UpcomingEntry[] = []
  for (const r of await pendingNext(db, null)) {
    const e = fromRow(r)
    const info = eventTypeInfo(e.type)
    const base = {
      ...nextId(e),
      kind: nextKind(e),
      title: vehicleTitle({ name: r.v_name, brand: r.v_brand, model: r.v_model, createdAt: r.v_created_at }),
      icon: info.icon,
      to: `/vehiculos/${e.vehicleId}`,
      // El mantenimiento se pone al día apuntándolo: el apunte nuevo sustituye a este.
      renew: { label: 'Apuntar lo hecho', to: `/vehiculos/${e.vehicleId}?dato=apuntar&tipo=${e.type}` },
    }
    const left = e.nextKm != null && r.odometer_km != null ? e.nextKm - r.odometer_km : null
    const byKm = left != null && left <= NEXT_KM_NOTICE
    // Si toca por las dos cosas, manda la que urge más.
    const kmDays = left != null ? kmToDays(left) : 0
    const kmFirst = byKm && (!e.nextDate || (e.nextDate > today && daysBetween(today, e.nextDate) > kmDays))
    if (e.nextDate && e.nextDate <= limit && !kmFirst) {
      out.push({ ...base, date: e.nextDate })
    } else if (kmFirst) {
      out.push({ ...base, date: addDays(today, Math.ceil(kmDays)), dueText: kmLeftText(left), overdue: left <= 0, remindDate: e.nextDate ?? undefined })
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.key.localeCompare(b.key))
}

export interface YearSummary {
  year: number
  /** Kilómetros hechos en el año (null si no hay dos lecturas con que contarlos, o no cuadran). */
  km: number | null
  /** Desde qué lectura se cuentan, si no es desde el principio del año. */
  kmSince: string | null
  /** Hay lecturas, pero la última es menor que la primera. */
  mismatch: boolean
  /** Gasto del año, con el seguro. */
  spentCents: number
  /** La parte del gasto que es seguro. */
  insuranceCents: number
  /** Gasto del año anterior, con el seguro (null si ese año no tiene nada). */
  previousSpentCents: number | null
}

/** Una lectura del año anterior vale como la del 1 de enero si es de estos días antes o menos. */
const YEAR_START_DAYS = 30

/** Resumen de un año a partir del historial y del seguro (en cualquier orden). */
export function yearSummary(events: VehicleEvent[], insurance: InsuranceCost[], year: number): YearSummary {
  const from = `${year}-01-01`
  const to = `${year}-12-31`
  const readings = events.filter((e) => e.km != null).sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt))
  const inYear = readings.filter((e) => e.date >= from && e.date <= to)
  const previous = readings.filter((e) => e.date < from).pop()
  const near = previous && daysBetween(previous.date, from) <= YEAR_START_DAYS ? previous : undefined
  const start = near ?? (inYear.length > 1 ? inYear[0] : undefined)
  const end = inYear[inYear.length - 1]
  const made = start && end && end !== start ? end.km! - start.km! : null
  const years = historyYears(events, insurance)
  const spent = years.find((y) => y.year === year)
  return {
    year,
    km: made != null && made >= 0 ? made : null,
    kmSince: made != null && made >= 0 && !near && start!.date !== from ? start!.date : null,
    mismatch: made != null && made < 0,
    spentCents: spent?.spentCents ?? 0,
    insuranceCents: spent?.insuranceCents ?? 0,
    previousSpentCents: years.find((y) => y.year === year - 1)?.spentCents ?? null,
  }
}

/**
 * Fecha que la app propone para la siguiente ITV tras pasarla (se enseña y se puede cambiar).
 * Turismos: cada 2 años hasta los 10 de antigüedad y después cada año. Motos: cada 2 años.
 * Sin fecha de matriculación se toma el año; sin nada, un año (lo más prudente).
 */
export function nextItvDate(v: Pick<VehicleDetails, 'vehicleType' | 'registrationDate' | 'year'>, passedOn: string): string {
  if (v.vehicleType === 'motorcycle') return addYears(passedOn, 2)
  const registered = v.registrationDate ?? (v.year ? `${v.year}-07-01` : null)
  if (!registered) return addYears(passedOn, 1)
  const age = Math.round((Date.parse(passedOn) - Date.parse(registered)) / (365.25 * 86_400_000))
  return addYears(passedOn, age >= 10 ? 1 : 2)
}

/**
 * La próxima ITV que se propone al apuntar una pasada el `date`, o al corregir la fecha de `event` (`newest`, la última de
 * las demás; esta tiene que ser la más reciente). `kept`: es la que ya había. No se adelanta la de la ficha, y tampoco se
 * cambia la que alguien puso a mano, al apuntar esta o después: la de la tarjeta manda sobre la que calcula la app.
 */
export function proposeNextItv(
  details: Pick<VehicleDetails, 'vehicleType' | 'registrationDate' | 'year' | 'nextItv'>,
  event: Pick<VehicleEvent, 'type' | 'date' | 'itvSet' | 'itvBefore'> | null,
  date: string,
  newest: string | null,
): { next: string; kept: boolean } {
  const calculated = nextItvDate(details, date)
  let had = details.nextItv
  if (event?.type === 'itv') {
    if (date === event.date) return { next: had ?? '', kept: true }
    // Si la próxima la puso esta, se parte de la que había antes de ella: la suya puede ser justo el error.
    const own = !!event.itvSet && event.itvSet === had
    const wasNewest = !(newest && newest > event.date)
    const byHand = !!event.itvSet && wasNewest && had !== nextItvDate(details, event.date) && !(own && had === event.itvBefore)
    if (had && byHand) return { next: had, kept: true }
    if (own) had = event.itvBefore
  }
  return had && had > calculated ? { next: had, kept: true } : { next: calculated, kept: false }
}

/**
 * Convierte la lectura de kilómetros que había en veh_details (antes de la 0.5) en el primer
 * apunte del historial. Solo añade, y repetirla no duplica: el apunte toma el id del vehículo
 * (en veh_events solo hay uno así por vehículo) y su fecha de alta es la de la lectura, de
 * modo que migrar la base o importar una copia antigua dejan exactamente lo mismo.
 * Es el paso de la migración 3 de Vehículos, ya publicada: no se cambia lo que hace. Si un día
 * hiciera falta otra conversión, va en una función nueva y en una migración nueva.
 */
export async function convertOdometerReadings(tx: Db): Promise<number> {
  const rows = await tx.query<{ n: number }>(
    `SELECT COUNT(*) AS n FROM veh_details d
     WHERE d.odometer_km IS NOT NULL AND NOT EXISTS (SELECT 1 FROM veh_events e WHERE e.id = d.item_id)`,
  )
  await tx.run(
    `INSERT INTO veh_events (id, vehicle_id, date, type, km, created_at, updated_at)
     SELECT d.item_id, d.item_id, COALESCE(d.odometer_date, substr(d.updated_at, 1, 10)), 'odometer', d.odometer_km,
       d.updated_at, d.updated_at
     FROM veh_details d
     WHERE d.odometer_km IS NOT NULL AND NOT EXISTS (SELECT 1 FROM veh_events e WHERE e.id = d.item_id)`,
  )
  return rows[0]?.n ?? 0
}
