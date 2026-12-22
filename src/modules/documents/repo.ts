import { isTagColor, type TagColor } from '../../core/colors'
import type { Db, SqlValue } from '../../core/db/types'
import { addLink, linksFrom, linksTo, removeLink, type Ref } from '../../core/links'
import { getPerson, listPeople } from '../../core/people'
import { builtinTypeId, type BuiltinTypeCode } from './builtinTypes'
import { addDays, likeEscape, newId, normalizeText, nowIso, parseJson } from '../../core/util'

export const DOCUMENTS_MODULE = 'documents'

/** Dueño de las páginas (adjuntos del núcleo) de un documento y extremo de sus enlaces. */
export const documentRef = (id: string): Ref => ({ module: DOCUMENTS_MODULE, type: 'document', id })

const clean = (v: string | null | undefined): string | null => {
  const t = v?.trim()
  return t ? t : null
}

/* ─────────────── Carpetas ─────────────── */

export interface Folder {
  id: string
  name: string
  color: TagColor
  icon: string | null
  /** null = carpeta común de la casa. */
  personId: string | null
  /** Tipos de documento que guarda: sirven para proponerla al dar de alta un papel. */
  typeIds: string[]
  position: number
  archived: boolean
}

export interface FolderWithCount extends Folder {
  count: number
}

export interface FolderInput {
  name: string
  color?: TagColor
  icon?: string | null
  personId?: string | null
  typeIds?: string[]
}

interface FolderRow {
  id: string
  name: string
  color: string
  icon: string | null
  person_id: string | null
  type_ids_json: string
  position: number
  archived_at: string | null
}

const folderFromRow = (r: FolderRow): Folder => ({
  id: r.id,
  name: r.name,
  color: isTagColor(r.color) ? r.color : 'blue',
  icon: r.icon,
  personId: r.person_id,
  typeIds: parseJson<string[]>(r.type_ids_json, []),
  position: r.position,
  archived: r.archived_at !== null,
})

/**
 * Nombre de la carpeta física: con el dueño detrás («Salud · Marta») si se indica y el nombre
 * no lo lleva ya, porque en la estantería hay una «Salud» por persona.
 */
export function folderLabel(folder: Pick<Folder, 'name'>, owner?: string | null): string {
  if (!owner || normalizeText(folder.name).includes(normalizeText(owner))) return folder.name
  return `${folder.name} · ${owner}`
}

/** Lo que dice la app al archivar: dónde guardar el papel en la estantería. */
export const filingHint = (folder: Pick<Folder, 'name'>, owner?: string | null) =>
  `Guárdalo en la carpeta «${folderLabel(folder, owner)}»`

const cleanTypeIds = (ids: string[] | undefined) => JSON.stringify([...new Set(ids ?? [])])

export async function getFolder(db: Db, id: string): Promise<Folder | null> {
  const rows = await db.query<FolderRow>('SELECT * FROM doc_folders WHERE id = ? AND deleted_at IS NULL', [id])
  return rows[0] ? folderFromRow(rows[0]) : null
}

/**
 * Carpetas con su número de documentos. Con `personId`, solo las de esa persona o las que
 * tienen algún documento suyo, y el número cuenta solo los suyos.
 */
export async function listFolders(
  db: Db,
  f: { personId?: string; includeArchived?: boolean } = {},
): Promise<FolderWithCount[]> {
  const params: SqlValue[] = []
  let countWhere = 'd.deleted_at IS NULL'
  if (f.personId) {
    countWhere += ' AND d.person_id = ?'
    params.push(f.personId)
  }
  const where = ['f.deleted_at IS NULL']
  if (!f.includeArchived) where.push('f.archived_at IS NULL')
  const rows = await db.query<FolderRow & { count: number }>(
    `SELECT f.*, (SELECT COUNT(*) FROM doc_documents d WHERE d.folder_id = f.id AND ${countWhere}) AS count
     FROM doc_folders f WHERE ${where.join(' AND ')}
     ORDER BY (f.archived_at IS NOT NULL), f.position, f.name COLLATE NOCASE`,
    params,
  )
  const folders = rows.map((r) => ({ ...folderFromRow(r), count: r.count }))
  return f.personId ? folders.filter((x) => x.personId === f.personId || x.count > 0) : folders
}

export async function createFolder(db: Db, input: FolderInput): Promise<string> {
  const name = clean(input.name)
  if (!name) throw new Error('La carpeta necesita un nombre')
  const id = newId()
  const now = nowIso()
  const [{ next }] = await db.query<{ next: number }>(
    'SELECT COALESCE(MAX(position), -1) + 1 AS next FROM doc_folders WHERE deleted_at IS NULL',
  )
  await db.run(
    `INSERT INTO doc_folders (id, name, color, icon, person_id, type_ids_json, position, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      name,
      input.color && isTagColor(input.color) ? input.color : 'blue',
      input.icon ?? null,
      input.personId ?? null,
      cleanTypeIds(input.typeIds),
      next,
      now,
      now,
    ],
  )
  return id
}

export async function updateFolder(db: Db, id: string, patch: Partial<FolderInput>): Promise<void> {
  const current = await getFolder(db, id)
  if (!current) return
  await db.run('UPDATE doc_folders SET name = ?, color = ?, icon = ?, person_id = ?, type_ids_json = ?, updated_at = ? WHERE id = ?', [
    clean(patch.name) ?? current.name,
    patch.color && isTagColor(patch.color) ? patch.color : current.color,
    patch.icon === undefined ? current.icon : patch.icon,
    patch.personId === undefined ? current.personId : patch.personId,
    cleanTypeIds(patch.typeIds ?? current.typeIds),
    nowIso(),
    id,
  ])
}

export async function reorderFolders(db: Db, orderedIds: string[]): Promise<void> {
  await db.transaction(async (tx) => {
    const now = nowIso()
    for (const [index, id] of orderedIds.entries()) {
      await tx.run('UPDATE doc_folders SET position = ?, updated_at = ? WHERE id = ?', [index, now, id])
    }
  })
}

/** Las carpetas no se borran: se archivan, con sus documentos dentro. */
export async function setFolderArchived(db: Db, id: string, archived: boolean): Promise<void> {
  const now = nowIso()
  await db.run('UPDATE doc_folders SET archived_at = ?, updated_at = ? WHERE id = ?', [archived ? now : null, now, id])
}

/**
 * Carpeta que se propone para un papel según su tipo y su persona: la de esa persona que
 * guarda ese tipo y, si no hay, la común que lo guarda. Las archivadas no cuentan.
 */
export function suggestFolder(folders: Folder[], typeId: string | null, personId: string | null): string | null {
  if (!typeId) return null
  const holding = folders.filter((f) => !f.archived && f.typeIds.includes(typeId))
  const own = personId ? holding.find((f) => f.personId === personId) : undefined
  return (own ?? holding.find((f) => f.personId === null))?.id ?? null
}

export interface FolderTemplate {
  key: string
  name: string
  icon: string
  /** Para cada persona, para la casa (común) o para ambas. */
  scope: 'person' | 'common' | 'both'
  types: BuiltinTypeCode[]
}

/** Carpetas que se sugieren al organizar la estantería: unas por persona y otras de la casa. */
export const FOLDER_TEMPLATES: FolderTemplate[] = [
  { key: 'health', name: 'Salud', icon: 'heart-pulse', scope: 'person', types: ['medical_report', 'lab_test', 'prescription'] },
  { key: 'id', name: 'Identificación y trámites', icon: 'id-card', scope: 'person', types: ['identification', 'certificate'] },
  { key: 'work', name: 'Trabajo', icon: 'briefcase', scope: 'person', types: ['payslip'] },
  { key: 'studies', name: 'Estudios', icon: 'graduation-cap', scope: 'person', types: ['academic'] },
  { key: 'bank', name: 'Banco', icon: 'piggy-bank', scope: 'both', types: ['bank'] },
  { key: 'home', name: 'Vivienda', icon: 'house', scope: 'common', types: ['deed'] },
  { key: 'utilities', name: 'Suministros', icon: 'zap', scope: 'common', types: ['invoice'] },
  { key: 'insurance', name: 'Seguros', icon: 'shield', scope: 'common', types: ['insurance'] },
  { key: 'tax', name: 'Impuestos', icon: 'landmark', scope: 'common', types: ['tax'] },
  { key: 'contracts', name: 'Contratos', icon: 'file-signature', scope: 'common', types: ['contract'] },
  { key: 'vehicles', name: 'Vehículos', icon: 'car', scope: 'common', types: [] },
]

/** Plantillas que tienen sentido para una persona (personId) o para la casa (null). */
export const templatesFor = (personId: string | null) =>
  FOLDER_TEMPLATES.filter((t) => t.scope === 'both' || t.scope === (personId ? 'person' : 'common'))

/**
 * Crea las carpetas de esas plantillas para una persona (con su color) o comunes. Se salta
 * las que ya existen con ese nombre para el mismo dueño. Devuelve los ids creados.
 */
export async function createSuggestedFolders(db: Db, personId: string | null, keys: string[]): Promise<string[]> {
  const person = personId ? await getPerson(db, personId) : null
  const existing = (await listFolders(db, { includeArchived: true })).filter((f) => f.personId === personId)
  const taken = new Set(existing.map((f) => normalizeText(f.name)))
  const created: string[] = []
  for (const t of FOLDER_TEMPLATES) {
    if (!keys.includes(t.key) || taken.has(normalizeText(t.name))) continue
    created.push(
      await createFolder(db, {
        name: t.name,
        icon: t.icon,
        personId,
        color: person?.color ?? 'blue',
        typeIds: t.types.map(builtinTypeId),
      }),
    )
    taken.add(normalizeText(t.name))
  }
  return created
}

/* ─────────────── Tipos ─────────────── */

export interface DocType {
  id: string
  code: string | null
  name: string
  icon: string
  builtin: boolean
  position: number
}

interface TypeRow {
  id: string
  code: string | null
  name: string
  icon: string
  builtin: number
  position: number
}

const typeFromRow = (r: TypeRow): DocType => ({ ...r, builtin: r.builtin === 1 })

/** Tipos por orden: los de serie y los propios, con «Otro» al final. */
export async function listTypes(db: Db): Promise<DocType[]> {
  const rows = await db.query<TypeRow>(
    'SELECT id, code, name, icon, builtin, position FROM doc_types WHERE deleted_at IS NULL ORDER BY position, name COLLATE NOCASE',
  )
  return rows.map(typeFromRow)
}

export async function createType(db: Db, name: string, icon = 'file'): Promise<string> {
  const trimmed = clean(name)
  if (!trimmed) throw new Error('El tipo necesita un nombre')
  const id = newId()
  const now = nowIso()
  // Los propios van detrás de los de serie y antes de «Otro» (position 1000).
  const [{ next }] = await db.query<{ next: number }>(
    'SELECT COALESCE(MAX(position), 99) + 1 AS next FROM doc_types WHERE builtin = 0 AND deleted_at IS NULL',
  )
  await db.run(
    'INSERT INTO doc_types (id, code, name, icon, builtin, position, created_at, updated_at) VALUES (?, NULL, ?, ?, 0, ?, ?, ?)',
    [id, trimmed, icon, next, now, now],
  )
  return id
}

export async function updateType(db: Db, id: string, patch: { name?: string; icon?: string }): Promise<void> {
  const rows = await db.query<TypeRow>('SELECT * FROM doc_types WHERE id = ? AND deleted_at IS NULL', [id])
  const current = rows[0]
  if (!current) return
  await db.run('UPDATE doc_types SET name = ?, icon = ?, updated_at = ? WHERE id = ?', [
    clean(patch.name) ?? current.name,
    patch.icon ?? current.icon,
    nowIso(),
    id,
  ])
}

/** Borrado lógico de un tipo propio (los de serie no se quitan). Sus documentos guardan la referencia y salen sin tipo. */
export async function removeType(db: Db, id: string): Promise<void> {
  const now = nowIso()
  await db.run('UPDATE doc_types SET deleted_at = ?, updated_at = ? WHERE id = ? AND builtin = 0', [now, now, id])
}

export async function restoreType(db: Db, id: string): Promise<void> {
  await db.run('UPDATE doc_types SET deleted_at = NULL, updated_at = ? WHERE id = ?', [nowIso(), id])
}

/* ─────────────── Documentos ─────────────── */

export interface KeyField {
  label: string
  value: string
}

export interface Document {
  id: string
  title: string
  /** Carpeta de la 0.2 y la 0.3. Ya no se usa en pantalla (decisión 0015), pero se conserva. */
  folderId: string | null
  typeId: string | null
  personId: string | null
  documentDate: string | null
  issuer: string | null
  expiresOn: string | null
  keyData: KeyField[]
  notes: string | null
  /** «Por completar» desde esta fecha, o null. Solo la ponen el alta rápida y «Completar luego». */
  pendingSince: string | null
  createdAt: string
  updatedAt: string
}

/** Datos editables. El título puede ir vacío: un papel guardado solo con su foto no lleva uno inventado. */
export interface DocumentInput {
  title: string
  folderId?: string | null
  typeId?: string | null
  /** Sin indicar (undefined), la de la carpeta. null = de nadie en concreto. */
  personId?: string | null
  documentDate?: string | null
  issuer?: string | null
  expiresOn?: string | null
  keyData?: KeyField[]
  notes?: string | null
}

interface DocumentRow {
  id: string
  title: string
  folder_id: string | null
  type_id: string | null
  person_id: string | null
  document_date: string | null
  issuer: string | null
  expires_on: string | null
  key_data_json: string
  notes: string | null
  pending_since?: string | null
  created_at: string
  updated_at: string
}

const documentFromRow = (r: DocumentRow): Document => ({
  id: r.id,
  title: r.title,
  folderId: r.folder_id,
  typeId: r.type_id,
  personId: r.person_id,
  documentDate: r.document_date,
  issuer: r.issuer,
  expiresOn: r.expires_on,
  keyData: parseJson<KeyField[]>(r.key_data_json, []),
  notes: r.notes,
  pendingSince: r.pending_since ?? null,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
})

const cleanKeyData = (data: KeyField[] | undefined): KeyField[] =>
  (data ?? []).map((f) => ({ label: f.label.trim(), value: f.value.trim() })).filter((f) => f.label && f.value)

export function buildDocumentSearchText(d: DocumentInput): string {
  return normalizeText(
    [d.title, d.issuer, d.notes, ...cleanKeyData(d.keyData).map((f) => `${f.label} ${f.value}`)].filter(Boolean).join(' '),
  )
}

/** Del más reciente al más antiguo: por la fecha del documento o, si no tiene, la de alta. */
const NEWEST_FIRST = 'ORDER BY COALESCE(document_date, substr(created_at, 1, 10)) DESC, created_at DESC'

export async function getDocument(db: Db, id: string): Promise<Document | null> {
  const rows = await db.query<DocumentRow>('SELECT * FROM doc_documents WHERE id = ? AND deleted_at IS NULL', [id])
  return rows[0] ? documentFromRow(rows[0]) : null
}

export interface DocumentFilter {
  /** Una carpeta (las de la 0.3), o null para los que no tienen. Sin indicar, todos. */
  folderId?: string | null
  typeId?: string
  personId?: string
}

export async function listDocuments(db: Db, f: DocumentFilter = {}): Promise<Document[]> {
  const where = ['deleted_at IS NULL']
  const params: SqlValue[] = []
  if (f.folderId === null) where.push('folder_id IS NULL')
  else if (f.folderId !== undefined) {
    where.push('folder_id = ?')
    params.push(f.folderId)
  }
  if (f.typeId) {
    where.push('type_id = ?')
    params.push(f.typeId)
  }
  if (f.personId) {
    where.push('person_id = ?')
    params.push(f.personId)
  }
  const rows = await db.query<DocumentRow>(`SELECT * FROM doc_documents WHERE ${where.join(' AND ')} ${NEWEST_FIRST}`, params)
  return rows.map(documentFromRow)
}

/** Documentos por completar (la antigua bandeja de entrada), el más antiguo primero. */
export async function listPendingDocuments(db: Db, personId?: string): Promise<Document[]> {
  const rows = await db.query<DocumentRow>(
    `SELECT * FROM doc_documents WHERE deleted_at IS NULL AND pending_since IS NOT NULL
     ${personId ? 'AND person_id = ?' : ''} ORDER BY pending_since, created_at`,
    personId ? [personId] : [],
  )
  return rows.map(documentFromRow)
}

/** Los últimos documentos dados de alta. */
export async function listRecentDocuments(db: Db, limit: number): Promise<Document[]> {
  const rows = await db.query<DocumentRow>(
    'SELECT * FROM doc_documents WHERE deleted_at IS NULL ORDER BY created_at DESC LIMIT ?',
    [limit],
  )
  return rows.map(documentFromRow)
}

/** «Listo»: el documento deja de estar por completar. */
export async function markDocumentDone(db: Db, id: string): Promise<void> {
  await db.run(
    'UPDATE doc_documents SET pending_since = NULL, updated_at = ? WHERE id = ? AND pending_since IS NOT NULL',
    [nowIso(), id],
  )
}

/** Vuelve a dejarlo por completar (el «Deshacer» de «Listo»). */
export async function markDocumentPending(db: Db, id: string, since: string): Promise<void> {
  await db.run('UPDATE doc_documents SET pending_since = ?, updated_at = ? WHERE id = ?', [since, nowIso(), id])
}

async function resolvePerson(db: Db, input: Pick<DocumentInput, 'personId' | 'folderId'>): Promise<string | null> {
  if (input.personId !== undefined) return input.personId
  return input.folderId ? ((await getFolder(db, input.folderId))?.personId ?? null) : null
}

function documentParams(d: DocumentInput, personId: string | null) {
  return [
    clean(d.title) ?? '',
    d.folderId ?? null,
    d.typeId ?? null,
    personId,
    d.documentDate || null,
    clean(d.issuer),
    d.expiresOn || null,
    JSON.stringify(cleanKeyData(d.keyData)),
    clean(d.notes),
    buildDocumentSearchText(d),
  ]
}

/**
 * Da de alta un documento. Con `pending`, queda «por completar» (el alta rápida sin título o
 * «Completar luego»: lo decide quien lo guarda, nunca cuántos datos tiene).
 */
export async function createDocument(db: Db, input: DocumentInput, opts: { pending?: boolean } = {}): Promise<string> {
  const id = newId()
  const now = nowIso()
  const values = documentParams(input, await resolvePerson(db, input))
  await db.run(
    `INSERT INTO doc_documents (id, title, folder_id, type_id, person_id, document_date, issuer, expires_on,
      key_data_json, notes, search_text, pending_since, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, ...values, opts.pending ? now : null, now, now],
  )
  return id
}

/**
 * Cambia los datos indicados en `input`; lo que viene sin indicar (undefined) se conserva.
 * No toca la marca de «por completar»: solo la quita «Listo».
 */
export async function updateDocument(db: Db, id: string, input: Partial<DocumentInput>): Promise<void> {
  const current = await getDocument(db, id)
  if (!current) return
  const merged: DocumentInput = { ...current, ...Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined)) }
  await db.run(
    `UPDATE doc_documents SET title = ?, folder_id = ?, type_id = ?, person_id = ?, document_date = ?, issuer = ?,
      expires_on = ?, key_data_json = ?, notes = ?, search_text = ?, updated_at = ? WHERE id = ?`,
    [...documentParams(merged, merged.personId ?? null), nowIso(), id],
  )
}

/**
 * Archiva un documento en una carpeta (o lo devuelve a la bandeja con null). Si no tenía
 * persona, toma la de la carpeta. Devuelve la carpeta, para decir dónde guardar el papel.
 * Con `restore` (deshacer) deja la persona exactamente como estaba, aunque fuera ninguna.
 */
export async function fileDocument(
  db: Db,
  id: string,
  folderId: string | null,
  restore?: { personId: string | null },
): Promise<Folder | null> {
  const folder = folderId ? await getFolder(db, folderId) : null
  if (folderId && !folder) throw new Error('La carpeta no existe')
  await db.run(
    restore
      ? 'UPDATE doc_documents SET folder_id = ?, person_id = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL'
      : `UPDATE doc_documents SET folder_id = ?, person_id = COALESCE(person_id, ?), updated_at = ?
     WHERE id = ? AND deleted_at IS NULL`,
    [folderId, restore ? restore.personId : (folder?.personId ?? null), nowIso(), id],
  )
  return folder
}

/** Borrado lógico. Devuelve la marca de borrado, para poder deshacerlo. */
export async function removeDocument(db: Db, id: string): Promise<string> {
  const now = nowIso()
  await db.run('UPDATE doc_documents SET deleted_at = ?, updated_at = ? WHERE id = ?', [now, now, id])
  return now
}

export async function restoreDocument(db: Db, id: string): Promise<void> {
  await db.run('UPDATE doc_documents SET deleted_at = NULL, updated_at = ? WHERE id = ?', [nowIso(), id])
}

/* ─────────────── Enlaces ─────────────── */

export const linkDocument = (db: Db, id: string, target: Ref) => addLink(db, documentRef(id), target)

/** Quita el enlace (borrado lógico) entre un documento y una ficha. */
export async function unlinkDocument(db: Db, id: string, target: Ref): Promise<void> {
  for (const l of await linksFrom(db, documentRef(id))) {
    if (l.to.module === target.module && l.to.type === target.type && l.to.id === target.id) await removeLink(db, l.id)
  }
}

/** Fichas a las que está enlazado un documento. */
export async function documentLinks(db: Db, id: string): Promise<Ref[]> {
  return (await linksFrom(db, documentRef(id))).map((l) => l.to)
}

/** Documentos enlazados a una ficha (el coche, Mi casa…), del más reciente al más antiguo. */
export async function documentsLinkedTo(db: Db, target: Ref): Promise<Document[]> {
  const ids = (await linksTo(db, target, DOCUMENTS_MODULE, 'document')).map((l) => l.from.id)
  if (!ids.length) return []
  const rows = await db.query<DocumentRow>(
    `SELECT * FROM doc_documents WHERE deleted_at IS NULL AND id IN (${ids.map(() => '?').join(', ')}) ${NEWEST_FIRST}`,
    ids,
  )
  return rows.map(documentFromRow)
}

/**
 * Carpeta que se propone al añadir un documento desde una ficha: la que más documentos
 * enlazados a ella tiene (sin contar la bandeja ni las archivadas), o null.
 */
export async function proposedFolderFor(db: Db, target: Ref): Promise<string | null> {
  const counts = new Map<string, number>()
  for (const d of await documentsLinkedTo(db, target)) {
    if (d.folderId) counts.set(d.folderId, (counts.get(d.folderId) ?? 0) + 1)
  }
  const active = new Set((await listFolders(db)).map((f) => f.id))
  let best: string | null = null
  for (const [id, n] of counts) if (active.has(id) && (best === null || n > counts.get(best)!)) best = id
  return best
}

/* ─────────────── Lo que vence (Inicio) y buscador ─────────────── */

/** Documentos que caducan dentro de `days` días, incluidos los ya caducados. */
export async function expiringDocuments(db: Db, today: string, days: number): Promise<Document[]> {
  const rows = await db.query<DocumentRow>(
    `SELECT * FROM doc_documents WHERE deleted_at IS NULL AND expires_on IS NOT NULL AND expires_on <= ?
     ORDER BY expires_on`,
    [addDays(today, days)],
  )
  return rows.map(documentFromRow)
}

/**
 * Busca por título, emisor, datos clave y notas, y también por el nombre del tipo, de la
 * carpeta y de la persona («seguro coche»). Cada término debe aparecer en alguno.
 */
export async function searchDocuments(db: Db, terms: string[]): Promise<Document[]> {
  if (!terms.length) return []
  // Tipos, carpetas y personas son pocos: se comparan en JS, donde sí se ignoran las tildes.
  const [types, folders, people] = await Promise.all([listTypes(db), listFolders(db, { includeArchived: true }), listPeople(db)])
  const where = ['deleted_at IS NULL']
  const params: SqlValue[] = []
  const idsMatching = <T extends { id: string; name: string }>(list: T[], t: string) =>
    list.filter((x) => normalizeText(x.name).includes(t)).map((x) => x.id)
  for (const t of terms) {
    const alt = [`search_text LIKE ? ESCAPE '\\'`]
    params.push(`%${likeEscape(t)}%`)
    for (const [column, ids] of [
      ['type_id', idsMatching(types, t)],
      ['folder_id', idsMatching(folders, t)],
      ['person_id', idsMatching(people, t)],
    ] as const) {
      if (!ids.length) continue
      alt.push(`${column} IN (${ids.map(() => '?').join(', ')})`)
      params.push(...ids)
    }
    where.push(`(${alt.join(' OR ')})`)
  }
  const rows = await db.query<DocumentRow>(`SELECT * FROM doc_documents WHERE ${where.join(' AND ')} ${NEWEST_FIRST} LIMIT 50`, params)
  return rows.map(documentFromRow)
}
