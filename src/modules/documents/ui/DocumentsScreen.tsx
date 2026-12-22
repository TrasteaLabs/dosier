import { useState } from 'react'
import { listFirstAttachments } from '../../../core/attachments'
import { useDbQuery } from '../../../core/services'
import { useAdd } from '../../../core/ui/AddSheet'
import { Button, Chip, EmptyState, Fab, ListGroup, SectionHeader, SkeletonRows } from '../../../core/ui/components'
import { useScene } from '../../../core/ui/scene'
import { Page, TopAppBar } from '../../../core/ui/TopAppBar'
import { useToday } from '../../../core/ui/today'
import { PersonDot } from '../../inventory/ui/blocks'
import { DOCUMENTS_MODULE, listDocuments, type Document } from '../repo'
import { DocumentRow, useDocMeta, type DocMeta } from './common'

const PERSON_KEY = 'dosier.documentos.persona'

/** Documentos por tipo, en el orden de Ajustes; los que no tienen tipo, al final. */
function byType(docs: Document[], meta: DocMeta) {
  const known = new Set(meta.types.map((t) => t.id))
  const sections = meta.types
    .map((t) => ({ key: t.id, title: t.name, docs: docs.filter((d) => d.typeId === t.id) }))
    .filter((s) => s.docs.length > 0)
  const rest = docs.filter((d) => !d.typeId || !known.has(d.typeId))
  if (rest.length) sections.push({ key: 'none', title: 'Sin tipo', docs: rest })
  return sections
}

/**
 * Documentos (encargo 002): los papeles que no son de ninguna cosa, por tipo y con filtro por
 * persona. Sin carpetas: se añaden con la hoja «Añadir» y se completan en su ficha.
 */
export function DocumentsScreen() {
  const today = useToday()
  const add = useAdd()
  const [personId, setPersonIdState] = useState<string | null>(() => localStorage.getItem(PERSON_KEY))
  const setPersonId = (id: string | null) => {
    setPersonIdState(id)
    try {
      if (id) localStorage.setItem(PERSON_KEY, id)
      else localStorage.removeItem(PERSON_KEY)
    } catch {
      // Sin almacenamiento: solo no se recuerda.
    }
  }
  const { data: meta } = useDocMeta()
  // Una persona que ya no existe no filtra nada.
  const person = meta?.person(personId) ?? null
  useScene({ tint: person?.color ?? null })
  const { data: docs } = useDbQuery(['documents-home', person?.id ?? null], ({ db }) => listDocuments(db, { personId: person?.id }))

  const { data: pages } = useDbQuery(['documents-pages'], ({ db }) => listFirstAttachments(db, DOCUMENTS_MODULE, 'document'))

  const empty = docs && docs.length === 0

  return (
    <>
      <TopAppBar title="Documentos" large />
      <Page withNav withFab>
        {meta && meta.people.length > 0 && (
          <div className="chip-row" role="group" aria-label="De quién">
            <Chip selected={!person} onClick={() => setPersonId(null)}>
              Todos
            </Chip>
            {meta.people.map((p) => (
              <button
                key={p.id}
                type="button"
                className={`chip${person?.id === p.id ? ' chip--selected' : ''}`}
                aria-pressed={person?.id === p.id}
                onClick={() => setPersonId(person?.id === p.id ? null : p.id)}
              >
                <PersonDot person={p} />
                {p.name}
              </button>
            ))}
          </div>
        )}

        {(!docs || !meta) && <SkeletonRows />}
        {/* Sin las personas aún no se sabe si hay filtro: no se da nada por vacío. */}
        {meta && empty && !person && (
          <EmptyState
            icon="description"
            title="Tus papeles, a mano"
            action={
              <Button variant="filled" icon="document_scanner" onClick={() => add({ kind: 'document' })}>
                Añadir el primero
              </Button>
            }
          >
            DNI, recetas, contratos, informes… Hazle una foto o escanéalo; el tipo y de quién es se ponen cuando quieras.
          </EmptyState>
        )}
        {empty && person && (
          <EmptyState
            icon="person"
            title={`Nada de ${person.name} todavía`}
            action={
              <Button variant="tonal" icon="close" onClick={() => setPersonId(null)}>
                Quitar el filtro
              </Button>
            }
          />
        )}

        {docs &&
          meta &&
          byType(docs, meta).map((s) => (
            <section key={s.key} aria-labelledby={`type-${s.key}`}>
              <SectionHeader id={`type-${s.key}`}>{s.title}</SectionHeader>
              <ListGroup label={s.title}>
                {s.docs.map((d) => (
                  <DocumentRow key={d.id} doc={d} page={pages?.get(d.id)} meta={meta} today={today} hidePerson={!!person} />
                ))}
              </ListGroup>
            </section>
          ))}
      </Page>
      {!(empty && !person) && <Fab icon="add" label="Añadir" onClick={() => add({ kind: 'document' })} />}
    </>
  )
}
