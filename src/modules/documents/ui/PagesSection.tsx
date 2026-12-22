import { useState } from 'react'
import { addAttachment, formatBytes, isImage, listAttachments, removeAttachment, restoreAttachment, titleFromFileName, type Attachment } from '../../../core/attachments'
import type { Db } from '../../../core/db/types'
import type { FileStore } from '../../../core/files/types'
import { useDbMutation, useDbQuery, useServices } from '../../../core/services'
import { useThumbnailUrl } from '../../../core/ui/thumbnails'
import { Button, SectionHeader } from '../../../core/ui/components'
import { Dialog, useConfirm } from '../../../core/ui/Dialog'
import { scannerNotReady, type PickedFile } from '../../../core/ui/pickers'
import { useSnackbar } from '../../../core/ui/Snackbar'
import { Icon } from '../../../core/ui/symbols/Icon'
import { documentRef } from '../repo'
import { pickPage, PageSourceItems, type PageSource } from './common'

/** Las páginas son adjuntos del núcleo del documento, con este tipo. */
export const PAGE_KIND = 'page'

export async function addPages(db: Db, files: FileStore, documentId: string, picked: PickedFile[]) {
  for (const p of picked) {
    await addAttachment(db, files, {
      owner: documentRef(documentId),
      kind: PAGE_KIND,
      title: p.defaultTitle ?? titleFromFileName(p.fileName),
      fileName: p.fileName,
      mimeType: p.mimeType,
      source: p.source,
    })
  }
}

function PageThumb({ page, onOpen }: { page: Attachment; onOpen: () => void }) {
  const url = useThumbnailUrl(page)
  return (
    <button type="button" className="page-thumb" onClick={onOpen} aria-label={`Ver ${page.title}`}>
      {url ? <img src={url} alt="" loading="lazy" decoding="async" /> : <Icon name="description" size="xl" />}
      {!isImage(page) && <span className="page-thumb__label">PDF · {formatBytes(page.sizeBytes)}</span>}
    </button>
  )
}

/** Visor de las páginas de un documento, con botón para añadir más. */
export function PagesSection({ documentId }: { documentId: string }) {
  const { files } = useServices()
  const snackbar = useSnackbar()
  const confirm = useConfirm()
  const owner = documentRef(documentId)
  const { data: pages = [] } = useDbQuery(['attachments', owner.module, owner.type, owner.id], ({ db }) => listAttachments(db, owner))
  const [sheet, setSheet] = useState(false)
  // Al pulsar una página se abre aquí: las fotos se ven; los PDF, con la app que haya para ellos.
  const [viewing, setViewing] = useState<{ page: Attachment; url?: string } | null>(null)
  const add = useDbMutation(({ db, files }, picked: PickedFile) => addPages(db, files, documentId, [picked]), null)
  const remove = useDbMutation(({ db }, id: string) => removeAttachment(db, id))
  const undoRemove = useDbMutation(({ db }, id: string) => restoreAttachment(db, id))

  async function choose(how: PageSource) {
    setSheet(false)
    try {
      const picked = await pickPage(how)
      if (!picked) return
      await add.mutateAsync(picked)
      snackbar('Página añadida')
    } catch (e) {
      snackbar(scannerNotReady(e) ?? 'No se pudo añadir la página')
    }
  }

  async function open(page: Attachment) {
    try {
      setViewing({ page, url: isImage(page) ? await files.displayUrl(page.storagePath, page.mimeType) : undefined })
    } catch {
      snackbar('No se pudo abrir la página')
    }
  }

  const openOutside = (page: Attachment) => files.open(page.storagePath, page.mimeType).catch(() => snackbar('No hay ninguna app para abrir este archivo'))

  async function del(page: Attachment) {
    if (!(await confirm({ title: '¿Quitar esta página?', message: `«${page.title}» dejará de verse en el documento.`, confirmLabel: 'Quitar', destructive: true }))) return
    setViewing(null)
    await remove.mutateAsync(page.id)
    snackbar('Página quitada', { label: 'Deshacer', onClick: () => undoRemove.mutate(page.id) })
  }

  return (
    <section aria-labelledby={`pages-${documentId}`}>
      <SectionHeader id={`pages-${documentId}`} action={<Button variant="text" icon="add" onClick={() => setSheet(true)}>Añadir</Button>}>
        {pages.length > 1 ? `Páginas · ${pages.length}` : 'Páginas'}
      </SectionHeader>
      {pages.length === 0 ? (
        <button type="button" className="attachments-empty" onClick={() => setSheet(true)}>
          <Icon name="photo_camera" size="m" />
          <span>Escanea el papel o elige el PDF</span>
        </button>
      ) : (
        <div className="page-grid">
          {pages.map((p) => (
            <PageThumb key={p.id} page={p} onOpen={() => open(p)} />
          ))}
        </div>
      )}

      <Dialog open={sheet} onClose={() => setSheet(false)} title="Añadir página" sheet>
        <ul className="sheet-list">
          <PageSourceItems onChoose={choose} />
        </ul>
      </Dialog>

      <Dialog
        open={!!viewing}
        onClose={() => setViewing(null)}
        title={viewing?.page.title ?? ''}
        actions={
          <>
            <Button variant="text" icon="delete" className="btn--text-danger" onClick={() => viewing && del(viewing.page)}>
              Quitar
            </Button>
            <span style={{ flex: 1 }} />
            <Button variant="text" onClick={() => viewing && openOutside(viewing.page)}>
              {viewing?.url ? 'Abrir con…' : 'Abrir'}
            </Button>
            <Button variant="text" onClick={() => setViewing(null)}>Cerrar</Button>
          </>
        }
      >
        {viewing?.url ? (
          <img src={viewing.url} alt={viewing.page.title} className="attachment-full" />
        ) : (
          viewing && <p>PDF de {formatBytes(viewing.page.sizeBytes)}. Se abre con la app que tengas para los PDF.</p>
        )}
      </Dialog>
    </section>
  )
}
