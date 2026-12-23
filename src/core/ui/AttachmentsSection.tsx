import { useDeferredValue, useState } from 'react'
import {
  addFiles,
  formatBytes,
  isImage,
  listAttachments,
  removeAttachment, restoreAttachment,
  setCover,
  updateAttachment,
  type Attachment,
  type Owner,
} from '../attachments'
import { refKey } from '../links'
import { pagesToSend } from '../send'
import type { LinkTarget } from '../modules/types'
import { useDbMutation, useDbQuery, useServices } from '../services'
import { guessKind } from '../share'
import { searchTerms } from '../util'
import { Button, IconButton, ListGroup, ListItem, SectionHeader } from './components'
import { Icon } from './symbols/Icon'
import type { IconName } from './symbols/names'
import { Dialog, useConfirm } from './Dialog'
import { SelectField, TextField } from './fields'
import { useRecoverNotice } from './recover'
import { useSnackbar } from './Snackbar'
import { canScan, pickPapers, scannerNotReady, type HowToPick, type PickedFile } from './pickers'
import { Sheet } from './Sheet'
import { PaperThumb } from './PaperThumb'
import { PhotoViewer } from './PhotoViewer'
import { useSend } from './useSend'

export interface AttachmentKind {
  value: string
  label: string
  icon: IconName
}

export const DEFAULT_KINDS: AttachmentKind[] = [
  { value: 'invoice', label: 'Factura', icon: 'receipt_long' },
  { value: 'manual', label: 'Manual', icon: 'menu_book' },
  { value: 'warranty', label: 'Garantía', icon: 'verified_user' },
  { value: 'photo', label: 'Foto', icon: 'image' },
  { value: 'other', label: 'Otro', icon: 'description' },
]

export const papersKey = (owner: Owner) => ['papers', owner.module, owner.type, owner.id]

/**
 * Los papeles de una ficha: sus adjuntos (sin la foto principal, que va arriba) y lo que otros
 * módulos le tienen vinculado (los documentos de la tele). Ver la decisión 0015.
 */
export function usePapers(owner: Owner) {
  const { modules } = useServices()
  return useDbQuery(papersKey(owner), async ({ db }) => {
    const attachments = (await listAttachments(db, owner)).filter((a) => !a.isCover)
    const linked = (
      await Promise.all(
        modules
          .filter((m) => m.papers && m.id !== owner.module)
          .map(async (m) => (await m.papers!.linkedTo(db, owner)).map((t) => ({ ...t, module: m.id }))),
      )
    ).flat()
    return { attachments, linked, count: attachments.length + linked.length }
  })
}

/**
 * Bloque «Papeles» de una ficha (cosa o vehículo): junta sus adjuntos y los documentos
 * vinculados, con «Añadir papel» (foto, galería, archivo o escanear varias hojas) y «Vincular
 * un documento». Solo existe si tiene algo; quien lo monta abre «Añadir» con `adding`.
 */
export function PapersSection({
  owner,
  kinds = DEFAULT_KINDS,
  adding,
  onAddingChange,
}: {
  owner: Owner
  kinds?: AttachmentKind[]
  adding: boolean
  onAddingChange: (open: boolean) => void
}) {
  const { db, files, modules } = useServices()
  const snackbar = useSnackbar()
  const confirm = useConfirm()
  const { data } = usePapers(owner)
  const [editing, setEditing] = useState<Attachment | null>(null)
  const [viewing, setViewing] = useState<Attachment | null>(null)
  const [linking, setLinking] = useState(false)
  const [unlinking, setUnlinking] = useState<(LinkTarget & { module: string }) | null>(null)
  const [form, setForm] = useState({ title: '', kind: 'other' })
  const notice = useRecoverNotice()
  const send = useSend()
  const kindOf = (v: string) => kinds.find((k) => k.value === v) ?? DEFAULT_KINDS[DEFAULT_KINDS.length - 1]
  const providers = modules.filter((m) => m.papers && m.id !== owner.module)

  // Todos o ninguno: si uno falla, reintentar no repite los que sí entraron.
  const add = useDbMutation(
    ({ db, files }, picked: PickedFile[]) =>
      db.transaction((tx) =>
        addFiles(tx, files, owner, picked.map((p) => ({ ...p, title: p.defaultTitle })), {
          kind: (f) => {
            const guessed = guessKind(f.fileName, f.mimeType)
            return kinds.some((k) => k.value === guessed) ? guessed : 'other'
          },
        }),
      ),
    null,
  )
  const update = useDbMutation(({ db }, a: { id: string; title: string; kind: string }) => updateAttachment(db, a.id, a))
  const toggleCover = useDbMutation(({ db }, a: Attachment) => setCover(db, a.id, !a.isCover))
  const remove = useDbMutation(({ db }, id: string) => removeAttachment(db, id))
  const undoRemove = useDbMutation(({ db }, id: string) => restoreAttachment(db, id))
  const link = useDbMutation(({ db }, t: LinkTarget & { module: string }) => modules.find((m) => m.id === t.module)!.papers!.link(db, t.ref, owner))
  const unlink = useDbMutation(({ db }, t: LinkTarget & { module: string }) =>
    modules.find((m) => m.id === t.module)!.papers!.unlink(db, t.ref, owner),
  )

  async function choose(how: HowToPick) {
    onAddingChange(false)
    try {
      const picked = await pickPapers(how, () => snackbar('Preparando la foto…'))
      if (!picked.length) return
      const added = await add.mutateAsync(picked)
      if (added.length > 1) return snackbar(`${added.length} papeles añadidos`)
      const [a] = added
      snackbar('Papel añadido', {
        label: 'Cambiar nombre',
        onClick: () => {
          setForm({ title: a.title, kind: a.kind })
          setEditing(a)
        },
      })
    } catch (e) {
      snackbar(scannerNotReady(e) ?? 'No se pudo guardar el papel')
    }
  }

  async function open(a: Attachment) {
    try {
      if (isImage(a)) setViewing(a)
      else await files.open(a.storagePath, a.mimeType)
    } catch {
      snackbar('No hay ninguna app para abrir este archivo')
    }
  }

  async function del(a: Attachment) {
    setEditing(null)
    if (!(await confirm({ title: 'Quitar este papel', message: `«${a.title}» dejará de aparecer en la ficha. El archivo se conserva en la copia de seguridad.`, confirmLabel: 'Quitar', destructive: true }))) return
    await remove.mutateAsync(a.id)
    snackbar('Papel quitado', { label: 'Deshacer', onClick: () => undoRemove.mutate(a.id) })
  }

  const list = data?.attachments ?? []
  const linked = data?.linked ?? []
  const titleId = `papers-${owner.id}`

  return (
    <>
      {data && data.count > 0 && (
        <section aria-labelledby={titleId} className="block">
          <SectionHeader id={titleId} action={<Button variant="text" icon="add" onClick={() => onAddingChange(true)}>Añadir</Button>}>
            Papeles
          </SectionHeader>
          <ListGroup label="Papeles">
            {linked.map((t) => (
              <ListItem
                key={refKey(t.ref)}
                to={t.to}
                leading={<PaperThumb file={t.thumb} icon={t.icon} tone="primary" />}
                headline={t.title}
                supporting={t.subtitle ? `${t.subtitle} · vinculado` : 'Vinculado'}
                action={<IconButton icon="more_horiz" label={`Opciones de ${t.title}`} onClick={() => setUnlinking(t)} />}
              />
            ))}
            {list.map((a) => {
              const k = kindOf(a.kind)
              return (
                <ListItem
                  key={a.id}
                  leading={<PaperThumb file={a} icon={k.icon} />}
                  headline={a.title}
                  supporting={`${k.label} · ${formatBytes(a.sizeBytes)}`}
                  onClick={() => open(a)}
                  action={
                    <IconButton
                      icon="more_horiz"
                      label={`Opciones de ${a.title}`}
                      onClick={() => {
                        setForm({ title: a.title, kind: a.kind })
                        setEditing(a)
                      }}
                    />
                  }
                />
              )
            })}
          </ListGroup>
        </section>
      )}

      <Sheet open={adding} onClose={() => onAddingChange(false)} title="Añadir papel">
        <ul className="sheet-list">
          {canScan() && <ListItem leading="document_scanner" leadingTone="primary" headline="Escanear" supporting="Un papel de una o varias hojas, en un PDF" onClick={() => choose('scan')} />}
          <ListItem leading="photo_camera" leadingTone="primary" headline="Hacer una foto" supporting="La factura en papel, la etiqueta…" onClick={() => choose('camera')} />
          <ListItem leading="image" leadingTone="primary" headline="Elegir de la galería" supporting="Un pantallazo del pedido…" onClick={() => choose('gallery')} />
          <ListItem leading="description" leadingTone="primary" headline="Elegir un archivo" supporting="PDF o imagen" onClick={() => choose('file')} />
          {providers.map((m) => (
            <ListItem
              key={m.id}
              leading="link"
              leadingTone="primary"
              headline={`Vincular un ${m.papers!.noun}`}
              supporting={`Uno que ya está en ${m.name}`}
              onClick={() => {
                onAddingChange(false)
                setLinking(true)
              }}
            />
          ))}
        </ul>
      </Sheet>

      <PaperPicker
        open={linking}
        onClose={() => setLinking(false)}
        taken={new Set(linked.map((t) => refKey(t.ref)))}
        onPick={async (t) => {
          setLinking(false)
          await link.mutateAsync(t)
          snackbar(`Vinculado: «${t.title}»`)
        }}
      />

      <Sheet open={!!unlinking} onClose={() => setUnlinking(null)} title={unlinking?.title ?? ''}>
        <ul className="sheet-list">
          <ListItem
            leading="share"
            leadingTone="primary"
            headline="Enviar"
            onClick={async () => {
              const t = unlinking
              setUnlinking(null)
              if (!t) return
              const pages = await listAttachments(db, t.ref)
              if (pages.length) void send(pagesToSend(t.title, pages))
              else snackbar('Este documento no tiene ninguna página')
            }}
          />
          <ListItem
            leading="link_off"
            leadingTone="error"
            headline="Desvincular"
            supporting="Sigue guardado; solo deja de salir en esta ficha"
            onClick={async () => {
              const t = unlinking
              setUnlinking(null)
              if (!t) return
              await unlink.mutateAsync(t)
              snackbar('Desvinculado', { label: 'Deshacer', onClick: () => link.mutate(t) })
            }}
          />
        </ul>
      </Sheet>

      <Dialog
        open={!!editing}
        onClose={() => {
          const was = editing
          setEditing(null)
          if (was && (form.title !== was.title || form.kind !== was.kind))
            notice(() => {
              setForm(form)
              setEditing(was)
            })
        }}
        title="Papel"
        sheet
        actions={
          <div className="add-sheet__actions">
            <Button variant="text" icon="delete" onClick={() => editing && del(editing)} className="btn--text-danger edit-sheet__remove">
              Quitar
            </Button>
            <Button
              variant="filled"
              onClick={async () => {
                if (editing) await update.mutateAsync({ id: editing.id, ...form })
                setEditing(null)
              }}
            >
              Guardar
            </Button>
          </div>
        }
      >
        <div className="form">
          <TextField label="Nombre" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          {editing && (
            <Button
              variant="tonal"
              icon="share"
              className="align-start"
              onClick={async () => {
                const a = editing
                // Lo que se haya cambiado se guarda antes: sale con el nombre con el que se queda.
                if (form.title !== a.title || form.kind !== a.kind) await update.mutateAsync({ id: a.id, ...form })
                setEditing(null)
                void send([{ ...a, title: form.title.trim() || a.title }])
              }}
            >
              Enviar
            </Button>
          )}
          <SelectField label="Tipo" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })} options={kinds.map((k) => ({ value: k.value, label: k.label }))} />
          {editing && isImage(editing) && (
            <Button
              variant="tonal"
              icon="image"
              className="align-start"
              onClick={async () => {
                await toggleCover.mutateAsync(editing)
                snackbar('Ahora es la foto de la ficha')
                setEditing(null)
              }}
            >
              Usar como foto de la ficha
            </Button>
          )}
          {editing && <p className="section-note">Archivo original: {editing.fileName}</p>}
        </div>
      </Dialog>

      <PhotoViewer photo={viewing} onClose={() => setViewing(null)} />
    </>
  )
}

/** Hoja para elegir el documento que se vincula: los últimos, o los que encajan con la búsqueda. */
export function PaperPicker({
  open,
  onClose,
  onPick,
  taken,
}: {
  open: boolean
  onClose: () => void
  onPick: (t: LinkTarget & { module: string }) => void
  taken: Set<string>
}) {
  const { modules } = useServices()
  const [query, setQuery] = useState('')
  const terms = searchTerms(useDeferredValue(query))
  const { data = [] } = useDbQuery(
    ['paper-candidates', terms.join(' ')],
    async ({ db }) =>
      (await Promise.all(modules.filter((m) => m.papers).map(async (m) => (await m.papers!.candidates(db, terms)).map((t) => ({ ...t, module: m.id }))))).flat(),
    open,
  )
  const list = data.filter((t) => !taken.has(refKey(t.ref)))
  const close = () => {
    setQuery('')
    onClose()
  }
  return (
    <Sheet open={open} onClose={close} title="Vincular un documento">
      <div className="search-bar search-bar--in-sheet">
        <Icon name="search" size="l" />
        <label htmlFor="paper-search" className="sr-only">
          Buscar el documento
        </label>
        <input id="paper-search" type="search" placeholder="Busca por título, tipo o persona…" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      {list.length > 0 ? (
        <ListGroup label="Documentos">
          {list.map((t) => (
            <ListItem
              key={refKey(t.ref)}
              leading={t.icon}
              headline={t.title}
              supporting={t.subtitle}
              onClick={() => {
                setQuery('')
                onPick(t)
              }}
            />
          ))}
        </ListGroup>
      ) : (
        <p className="section-note">{terms.length ? 'No encuentro ninguno con ese nombre.' : 'Aún no hay documentos.'}</p>
      )}
    </Sheet>
  )
}
