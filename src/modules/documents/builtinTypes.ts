import type { Row } from '../../core/db/types'

/**
 * Tipos de serie. Cada uno entra en la migración que indica `since` (1 o 3); los publicados
 * no se editan: un tipo nuevo de serie va en otra migración.
 */
const SEED_DATE = '2026-01-01T00:00:00.000Z'
const BUILTIN_TYPES = [
  { id: 'acbc6c77-a695-4c96-94dc-8f4e595fa1ba', code: 'medical_report', name: 'Informe médico', icon: 'stethoscope', position: 0 },
  { id: 'dd8d8fe3-982b-4e1f-b0db-0d62a6a89f6f', code: 'lab_test', name: 'Analítica', icon: 'test-tube', position: 1 },
  { id: '281fad45-4434-472c-81f2-799a165cf4af', code: 'prescription', name: 'Receta', icon: 'pill', position: 2 },
  { id: '5bda4e02-c448-49df-b0f2-e969c175a801', code: 'insurance', name: 'Seguro', icon: 'shield', position: 3 },
  { id: '9842774c-9d4e-44cb-9401-7c8b1b1c1bee', code: 'contract', name: 'Contrato', icon: 'file-signature', position: 4 },
  { id: '8b7ac250-9c02-442c-81de-8fc467e858dc', code: 'invoice', name: 'Factura', icon: 'receipt', position: 5 },
  { id: '59ae9e20-d341-4db7-854d-f7dc7f7ffafe', code: 'deed', name: 'Escritura', icon: 'landmark', position: 6 },
  { id: 'f4faa680-a894-4740-b42f-0e2dd5c34f60', code: 'certificate', name: 'Certificado', icon: 'award', position: 7 },
  { id: '7418a5eb-46c7-4ce2-932a-260c5f795729', code: 'identification', name: 'Identificación', icon: 'id-card', position: 8 },
  { id: 'a35a2e8d-5eec-4bf2-94f2-8e4d04cd4831', code: 'other', name: 'Otro', icon: 'file', position: 1000 },
  // Migración 3: para que cada carpeta de la estantería tenga sus tipos.
  { id: 'e99033b2-b01a-4895-b352-b2f8e950b1d3', code: 'payslip', name: 'Nómina', icon: 'briefcase', position: 9, since: 3 },
  { id: 'dd82ed72-1235-4f49-b899-fea14be1a7e4', code: 'bank', name: 'Banco', icon: 'piggy-bank', position: 10, since: 3 },
  { id: 'af833579-eccc-4987-8357-ab05c45d0ead', code: 'tax', name: 'Impuestos', icon: 'landmark', position: 11, since: 3 },
  { id: 'c2c478ea-8b13-4068-81c3-e98865c555f0', code: 'academic', name: 'Título o expediente', icon: 'graduation-cap', position: 12, since: 3 },
] as const

const sinceOf = (t: (typeof BUILTIN_TYPES)[number]) => ('since' in t ? t.since : 1)

export type BuiltinTypeCode = (typeof BUILTIN_TYPES)[number]['code']

/** Id fijo de un tipo de serie. */
export const builtinTypeId = (code: BuiltinTypeCode): string => BUILTIN_TYPES.find((t) => t.code === code)!.id

/** El id de un tipo de serie por el código que da otro módulo; null si no hay ninguno así. */
export const builtinTypeIdOf = (code: string): string | null => BUILTIN_TYPES.find((t) => t.code === code)?.id ?? null

/** Filas de doc_types de los tipos de serie (para copias que aún no traen el módulo). */
export const builtinTypeRows = (): Row[] =>
  BUILTIN_TYPES.map(({ id, code, name, icon, position }) => ({ id, code, name, icon, position, builtin: 1, created_at: SEED_DATE, updated_at: SEED_DATE, deleted_at: null }))

/** INSERT de los tipos de serie que entran en esa migración. */
export function builtinTypesSql(migration = 1): string {
  const values = BUILTIN_TYPES.filter((t) => sinceOf(t) === migration).map(
    (t) => `  ('${t.id}', '${t.code}', '${t.name}', '${t.icon}', 1, ${t.position}, '${SEED_DATE}', '${SEED_DATE}')`,
  )
  return `INSERT INTO doc_types (id, code, name, icon, builtin, position, created_at, updated_at) VALUES\n${values.join(',\n')};`
}
