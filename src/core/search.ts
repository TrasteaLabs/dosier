import type { Db } from './db/types'
import type { AppModule, SearchEntry, SearchField, SearchHit } from './modules/types'
import { titleFromFileName } from './attachments'
import { normalizeText } from './util'

/**
 * El buscador: cada módulo da todo lo suyo con sus datos (`searchable`) y aquí se decide qué encaja y se dice dónde.
 * En casa hay cientos de fichas, no miles: se leen una vez y se filtra en memoria mientras se escribe.
 */

/** Cuántos resultados de cada módulo se enseñan. Si hay más, se dice. */
export const SEARCH_SHOWN = 50

/** Sin espacios ni signos: la matrícula, el nº de serie o la póliza se escriben de muchas maneras. */
const compact = (text: string) => text.replace(/[^\p{L}\p{N}]/gu, '')
/** Desde qué largo se busca también sin espacios: con menos, encajaría cualquier cosa. */
const COMPACT_MIN = 4

interface Haystack {
  plain: string
  /** Cada palabra sin sus signos: «AB-CD-EF» es «abcdef». */
  words: string
  compact: string
}
const haystack = (text: string): Haystack => {
  const plain = normalizeText(text)
  return { plain, words: plain.replace(/[^\p{L}\p{N} ]/gu, ''), compact: compact(plain) }
}

function has(h: Haystack, term: string): boolean {
  if (h.plain.includes(term)) return true
  const c = compact(term)
  if (c && h.words.includes(c)) return true
  return /\p{N}/u.test(term) && c.length >= COMPACT_MIN && h.compact.includes(c)
}

export interface IndexedEntry {
  hit: SearchHit
  title: Haystack
  /** Lo que ya se lee en su fila sin hacer nada: título y subtítulo. */
  shown: Haystack[]
  fields: { field: SearchField; text: Haystack }[]
}

export function indexEntries(entries: SearchEntry[]): IndexedEntry[] {
  return entries.map(({ fields, ...hit }) => ({
    hit,
    title: haystack(hit.title),
    shown: [hit.title, hit.subtitle ?? ''].map(haystack),
    fields: fields.flatMap((field) => (field.value?.trim() ? [{ field, text: haystack(field.own ? `${field.label} ${field.value}` : field.value) }] : [])),
  }))
}

export interface FoundHit extends SearchHit {
  /** Dónde se ha encontrado, si no está ya a la vista en la fila: «Nº de póliza: 123». */
  where?: string
}

const SNIPPET_WORDS = 12

/** De un texto largo, el trozo donde está lo que se busca. */
function snippet(value: string, terms: string[]): string {
  const words = value.trim().split(/\s+/)
  if (words.length <= SNIPPET_WORDS) return words.join(' ')
  const at = Math.max(0, words.findIndex((w) => terms.some((t) => normalizeText(w).includes(t))))
  const from = Math.min(Math.max(0, at - 3), words.length - SNIPPET_WORDS)
  const to = from + SNIPPET_WORDS
  return `${from > 0 ? '… ' : ''}${words.slice(from, to).join(' ')}${to < words.length ? ' …' : ''}`
}

/** Lo que encaja con todos los términos: antes lo que lo lleva en el título, y al final lo que ya no está. */
export function findEntries(entries: IndexedEntry[], terms: string[]): FoundHit[] {
  if (!terms.length) return []
  const found: { hit: FoundHit; rank: number }[] = []
  for (const e of entries) {
    const missing = terms.filter((t) => !e.shown.some((h) => has(h, t)))
    if (!missing.every((t) => e.fields.some((f) => has(f.text, t)))) continue
    let where: string | undefined
    if (missing.length) {
      const matches = (f: IndexedEntry['fields'][number]) => missing.filter((t) => has(f.text, t))
      const best = e.fields.reduce((a, b) => (matches(b).length > matches(a).length ? b : a))
      where = `${best.field.label}: ${snippet(best.field.value!, matches(best))}`
    }
    found.push({ hit: { ...e.hit, where }, rank: (e.hit.archived ? 2 : 0) + (terms.every((t) => has(e.title, t)) ? 0 : 1) })
  }
  return found.sort((a, b) => a.rank - b.rank).map((f) => f.hit)
}

export type SearchIndex = { id: string; name: string; entries: IndexedEntry[] }[]

export const loadSearchIndex = (modules: AppModule[], db: Db): Promise<SearchIndex> =>
  Promise.all(modules.flatMap((m) => (m.searchable ? [m.searchable(db).then((entries) => ({ id: m.id, name: m.name, entries: indexEntries(entries) }))] : [])))

/** Los nombres de los papeles y las fotos de cada ficha de un tipo, para buscarlos. */
export async function paperFields(db: Db, module: string, type: string): Promise<Map<string, SearchField[]>> {
  const rows = await db.query<{ owner_id: string; kind: string; title: string; file_name: string }>(
    'SELECT owner_id, kind, title, file_name FROM core_attachments WHERE owner_module = ? AND owner_type = ? AND deleted_at IS NULL ORDER BY position, created_at, rowid',
    [module, type],
  )
  const out = new Map<string, SearchField[]>()
  for (const r of rows) {
    const label = r.kind === 'photo' ? 'Foto' : 'Papel'
    const names = r.title === titleFromFileName(r.file_name) ? [r.title] : [r.title, r.file_name]
    out.set(r.owner_id, [...(out.get(r.owner_id) ?? []), ...names.map((value) => ({ label, value }))])
  }
  return out
}
