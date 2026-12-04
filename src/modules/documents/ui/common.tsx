import './documents.css'
import { displayName, formatDate, relativeDays } from '../../../core/format'
import { listPeople, type Person } from '../../../core/people'
import { useDbQuery } from '../../../core/services'
import { ColorTag } from '../../../core/ui/ColorPicker'
import { ListItem } from '../../../core/ui/components'
import { iconFor } from '../../../core/ui/icons'
import { CameraSource, canScan, pickFile, scanDocument, takePhoto, type PickedFile } from '../../../core/ui/pickers'
import { daysBetween } from '../../../core/util'
import { listTypes, type Document, type DocType } from '../repo'

/** Con cuánta antelación se avisa de que un documento caduca. */
export const EXPIRY_NOTICE_DAYS = 60

/** Desde cuántos días antes de caducar pide atención (el tono cálido), como en Inicio. */
export const ATTENTION_DAYS = 30

/** Tipos y personas, para mostrar los documentos. */
export function useDocMeta() {
  return useDbQuery(['doc-meta'], async ({ db }) => {
    const [types, people] = await Promise.all([listTypes(db), listPeople(db)])
    return {
      types,
      people,
      type: (id: string | null) => types.find((t) => t.id === id),
      person: (id: string | null) => people.find((p) => p.id === id),
    }
  })
}

export type DocMeta = NonNullable<ReturnType<typeof useDocMeta>['data']>

export const typeIcon = (t: Pick<DocType, 'icon'> | undefined) => iconFor(t?.icon, 'description')

/** Tono de una caducidad: vencida, a punto de vencer o tranquila. */
export function expiryTone(date: string | null, today: string): 'error' | 'warning' | 'ok' | 'none' {
  if (!date) return 'none'
  const d = daysBetween(today, date)
  return d < 0 ? 'error' : d <= ATTENTION_DAYS ? 'warning' : 'ok'
}

export function expiryText(date: string, today: string) {
  return date < today ? `Caducó ${relativeDays(date, today)}` : `Caduca ${relativeDays(date, today)}`
}

export function PersonTag({ person }: { person: Person | undefined }) {
  return person ? <ColorTag color={person.color}>{person.name}</ColorTag> : null
}

/**
 * Fila de un documento (DESIGN.md › Fila de documento): su tipo, el título, la línea de datos (qué es · de quién ·
 * cuándo vence) y, a la derecha, la fecha de caducidad si la tiene. Si vence en 30 días o menos o ya venció, se dice en la línea.
 */
export function DocumentRow({ doc, meta, today }: { doc: Document; meta: DocMeta; today: string }) {
  const type = meta.type(doc.typeId)
  const tone = expiryTone(doc.expiresOn, today)
  const line = [type?.name, meta.person(doc.personId)?.name].filter(Boolean).join(' · ')
  const warn = doc.expiresOn && (tone === 'error' || tone === 'warning')
  return (
    <ListItem
      to={`/documentos/${doc.id}`}
      leading={typeIcon(type)}
      leadingTone={tone === 'error' ? 'error' : tone === 'warning' ? 'warning' : 'secondary'}
      headline={displayName(doc.title, doc.createdAt, 'm')}
      supporting={
        line || warn ? (
          <>
            {line}
            {warn && (
              <span className={tone === 'error' ? 'data-line__overdue' : 'data-line__attention'}>
                {line && ' · '}
                {expiryText(doc.expiresOn!, today)}
              </span>
            )}
          </>
        ) : undefined
      }
      trailing={doc.expiresOn ? <span className="tnum">{formatDate(doc.expiresOn)}</span> : undefined}
    />
  )
}

/* ─────────── Páginas ─────────── */

export type PageSource = 'scan' | 'camera' | 'gallery' | 'file'

/** Abre el escáner, la cámara, la galería o el selector de archivos. null si se cancela. */
export function pickPage(how: PageSource): Promise<PickedFile | null> {
  if (how === 'scan') return scanDocument()
  if (how === 'file') return pickFile()
  return takePhoto(how === 'camera' ? CameraSource.Camera : CameraSource.Photos)
}

/** Opciones para añadir páginas: escanear primero (en el móvil), luego foto, galería y archivo. */
export function PageSourceItems({ onChoose }: { onChoose: (how: PageSource) => void }) {
  return (
    <>
      {canScan() && (
        <ListItem leading="document_scanner" leadingTone="primary" headline="Escanear" supporting="Recorta y junta varias páginas en un PDF" onClick={() => onChoose('scan')} />
      )}
      <ListItem leading="photo_camera" leadingTone="primary" headline="Hacer una foto" onClick={() => onChoose('camera')} />
      <ListItem leading="image" leadingTone="primary" headline="Elegir de la galería" onClick={() => onChoose('gallery')} />
      <ListItem leading="description" leadingTone="primary" headline="Elegir un archivo" supporting="PDF o imagen" onClick={() => onChoose('file')} />
    </>
  )
}
