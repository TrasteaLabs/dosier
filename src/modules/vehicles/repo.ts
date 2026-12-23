import type { Migration } from '../../core/db/migrate'
import type { Db } from '../../core/db/types'
import { displayName } from '../../core/format'
import { addDays, nowIso, todayIso } from '../../core/util'
import { createItem, type Item, type ItemInput, itemFromRow, updateItem } from '../inventory/repo'
import { addEvent, convertOdometerReadings } from './events'
import { addInsurance, convertInsuranceDates } from './insurance'

/**
 * Un vehículo es una cosa del inventario (kind = 'vehicle', module = 'vehicles') con sus
 * datos propios en veh_details. Sus accesorios son cosas con parent_id = vehículo.
 */
export const vehicleMigrations: Migration[] = [
  {
    version: 1,
    description: 'Datos propios de los vehículos',
    sql: `
CREATE TABLE veh_details (
  item_id TEXT PRIMARY KEY REFERENCES inv_items (id),
  vehicle_type TEXT NOT NULL DEFAULT 'car',
  plate TEXT,
  vin TEXT,
  trim TEXT,
  year INTEGER,
  odometer_km INTEGER,
  odometer_date TEXT,
  next_itv TEXT,
  insurance_until TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);`,
  },
  {
    version: 2,
    description: 'Etiqueta ambiental y fecha de matriculación',
    sql: `
ALTER TABLE veh_details ADD COLUMN eco_label TEXT;
ALTER TABLE veh_details ADD COLUMN registration_date TEXT;`,
  },
  {
    version: 3,
    description: 'Historial de cada vehículo; la lectura de kilómetros pasa a ser su primer apunte',
    sql: `
CREATE TABLE veh_events (
  id TEXT PRIMARY KEY,
  vehicle_id TEXT NOT NULL REFERENCES inv_items (id),
  date TEXT NOT NULL,
  type TEXT NOT NULL,
  title TEXT,
  km INTEGER,
  cost_cents INTEGER,
  place TEXT,
  notes TEXT,
  next_date TEXT,
  next_km INTEGER,
  resolved_on TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE INDEX veh_events_vehicle ON veh_events (vehicle_id, date);`,
    run: convertOdometerReadings,
  },
  {
    // Para que borrar una «ITV pasada» devuelva la fecha que había en la ficha (y deshacerlo, la otra).
    version: 4,
    description: 'Cada ITV pasada recuerda la próxima que puso y la que había',
    sql: `
ALTER TABLE veh_events ADD COLUMN itv_set TEXT;
ALTER TABLE veh_events ADD COLUMN itv_before TEXT;`,
  },
  {
    version: 5,
    description: 'El seguro, año a año; la fecha que había pasa a ser su primer periodo',
    sql: `
CREATE TABLE veh_insurance_terms (
  id TEXT PRIMARY KEY,
  item_id TEXT NOT NULL REFERENCES inv_items (id),
  insurer TEXT,
  policy_number TEXT,
  coverage TEXT,
  excess_cents INTEGER,
  assistance_phone TEXT,
  premium_cents INTEGER,
  payment_frequency TEXT,
  starts_on TEXT,
  ends_on TEXT,
  notes TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE INDEX veh_insurance_terms_item ON veh_insurance_terms (item_id, ends_on);`,
    run: convertInsuranceDates,
  },
]

/**
 * Versión de Vehículos en la copia. 2: historial (veh_events). Las copias anteriores no lo traen:
 * al importarlas, su lectura de kilómetros se convierte igual que en la migración 3.
 * 3: cada ITV pasada recuerda la próxima que puso y la que había (en las anteriores, vacío).
 * 4: el seguro año a año (veh_insurance_terms). En las anteriores, su fecha se convierte igual que en la migración 5.
 */
export const VEHICLES_BACKUP_VERSION = 4
export const vehicleBackupTables = ['veh_details', 'veh_events', 'veh_insurance_terms']

export async function afterVehiclesRestore(tx: Db, fromVersion: number): Promise<void> {
  if (fromVersion < 2) await convertOdometerReadings(tx)
  if (fromVersion < 4) await convertInsuranceDates(tx)
}

export type VehicleType = 'car' | 'motorcycle'
export const VEHICLE_TYPES: { value: VehicleType; label: string }[] = [
  { value: 'car', label: 'Coche' },
  { value: 'motorcycle', label: 'Moto' },
]

/** Distintivo ambiental de la DGT. null = sin indicar. */
export type EcoLabel = 'zero' | 'eco' | 'c' | 'b' | 'none'
export const ECO_LABELS: { value: EcoLabel; label: string }[] = [
  { value: 'zero', label: 'Cero emisiones' },
  { value: 'eco', label: 'ECO' },
  { value: 'c', label: 'C' },
  { value: 'b', label: 'B' },
  { value: 'none', label: 'Sin etiqueta' },
]
const isEcoLabel = (v: unknown): v is EcoLabel => ECO_LABELS.some((l) => l.value === v)

export interface VehicleDetails {
  vehicleType: VehicleType
  plate: string | null
  vin: string | null
  trim: string | null
  year: number | null
  odometerKm: number | null
  odometerDate: string | null
  nextItv: string | null
  /** Hasta cuándo cubre el seguro vigente. Sale de sus periodos (insurance.ts): aquí no se escribe. */
  insuranceUntil: string | null
  ecoLabel?: EcoLabel | null
  registrationDate?: string | null
}

export interface Vehicle {
  item: Item
  details: VehicleDetails
}

interface DetailsRow {
  vehicle_type: VehicleType
  plate: string | null
  vin: string | null
  trim: string | null
  year: number | null
  odometer_km: number | null
  odometer_date: string | null
  next_itv: string | null
  insurance_until: string | null
  eco_label: string | null
  registration_date: string | null
}

const detailsFromRow = (r: DetailsRow): VehicleDetails => ({
  vehicleType: r.vehicle_type,
  plate: r.plate,
  vin: r.vin,
  trim: r.trim,
  year: r.year,
  odometerKm: r.odometer_km,
  odometerDate: r.odometer_date,
  nextItv: r.next_itv,
  insuranceUntil: r.insurance_until,
  ecoLabel: isEcoLabel(r.eco_label) ? r.eco_label : null,
  registrationDate: r.registration_date,
})

const cleanText = (v: string | null | undefined) => (v?.trim() ? v.trim() : null)

/** Datos propios que se escriben a mano (los kilómetros no: salen del historial; el seguro tampoco: sale de sus periodos). */
function detailsParams(d: VehicleDetails) {
  const registrationDate = d.registrationDate || null
  return [
    d.vehicleType,
    cleanText(d.plate)?.toUpperCase().replace(/\s+/g, ' ') ?? null,
    cleanText(d.vin)?.toUpperCase() ?? null,
    cleanText(d.trim),
    // Si no se indica el año, se toma el de la matriculación.
    d.year ?? (registrationDate ? Number(registrationDate.slice(0, 4)) : null),
    d.nextItv || null,
    d.ecoLabel && isEcoLabel(d.ecoLabel) ? d.ecoLabel : null,
    registrationDate,
  ]
}

const SELECT = `SELECT i.*, d.vehicle_type, d.plate, d.vin, d.trim, d.year, d.odometer_km, d.odometer_date,
  d.next_itv, d.insurance_until, d.eco_label, d.registration_date
  FROM inv_items i JOIN veh_details d ON d.item_id = i.id
  WHERE i.module = 'vehicles' AND i.kind = 'vehicle' AND i.deleted_at IS NULL`

type JoinedRow = Parameters<typeof itemFromRow>[0] & DetailsRow

export async function listVehicles(db: Db, includeArchived = false): Promise<Vehicle[]> {
  const rows = await db.query<JoinedRow>(
    `${SELECT} ${includeArchived ? '' : `AND i.status = 'active'`} ORDER BY i.created_at`,
  )
  return rows.map((r) => ({ item: itemFromRow(r), details: detailsFromRow(r) }))
}

export async function getVehicle(db: Db, id: string): Promise<Vehicle | null> {
  const rows = await db.query<JoinedRow>(`${SELECT} AND i.id = ?`, [id])
  return rows[0] ? { item: itemFromRow(rows[0]), details: detailsFromRow(rows[0]) } : null
}

/** Datos propios de un vehículo nuevo del que aún no se sabe nada. */
export const EMPTY_VEHICLE_DETAILS: VehicleDetails = {
  vehicleType: 'car',
  plate: null,
  vin: null,
  trim: null,
  year: null,
  odometerKm: null,
  odometerDate: null,
  nextItv: null,
  insuranceUntil: null,
}

export const vehicleRef = (id: string) => ({ module: 'vehicles', type: 'vehicle', id })

export async function createVehicle(
  db: Db,
  item: ItemInput,
  details: VehicleDetails = EMPTY_VEHICLE_DETAILS,
  opts: { pending?: boolean } = {},
): Promise<string> {
  return db.transaction(async (tx) => {
    const id = await createItem(tx, 'vehicles', item, 'vehicle', opts)
    const now = nowIso()
    await tx.run(
      `INSERT INTO veh_details (item_id, vehicle_type, plate, vin, trim, year,
        next_itv, eco_label, registration_date, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, ...detailsParams(details), now, now],
    )
    // Unos kilómetros de partida son su primera lectura (y la última, que se apunta sola).
    if (details.odometerKm != null) {
      await addEvent(tx, id, { date: details.odometerDate || todayIso(), type: 'odometer', km: details.odometerKm })
    }
    // Y una fecha del seguro, su primer periodo.
    if (details.insuranceUntil) await addInsurance(tx, id, { endsOn: details.insuranceUntil })
    return id
  })
}

/** Cambia los datos propios. Los kilómetros no: se apuntan en el historial (`addEvent`). El seguro tampoco: tiene sus periodos. */
export async function updateVehicle(db: Db, id: string, item: Partial<ItemInput>, details: VehicleDetails): Promise<void> {
  await db.transaction(async (tx) => {
    await updateItem(tx, id, item)
    // El año que salía de la matriculación la sigue; el que se ha escrito aparte, no.
    const [was] = await tx.query<{ year: number | null; registration_date: string | null }>(
      'SELECT year, registration_date FROM veh_details WHERE item_id = ?',
      [id],
    )
    const from = was?.registration_date
    if (from && details.registrationDate && details.registrationDate !== from && details.year === was.year && was.year === Number(from.slice(0, 4))) {
      details = { ...details, year: null }
    }
    await tx.run(
      `UPDATE veh_details SET vehicle_type = ?, plate = ?, vin = ?, trim = ?, year = ?,
        next_itv = ?, eco_label = ?, registration_date = ?, updated_at = ?
        WHERE item_id = ?`,
      [...detailsParams(details), nowIso(), id],
    )
  })
}

/** Nombre para mostrar fuera de su ficha: el que puso el usuario, o marca y modelo, o «Sin nombre · añadido el…». */
export const vehicleTitle = (i: Pick<Item, 'name' | 'brand' | 'model' | 'createdAt'>) =>
  i.name.trim() || [i.brand, i.model].filter(Boolean).join(' ') || displayName(i.name, i.createdAt, 'm')

export interface VehicleDate {
  vehicleId: string
  vehicleName: string
  kind: 'itv' | 'insurance'
  date: string
}

/**
 * Fechas de ITV y seguro que vencen dentro de `days` días, incluidas las ya vencidas
 * (una ITV caducada es justo lo que hay que ver).
 */
export async function upcomingVehicleDates(db: Db, today: string, days: number): Promise<VehicleDate[]> {
  const limit = addDays(today, days)
  const out: VehicleDate[] = []
  for (const v of await listVehicles(db)) {
    if (v.details.nextItv && v.details.nextItv <= limit) {
      out.push({ vehicleId: v.item.id, vehicleName: vehicleTitle(v.item), kind: 'itv', date: v.details.nextItv })
    }
    if (v.details.insuranceUntil && v.details.insuranceUntil <= limit) {
      out.push({ vehicleId: v.item.id, vehicleName: vehicleTitle(v.item), kind: 'insurance', date: v.details.insuranceUntil })
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date))
}

