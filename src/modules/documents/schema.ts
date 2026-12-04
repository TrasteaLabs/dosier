import type { Migration } from '../../core/db/migrate'
import type { Db, Row } from '../../core/db/types'
import { builtinTypeRows, builtinTypesSql } from './builtinTypes'
import { convertLegacyAttachments } from './legacy'

export { builtinTypeId } from './builtinTypes'

/**
 * Módulo Documentos: el espejo de las carpetas físicas de casa.
 * Ver docs/decisiones/0009-modulo-documentos.md.
 *
 * - doc_folders: carpetas que crea el usuario. No se borran: se archivan (archived_at).
 *   person_id NULL = carpeta común de la casa. type_ids_json: tipos que guarda, para
 *   proponerla al elegir tipo y persona.
 * - doc_types: tipos de documento. Los de serie llevan `code` fijo; los propios, no.
 * - doc_documents: folder_id NULL = bandeja de entrada. person_id apunta a core_people.
 *   Fechas como 'YYYY-MM-DD'. key_data_json: datos clave libres [{ label, value }].
 *   search_text: texto normalizado (sin tildes, minúsculas) para el buscador.
 * - Las páginas son adjuntos del núcleo con dueño documents:document:<id>.
 * - Los enlaces a vehículos, Mi casa o cosas van en core_links (documents:document:<id> → …).
 */
export const documentMigrations: Migration[] = [
  {
    version: 1,
    description: 'Carpetas, tipos y documentos',
    sql: `
CREATE TABLE doc_folders (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT 'blue',
  icon TEXT,
  person_id TEXT,
  position INTEGER NOT NULL DEFAULT 0,
  archived_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);

CREATE TABLE doc_types (
  id TEXT PRIMARY KEY,
  code TEXT,
  name TEXT NOT NULL,
  icon TEXT NOT NULL DEFAULT 'file',
  builtin INTEGER NOT NULL DEFAULT 0,
  position INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);

CREATE TABLE doc_documents (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  folder_id TEXT REFERENCES doc_folders (id),
  type_id TEXT REFERENCES doc_types (id),
  person_id TEXT,
  document_date TEXT,
  issuer TEXT,
  expires_on TEXT,
  key_data_json TEXT NOT NULL DEFAULT '[]',
  notes TEXT,
  search_text TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE INDEX idx_doc_documents_folder ON doc_documents (folder_id);
CREATE INDEX idx_doc_documents_type ON doc_documents (type_id);
CREATE INDEX idx_doc_documents_person ON doc_documents (person_id);
CREATE INDEX idx_doc_documents_expires ON doc_documents (expires_on);

${builtinTypesSql()}`,
  },
  {
    version: 2,
    description: 'Los papeles de Vehículos y Mi casa pasan a Documentos',
    sql: '',
    run: convertLegacyAttachments,
  },
  {
    version: 3,
    description: 'Qué tipos guarda cada carpeta y tipos nuevos de serie',
    sql: `
ALTER TABLE doc_folders ADD COLUMN type_ids_json TEXT NOT NULL DEFAULT '[]';

${builtinTypesSql(3)}`,
  },
  {
    // Documentos sin carpetas (decisión 0015): se ordenan por tipo y persona. Las carpetas y
    // folder_id se quedan tal cual, solo dejan de verse. Lo que estaba en la bandeja pasa a
    // «por completar» desde su alta; cada documento archivado sin persona toma la de su
    // carpeta, salvo las archivadas (caso dudoso: se deja como está).
    version: 4,
    description: 'Documentos sin carpetas: por completar y la persona de su carpeta',
    sql: `
ALTER TABLE doc_documents ADD COLUMN pending_since TEXT;
CREATE INDEX idx_doc_documents_pending ON doc_documents (pending_since);
UPDATE doc_documents
  SET person_id = (SELECT f.person_id FROM doc_folders f WHERE f.id = doc_documents.folder_id)
  WHERE person_id IS NULL AND folder_id IS NOT NULL
    AND EXISTS (SELECT 1 FROM doc_folders f WHERE f.id = doc_documents.folder_id
                AND f.person_id IS NOT NULL AND f.archived_at IS NULL AND f.deleted_at IS NULL);
UPDATE doc_documents SET pending_since = created_at WHERE folder_id IS NULL AND deleted_at IS NULL;`,
  },
]

export const documentBackupTables = ['doc_folders', 'doc_types', 'doc_documents']

/** Versión de los datos de Documentos dentro de la copia (ver `upgradeDocumentsBackup`). */
export const DOCUMENTS_BACKUP_VERSION = 3

/**
 * Copias anteriores:
 * - las de antes del módulo (versión 0) lo traen vacío, y las de la 0.2.0 (versión 1) no
 *   tienen los tipos de serie de la migración 3: se añaden los que falten, que en un alta
 *   nueva crean las migraciones. Las carpetas sin `type_ids_json` toman '[]'.
 * - hasta la 0.3 (versión 2) los documentos iban en carpetas: se aplica lo mismo que la
 *   migración 4 (la persona de su carpeta y la bandeja, «por completar»).
 */
export function upgradeDocumentsBackup(tables: Record<string, Row[]>, fromVersion: number): Record<string, Row[]> {
  let out = tables
  if (fromVersion < 2) {
    const types = out.doc_types ?? []
    const have = new Set(types.map((t) => t.id))
    out = { ...out, doc_types: [...types, ...builtinTypeRows().filter((t) => !have.has(t.id))] }
  }
  if (fromVersion < 3) {
    const folders = new Map((out.doc_folders ?? []).map((f) => [f.id, f]))
    const documents = (out.doc_documents ?? []).map((d) => {
      const next = { ...d }
      const folder = d.folder_id == null ? undefined : folders.get(d.folder_id)
      if (
        d.person_id == null &&
        folder &&
        folder.person_id != null &&
        folder.archived_at == null &&
        folder.deleted_at == null
      ) {
        next.person_id = folder.person_id
      }
      if (d.folder_id == null && d.deleted_at == null && d.pending_since == null) next.pending_since = d.created_at
      return next
    })
    out = { ...out, doc_documents: documents }
  }
  return out
}

/**
 * Al importar: los papeles de una copia de la 0.1 pasan a Documentos (`convertLegacyAttachments`)
 * y, como en una base migrada (migraciones 2 y 4), quedan «por completar» desde su alta.
 * Se puede repetir sin efecto: lo ya convertido deja de coincidir.
 *
 * Solo con copias sin el módulo (versión 0): desde la 0.4 el vehículo y la casa tienen papeles
 * propios, y una foto principal sustituida queda como adjunto; eso no se convierte.
 */
export async function afterDocumentsRestore(tx: Db, fromVersion: number): Promise<void> {
  if (fromVersion > 0) return
  const before = new Set((await tx.query<{ id: string }>('SELECT id FROM doc_documents')).map((r) => r.id))
  if (!(await convertLegacyAttachments(tx))) return
  for (const { id } of await tx.query<{ id: string }>('SELECT id FROM doc_documents WHERE deleted_at IS NULL')) {
    if (!before.has(id)) await tx.run('UPDATE doc_documents SET pending_since = created_at WHERE id = ?', [id])
  }
}
