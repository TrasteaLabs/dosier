import { useState } from 'react'
import { addFiles, formatBytes, isImage, listAttachments, moveAttachment, removeAttachment, restoreAttachment, updateAttachment, type Attachment } from '../../../core/attachments'
import { pagesToSend } from '../../../core/send'
import { useDbMutation, useDbQuery, useServices } from '../../../core/services'
import { useSeen, useThumbnailUrl } from '../../../core/ui/thumbnails'
import { Button, IconButton, ListItem, SectionHeader } from '../../../core/ui/components'
import { Dialog, useConfirm } from '../../../core/ui/Dialog'
import { FieldSheet } from '../../../core/ui/editSheets'
import { PhotoViewer } from '../../../core/ui/PhotoViewer'
import { pickPapers, scannerNotReady, type HowToPick, type PickedFile } from '../../../core/ui/pickers'
import { useSend } from '../../../core/ui/useSend'
import { useSnackbar } from '../../../core/ui/Snackbar'
import { Icon } from '../../../core/ui/symbols/Icon'
import { documentRef } from '../repo'
import { PageSourceItems } from './common'

/** Las páginas son adjuntos del núcleo del documento, con este tipo. */
export const PAGE_KIND = 'page'

/** Las páginas de un documento, en su orden. */
export function usePages(documentId: string) {
  const owner = documentRef(documentId)
  return useDbQuery(['attachments', owner.module, owner.type, owner.id], ({ db }) => listAttachments(db, owner))
}

function PageThumb({ page, onOpen, onOptions }: { page: Attachment; onOpen: () => void; onOptions: () => void }) {
  const [ref, seen] = useSeen<HTMLLIElement>()
  const url = useThumbnailUrl(page, seen)
  return (
    <li ref={ref} className="page-item">
      <button type="button" className="page-thumb" onClick={onOpen} aria-label={`Abrir ${page.title}`}>
        {url ? <img src={url} alt="" decoding="async" /> : <Icon name="description" size="xl" />}
        {!isImage(page) && <span className="page-thumb__label">PDF · {formatBytes(page.sizeBytes)}</span>}
      </button>
      <IconButton icon="more_horiz" label={`Opciones de ${page.title}`} className="page-item__options" onClick={onOptions} />
    </li>
  )
}

/** Las páginas de un documento: al tocar una se abre; enviarla, renombrarla, ordenarla o quitarla, en sus opciones. */
export function PagesSection({ documentId, title }: { documentId: string; title: string }) {
  const { files } = useServices()
  const snackbar = useSnackbar()
  const confirm = useConfirm()
  const send = useSend()
  const owner = documentRef(documentId)
  const { data: pages = [] } = usePages(documentId)
  const [sheet, setSheet] = useState<'add' | 'options' | 'name' | null>(null)
  const [viewing, setViewing] = useState<Attachment | null>(null)
  /** La página de las opciones. Se queda al cerrar la hoja, para que no se vacíe mientras se va. */
  const [chosen, setChosen] = useState<Attachment | null>(null)
  // Todas o ninguna: si una falla, reintentar no repite las que sí entraron.
  const add = useDbMutation(
    ({ db, files }, picked: PickedFile[]) =>
      db.transaction((tx) => addFiles(tx, files, owner, picked.map((p) => ({ ...p, title: p.defaultTitle })), { kind: () => PAGE_KIND })),
    null,
  )
  const rename = useDbMutation(({ db }, p: { id: string; title: string }) => updateAttachment(db, p.id, { title: p.title }))
  const move = useDbMutation(({ db }, p: { id: string; by: -1 | 1 }) => moveAttachment(db, p.id, p.by))
  const remove = useDbMutation(({ db }, id: string) => removeAttachment(db, id))
  const undoRemove = useDbMutation(({ db }, id: string) => restoreAttachment(db, id))
  const close = () => setSheet(null)
  const index = pages.findIndex((p) => p.id === chosen?.id)

  async function choose(how: HowToPick) {
    close()
    try {
      const picked = await pickPapers(how, () => snackbar('Preparando la foto…'))
      if (!picked.length) return
      await add.mutateAsync(picked)
      snackbar(picked.length === 1 ? 'Página añadida' : `${picked.length} páginas añadidas`)
    } catch (e) {
      snackbar(scannerNotReady(e) ?? 'No se pudo añadir la página')
    }
  }

  const openOutside = (page: Attachment) => files.open(page.storagePath, page.mimeType).catch(() => snackbar('No hay ninguna app para abrir este archivo'))

  async function del(page: Attachment) {
    close()
    if (!(await confirm({ title: '¿Quitar esta página?', message: `«${page.title}» dejará de verse en el documento.`, confirmLabel: 'Quitar', destructive: true }))) return
    await remove.mutateAsync(page.id)
    snackbar('Página quitada', { label: 'Deshacer', onClick: () => undoRemove.mutate(page.id) })
  }

  return (
    <section aria-labelledby={`pages-${documentId}`}>
      <SectionHeader id={`pages-${documentId}`} action={<Button variant="text" icon="add" onClick={() => setSheet('add')}>Añadir</Button>}>
        {pages.length > 1 ? `Páginas · ${pages.length}` : 'Páginas'}
      </SectionHeader>
      {pages.length === 0 ? (
        <button type="button" className="attachments-empty" onClick={() => setSheet('add')}>
          <Icon name="photo_camera" size="m" />
          <span>Escanea el papel o elige el PDF</span>
        </button>
      ) : (
        <ul className="page-grid">
          {pages.map((p) => (
            <PageThumb
              key={p.id}
              page={p}
              onOpen={() => (isImage(p) ? setViewing(p) : void openOutside(p))}
              onOptions={() => {
                setChosen(p)
                setSheet('options')
              }}
            />
          ))}
        </ul>
      )}

      <Dialog open={sheet === 'add'} onClose={close} title="Añadir página" sheet>
        <ul className="sheet-list">
          <PageSourceItems onChoose={choose} />
        </ul>
      </Dialog>

      <Dialog open={sheet === 'options'} onClose={close} title={chosen?.title ?? ''} sheet>
        {chosen && (
          <ul className="sheet-list">
            <ListItem
              leading="share"
              leadingTone="primary"
              headline="Enviar"
              supporting={pages.length > 1 ? 'Solo esta página' : undefined}
              onClick={() => {
                close()
                void send([pagesToSend(title, pages)[index] ?? chosen])
              }}
            />
            <ListItem leading="edit" headline="Cambiar el nombre" onClick={() => setSheet('name')} />
            {index > 0 && (
              <ListItem
                leading="arrow_back"
                headline="Poner antes"
                onClick={() => {
                  close()
                  move.mutate({ id: chosen.id, by: -1 })
                }}
              />
            )}
            {index >= 0 && index < pages.length - 1 && (
              <ListItem
                leading="arrow_forward"
                headline="Poner después"
                onClick={() => {
                  close()
                  move.mutate({ id: chosen.id, by: 1 })
                }}
              />
            )}
            <ListItem leading="delete" leadingTone="error" headline="Quitar" onClick={() => del(chosen)} />
          </ul>
        )}
      </Dialog>

      <FieldSheet
        open={sheet === 'name'}
        onClose={close}
        title="Nombre de la página"
        fields={[{ key: 'title', label: 'Nombre' }]}
        initial={{ title: chosen?.title ?? '' }}
        onSave={(v) => rename.mutateAsync({ id: chosen!.id, title: v.title })}
      />

      <PhotoViewer photo={viewing} onClose={() => setViewing(null)} />
    </section>
  )
}
