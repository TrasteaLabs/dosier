import { Capacitor } from '@capacitor/core'
import type { QuickFile } from '../modules/types'
import { canScan, type HowToPick, type PickedFile } from './pickers'
import { Icon, type IconName } from './symbols/Icon'

/** Capturar papeles dentro de una hoja que aún no ha guardado nada: cómo (foto, galería…) y lo que ya hay. */

export const fromPicked = (p: PickedFile): QuickFile => ({ fileName: p.fileName, mimeType: p.mimeType, source: p.source, title: p.defaultTitle })

/** Vista previa de una imagen capturada (las de la cámara y las compartidas son rutas del móvil). */
function previewUrl(f: QuickFile): string | undefined {
  if (!f.mimeType.startsWith('image/')) return undefined
  if (f.source.kind === 'base64') return `data:${f.mimeType};base64,${f.source.data}`
  return Capacitor.isNativePlatform() ? Capacitor.convertFileSrc(f.source.path) : f.source.path
}

const HOW: { id: HowToPick; label: string; icon: IconName }[] = [
  { id: 'camera', label: 'Foto', icon: 'photo_camera' },
  { id: 'gallery', label: 'Galería', icon: 'image' },
  { id: 'file', label: 'Archivo', icon: 'description' },
  { id: 'scan', label: 'Escanear', icon: 'document_scanner' },
]

export function CaptureHow({ onPick }: { onPick: (how: HowToPick) => void }) {
  return (
    <div className="add-sheet__how">
      {HOW.filter((h) => h.id !== 'scan' || canScan()).map((h) => (
        <button key={h.id} type="button" className="add-how" onClick={() => onPick(h.id)}>
          <Icon name={h.icon} size="l" />
          <span>{h.label}</span>
        </button>
      ))}
    </div>
  )
}

/** Una fila de «lo que se va a guardar», con su botón para quitarla. */
export function CapturedRow({ icon, src, name, removeLabel, onRemove }: { icon: IconName; src?: string; name: string; removeLabel: string; onRemove: () => void }) {
  return (
    <li className="captured">
      {src ? <img src={src} alt="" className="captured__thumb" /> : <Icon name={icon} size="l" className="captured__icon" />}
      <span className="captured__name">{name}</span>
      <button type="button" className="icon-btn" aria-label={removeLabel} onClick={onRemove}>
        <Icon name="close" size="m" />
      </button>
    </li>
  )
}

export const CapturedFile = ({ file, onRemove }: { file: QuickFile; onRemove: () => void }) => (
  <CapturedRow icon="description" src={previewUrl(file)} name={file.fileName} removeLabel={`Quitar ${file.fileName}`} onRemove={onRemove} />
)
