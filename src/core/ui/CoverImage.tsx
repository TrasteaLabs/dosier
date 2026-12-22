import { useEffect, useState } from 'react'
import { addAttachment, getCover, setCover, type Attachment, type Owner } from '../attachments'
import { useDbMutation, useDbQuery, useServices } from '../services'
import { Button, ListItem } from './components'
import { Dialog } from './Dialog'
import { measurePhotoTint, storedPhotoTint } from './photoTint'
import { useScene } from './scene'
import { CameraSource, pickFile, takePhoto, type PickedFile } from './pickers'
import { useSnackbar } from './Snackbar'
import { Icon, type IconSize } from './symbols/Icon'
import type { IconName } from './symbols/names'
import './cover.css'

/** URL mostrable de un adjunto de imagen (o undefined mientras carga o si no es imagen). */
export function useAttachmentUrl(a: Pick<Attachment, 'storagePath' | 'mimeType'> | null | undefined): string | undefined {
  const { files } = useServices()
  const [url, setUrl] = useState<string>()
  const path = a?.storagePath
  const mime = a?.mimeType
  useEffect(() => {
    let alive = true
    setUrl(undefined)
    if (path && mime?.startsWith('image/')) files.displayUrl(path, mime).then((u) => alive && setUrl(u)).catch(() => {})
    return () => {
      alive = false
    }
  }, [path, mime, files])
  return url
}

/**
 * La escena de una ficha con foto: la luz de arriba toma el color medio de su imagen principal (medido una vez y
 * guardado en el dispositivo). Sin foto, `fallback` (p. ej. el color de su categoría) o la escena de siempre.
 */
export function usePhotoScene(owner: Owner, fallback: string | null = null) {
  const { data: cover } = useDbQuery(['cover', owner.module, owner.type, owner.id], ({ db }) => getCover(db, owner))
  const url = useAttachmentUrl(cover)
  const key = cover?.storagePath
  const [measured, setMeasured] = useState<{ key: string; color: string | null }>()
  const stored = key ? storedPhotoTint(key) : null
  useEffect(() => {
    if (!key || !url || stored) return
    let alive = true
    measurePhotoTint(key, url)
      .then((color) => alive && setMeasured({ key, color }))
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [key, url, stored])
  const photo = key ? (stored ?? (measured?.key === key ? measured.color : null)) : null
  useScene({ tint: photo ?? fallback })
}

/** Imagen de un adjunto; mientras no hay imagen, muestra el icono de respaldo. */
export function CoverImage({ attachment, icon, className, iconSize = 'xl' }: { attachment: Attachment | null | undefined; icon: IconName; className: string; iconSize?: IconSize }) {
  const url = useAttachmentUrl(attachment)
  return (
    <span className={`${className}${url ? ' has-image' : ''}`} aria-hidden>
      {url ? <img src={url} alt="" loading="lazy" decoding="async" /> : <Icon name={icon} size={iconSize} />}
    </span>
  )
}

/**
 * Imagen principal de una ficha, pulsable: sin imagen, ofrece hacer una foto o elegir una
 * imagen (una foto o una ilustración); con imagen, verla, cambiarla o dejar de usarla.
 * La imagen se guarda como un adjunto más de la ficha, marcado como principal.
 */
export function CoverPicker({ owner, icon, label, variant = 'avatar' }: { owner: Owner; icon: IconName; label: string; variant?: 'avatar' | 'banner' }) {
  const snackbar = useSnackbar()
  const { data: cover } = useDbQuery(['cover', owner.module, owner.type, owner.id], ({ db }) => getCover(db, owner))
  const url = useAttachmentUrl(cover)
  const [sheet, setSheet] = useState(false)
  const [viewing, setViewing] = useState(false)

  const add = useDbMutation(({ db, files }, p: PickedFile) =>
    addAttachment(db, files, { owner, kind: 'photo', title: label, fileName: p.fileName, mimeType: p.mimeType, source: p.source, cover: true }),
    null,
  )
  const unset = useDbMutation(({ db }, id: string) => setCover(db, id, false))

  async function choose(how: 'camera' | 'gallery' | 'file') {
    setSheet(false)
    try {
      const picked = how === 'file' ? await pickFile(undefined, ['image/*']) : await takePhoto(how === 'camera' ? CameraSource.Camera : CameraSource.Photos)
      if (!picked) return
      if (!picked.mimeType.startsWith('image/')) {
        snackbar('Elige una imagen')
        return
      }
      await add.mutateAsync(picked)
      snackbar('Imagen guardada')
    } catch {
      snackbar('No se pudo guardar la imagen')
    }
  }

  return (
    <>
      <button
        type="button"
        className={`cover cover--${variant}${url ? ' has-image' : ''}`}
        onClick={() => setSheet(true)}
        aria-label={cover ? `${label}: opciones` : `Añadir ${label.toLowerCase()}`}
      >
        {url ? <img src={url} alt="" decoding="async" /> : <Icon name={icon} size="xl" />}
        {!cover && (
          <span className="cover__badge" aria-hidden>
            <Icon name="photo_camera" size="s" />
          </span>
        )}
      </button>

      <Dialog open={sheet} onClose={() => setSheet(false)} title={label} sheet>
        <ul className="sheet-list">
          {cover && (
            <ListItem
              leading="visibility"
              leadingTone="primary"
              headline="Ver"
              onClick={() => {
                setSheet(false)
                setViewing(true)
              }}
            />
          )}
          <ListItem leading="photo_camera" leadingTone="primary" headline="Hacer una foto" onClick={() => choose('camera')} />
          <ListItem leading="image" leadingTone="primary" headline="Elegir de la galería" onClick={() => choose('gallery')} />
          <ListItem leading="image" leadingTone="primary" headline="Elegir un archivo" supporting="Una foto o una ilustración" onClick={() => choose('file')} />
          {cover && (
            <ListItem
              leading="hide_image"
              leadingTone="neutral"
              headline="Quitar imagen principal"
              supporting="Sigue guardada en «Papeles»"
              onClick={async () => {
                setSheet(false)
                await unset.mutateAsync(cover.id)
              }}
            />
          )}
        </ul>
      </Dialog>

      <Dialog open={viewing} onClose={() => setViewing(false)} title={label} actions={<Button variant="text" onClick={() => setViewing(false)}>Cerrar</Button>}>
        {url && <img src={url} alt={label} className="attachment-full" />}
      </Dialog>
    </>
  )
}
