import type { Db } from '../../core/db/types'
import { newId, nowIso } from '../../core/util'

/**
 * El seguro de un vehículo, año a año (encargo 007): una fila por periodo asegurado, todo opcional. El vigente es el
 * que acaba más tarde, y `veh_details.insurance_until` lo sigue: solo la escribe `syncInsurance`, así que Inicio, los
 * avisos y el listado leen siempre la misma fecha. Ver docs/decisiones/0020-el-seguro-ano-a-ano.md.
 */

export type Coverage = 'third_party' | 'third_party_plus' | 'comprehensive' | 'other'
export const COVERAGES: { value: Coverage; label: string }[] = [
  { value: 'third_party', label: 'Terceros' },
  { value: 'third_party_plus', label: 'Terceros ampliado' },
  { value: 'comprehensive', label: 'Todo riesgo' },
  { value: 'other', label: 'Otra' },
]
export const coverageLabel = (c: Coverage | null) => COVERAGES.find((x) => x.value === c)?.label ?? null

export type PaymentFrequency = 'yearly' | 'half_yearly' | 'quarterly' | 'monthly'
export const FREQUENCIES: { value: PaymentFrequency; label: string; /** «35,00 € al mes» */ each: string; perYear: number }[] = [
  { value: 'yearly', label: 'Una vez al año', each: 'al año', perYear: 1 },
  { value: 'half_yearly', label: 'Cada seis meses', each: 'cada seis meses', perYear: 2 },
  { value: 'quarterly', label: 'Cada tres meses', each: 'cada tres meses', perYear: 4 },
  { value: 'monthly', label: 'Cada mes', each: 'al mes', perYear: 12 },
]
/** Sin indicar cada cuánto se paga, la cuota es la del año. */
export const frequencyInfo = (f: PaymentFrequency | null) => FREQUENCIES.find((x) => x.value === f) ?? FREQUENCIES[0]

export interface InsuranceTerm {
  id: string
  vehicleId: string
  insurer: string | null
  policyNumber: string | null
  coverage: Coverage | null
  /** Franquicia. */
  excessCents: number | null
  assistancePhone: string | null
  /** Lo que se paga cada vez. */
  premiumCents: number | null
  paymentFrequency: PaymentFrequency | null
  /** `YYYY-MM-DD` */
  startsOn: string | null
  endsOn: string | null
  notes: string | null
  createdAt: string
  updatedAt: string
}

export type InsuranceInput = Partial<Omit<InsuranceTerm, 'id' | 'vehicleId' | 'createdAt' | 'updatedAt'>>

interface TermRow {
  id: string
  item_id: string
  insurer: string | null
  policy_number: string | null
  coverage: string | null
  excess_cents: number | null
  assistance_phone: string | null
  premium_cents: number | null
  payment_frequency: string | null
  starts_on: string | null
  ends_on: string | null
  notes: string | null
  created_at: string
  updated_at: string
}

const asCoverage = (v: unknown) => COVERAGES.find((c) => c.value === v)?.value ?? null
const asFrequency = (v: unknown) => FREQUENCIES.find((f) => f.value === v)?.value ?? null

const fromRow = (r: TermRow): InsuranceTerm => ({
  id: r.id,
  vehicleId: r.item_id,
  insurer: r.insurer,
  policyNumber: r.policy_number,
  coverage: asCoverage(r.coverage),
  excessCents: r.excess_cents,
  assistancePhone: r.assistance_phone,
  premiumCents: r.premium_cents,
  paymentFrequency: asFrequency(r.payment_frequency),
  startsOn: r.starts_on,
  endsOn: r.ends_on,
  notes: r.notes,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
})

const clean = (v: string | null | undefined) => (v?.trim() ? v.trim() : null)
const cents = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? null : Math.round(v))
const params = (t: InsuranceInput) => [
  clean(t.insurer),
  clean(t.policyNumber),
  asCoverage(t.coverage),
  cents(t.excessCents),
  clean(t.assistancePhone),
  cents(t.premiumCents),
  asFrequency(t.paymentFrequency),
  t.startsOn || null,
  t.endsOn || null,
  clean(t.notes),
]

/** Extremo de los enlaces de un periodo con su papel. */
export const insuranceRef = (id: string) => ({ module: 'vehicles', type: 'insurance', id })

/** El vigente, primero: el que acaba más tarde; los que no tienen fecha, al final. A igualdad, el último que entró. */
const CURRENT_FIRST = 'ORDER BY (ends_on IS NULL), ends_on DESC, created_at DESC, rowid DESC'

/** Los periodos de un vehículo, del vigente (el primero) al más antiguo. */
export async function listInsurance(db: Db, vehicleId: string): Promise<InsuranceTerm[]> {
  return (await db.query<TermRow>(`SELECT * FROM veh_insurance_terms WHERE item_id = ? AND deleted_at IS NULL ${CURRENT_FIRST}`, [vehicleId])).map(fromRow)
}

/** Los de todos los vehículos, para el buscador. */
export async function listAllInsurance(db: Db): Promise<InsuranceTerm[]> {
  return (await db.query<TermRow>(`SELECT * FROM veh_insurance_terms WHERE deleted_at IS NULL ${CURRENT_FIRST}`)).map(fromRow)
}

export async function getInsurance(db: Db, id: string): Promise<InsuranceTerm | null> {
  const [row] = await db.query<TermRow>('SELECT * FROM veh_insurance_terms WHERE id = ? AND deleted_at IS NULL', [id])
  return row ? fromRow(row) : null
}

/** Pone «Seguro hasta» de la ficha al día con el vigente. Es lo único que escribe `insurance_until`. */
async function syncInsurance(tx: Db, vehicleId: string): Promise<void> {
  const [current] = await listInsurance(tx, vehicleId)
  await tx.run('UPDATE veh_details SET insurance_until = ?, updated_at = ? WHERE item_id = ?', [current?.endsOn ?? null, nowIso(), vehicleId])
}

/** Apunta un periodo: el primero, o una renovación. Los que había no cambian. */
export async function addInsurance(db: Db, vehicleId: string, input: InsuranceInput): Promise<string> {
  return db.transaction(async (tx) => {
    const id = newId()
    const now = nowIso()
    await tx.run(
      `INSERT INTO veh_insurance_terms (id, item_id, insurer, policy_number, coverage, excess_cents, assistance_phone, premium_cents,
        payment_frequency, starts_on, ends_on, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, vehicleId, ...params(input), now, now],
    )
    await syncInsurance(tx, vehicleId)
    return id
  })
}

/** Corrige un periodo: se guarda entero, tal como se ve en su hoja. */
export async function updateInsurance(db: Db, id: string, input: InsuranceInput): Promise<void> {
  await db.transaction(async (tx) => {
    const term = await getInsurance(tx, id)
    if (!term) return
    await tx.run(
      `UPDATE veh_insurance_terms SET insurer = ?, policy_number = ?, coverage = ?, excess_cents = ?, assistance_phone = ?, premium_cents = ?,
        payment_frequency = ?, starts_on = ?, ends_on = ?, notes = ?, updated_at = ? WHERE id = ?`,
      [...params(input), nowIso(), id],
    )
    await syncInsurance(tx, term.vehicleId)
  })
}

/** Borrado lógico. Devuelve la marca de borrado, para poder deshacerlo. Su papel se queda. */
export async function deleteInsurance(db: Db, id: string): Promise<string | null> {
  return db.transaction(async (tx) => {
    const term = await getInsurance(tx, id)
    if (!term) return null
    const now = nowIso()
    await tx.run('UPDATE veh_insurance_terms SET deleted_at = ?, updated_at = ? WHERE id = ?', [now, now, id])
    await syncInsurance(tx, term.vehicleId)
    return now
  })
}

export async function restoreInsurance(db: Db, id: string, deletedAt: string): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.run('UPDATE veh_insurance_terms SET deleted_at = NULL, updated_at = ? WHERE id = ? AND deleted_at = ?', [nowIso(), id, deletedAt])
    const term = await getInsurance(tx, id)
    if (term) await syncInsurance(tx, term.vehicleId)
  })
}

/** Aseguradoras ya usadas, para proponerlas al escribir. */
export async function listInsurers(db: Db): Promise<string[]> {
  const rows = await db.query<{ insurer: string }>(
    'SELECT insurer FROM veh_insurance_terms WHERE deleted_at IS NULL AND insurer IS NOT NULL GROUP BY insurer ORDER BY MAX(created_at) DESC LIMIT 20',
  )
  return rows.map((r) => r.insurer)
}

/** Lo que sale al año: la cuota por las veces que se paga. null si no hay cuota apuntada. */
export const yearlyCents = (t: Pick<InsuranceTerm, 'premiumCents' | 'paymentFrequency'>): number | null =>
  t.premiumCents == null ? null : t.premiumCents * frequencyInfo(t.paymentFrequency).perYear

/** Lo que ha subido (o bajado, en negativo) al año un periodo frente al de antes. null si a uno de los dos le falta la cuota. */
export function yearlyChange(term: InsuranceTerm, previous: InsuranceTerm | undefined): number | null {
  const now = yearlyCents(term)
  const before = previous ? yearlyCents(previous) : null
  return now == null || before == null ? null : now - before
}

/**
 * Convierte la fecha «Seguro hasta» que había en la ficha (antes de la 0.9) en su primer periodo, con solo esa fecha.
 * Solo añade, y repetirla no duplica: no toca los vehículos que ya tienen algún periodo, aunque esté borrado. El
 * periodo toma el id del vehículo y su fecha de alta, la de sus datos, de modo que migrar la base e importar una copia
 * antigua dejan lo mismo. Es el paso de la migración 5 de Vehículos: una vez publicada, no se cambia lo que hace.
 */
export async function convertInsuranceDates(tx: Db): Promise<void> {
  await tx.run(
    `INSERT INTO veh_insurance_terms (id, item_id, ends_on, created_at, updated_at)
     SELECT d.item_id, d.item_id, d.insurance_until, d.updated_at, d.updated_at FROM veh_details d
     WHERE d.insurance_until IS NOT NULL AND d.insurance_until <> ''
       AND NOT EXISTS (SELECT 1 FROM veh_insurance_terms t WHERE t.item_id = d.item_id)`,
  )
}
