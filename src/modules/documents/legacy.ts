import type { Db } from '../../core/db/types'
import { newId, normalizeText, nowIso } from '../../core/util'
import { builtinTypeId, type BuiltinTypeCode } from './builtinTypes'

/**
 * Conversión de la 0.1 a la 0.2: los papeles que eran adjuntos del vehículo o de Mi casa
 * pasan a ser documentos (en la bandeja de entrada), enlazados a su ficha.
 * Ver docs/decisiones/0009-modulo-documentos.md.
 *
 * - No lee tablas de otros módulos: solo core_attachments y core_links.
 * - No borra nada: el adjunto cambia de dueño y pasa a ser la página del documento.
 *   Conserva su tipo original (kind), su archivo y su borrado lógico, si lo tenía.
 * - La imagen principal de la ficha se queda en la ficha.
 * - Se puede ejecutar las veces que haga falta: lo ya convertido deja de coincidir.
 *
 * La usan la migración 2 del módulo y la importación de copias. No depende de repo.ts ni de
 * core/links.ts para que un cambio futuro en ellos no altere una migración ya publicada.
 */

/** Tipo del documento según el tipo de adjunto de la 0.1. Lo que no está aquí, «Otro». */
const KIND_TO_TYPE: Record<string, BuiltinTypeCode> = {
  // Vehículos
  registration: 'certificate',
  technical_sheet: 'certificate',
  itv: 'certificate',
  insurance: 'insurance',
  contract: 'contract',
  invoice: 'invoice',
  // Mi casa
  deed: 'deed',
  mortgage: 'contract',
  appraisal: 'certificate',
  registry: 'certificate',
  receipt: 'invoice',
}

interface LegacyRow {
  id: string
  owner_module: string
  owner_type: string
  owner_id: string
  kind: string
  title: string
  created_at: string
  deleted_at: string | null
}

/** Devuelve cuántos adjuntos se han convertido. Hay que llamarla dentro de una transacción. */
export async function convertLegacyAttachments(tx: Db): Promise<number> {
  const rows = await tx.query<LegacyRow>(
    `SELECT id, owner_module, owner_type, owner_id, kind, title, created_at, deleted_at FROM core_attachments
     WHERE is_cover = 0
       AND ((owner_module = 'vehicles' AND owner_type = 'vehicle') OR (owner_module = 'home' AND owner_type = 'dwelling'))
     ORDER BY created_at`,
  )
  const now = nowIso()
  for (const r of rows) {
    const id = newId()
    const typeId = builtinTypeId(KIND_TO_TYPE[r.kind] ?? 'other')
    await tx.run(
      `INSERT INTO doc_documents (id, title, folder_id, type_id, person_id, key_data_json, search_text, created_at, updated_at, deleted_at)
       VALUES (?, ?, NULL, ?, NULL, '[]', ?, ?, ?, ?)`,
      [id, r.title, typeId, normalizeText(r.title), r.created_at, now, r.deleted_at],
    )
    await tx.run(
      `UPDATE core_attachments SET owner_module = 'documents', owner_type = 'document', owner_id = ?, updated_at = ?
       WHERE id = ?`,
      [id, now, r.id],
    )
    // Mismo formato que core/links.ts, escrito aquí para que la migración no cambie con él.
    await tx.run(
      `INSERT INTO core_links (id, from_ref, to_ref, relation, note, created_at, updated_at)
       VALUES (?, ?, ?, 'related', NULL, ?, ?)`,
      [newId(), `documents:document:${id}`, `${r.owner_module}:${r.owner_type}:${r.owner_id}`, now, now],
    )
  }
  return rows.length
}
