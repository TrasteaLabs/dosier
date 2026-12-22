import { Camera, CameraResultType, CameraSource } from '@capacitor/camera'
import { Capacitor, registerPlugin } from '@capacitor/core'
import { FilePicker } from '@capawesome/capacitor-file-picker'
import type { FileSource } from '../files/types'
import { bytesToBase64 } from '../files/bytes'
import { formatDate } from '../format'
import { heicToJpeg } from '../share'
import { todayIso } from '../util'

/** Selectores de archivos compartidos por los documentos y la imagen principal. */
export { CameraSource }

export interface PickedFile {
  fileName: string
  mimeType: string
  source: FileSource
  /** Nombre por defecto si el usuario no pone otro (las fotos de la cámara no tienen nombre útil). */
  defaultTitle?: string
}

/** Plugin propio (android/app/src/main/java/.../DocumentScannerPlugin.java). */
const DocumentScanner = registerPlugin<{ scan(): Promise<{ path: string; name: string; size: number; pageCount: number }> }>('DocumentScanner')

/** El escáner de documentos de Google solo existe en el móvil. */
export const canScan = () => Capacitor.isNativePlatform()

/** «30 oct 2026, 12:05», para nombrar fotos y escaneos. */
function nowLabel(now = new Date()) {
  return `${formatDate(todayIso(now))}, ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
}

const stamp = () => new Date().toISOString().slice(0, 19).replace(/[-:T]/g, '')

export async function takePhoto(source: CameraSource): Promise<PickedFile | null> {
  try {
    const photo = await Camera.getPhoto({ source, resultType: CameraResultType.Uri, quality: 85, correctOrientation: true })
    const path = photo.path ?? photo.webPath
    if (!path) return null
    const ext = photo.format === 'png' ? 'png' : 'jpg'
    return {
      fileName: `foto-${stamp()}.${ext}`,
      mimeType: `image/${ext === 'png' ? 'png' : 'jpeg'}`,
      source: { kind: 'path', path },
      defaultTitle: `Foto del ${nowLabel()}`,
    }
  } catch (e) {
    if (String(e).toLowerCase().includes('cancel')) return null
    throw e
  }
}

/** `onPreparing` avisa de que ya se ha elegido, pero tarda un poco (una foto HEIC se pasa a JPEG). */
export async function pickFile(onPreparing?: () => void, types: string[] = ['application/pdf', 'image/*']): Promise<PickedFile | null> {
  try {
    const { files } = await FilePicker.pickFiles({ types, limit: 1 })
    const f = files[0]
    if (!f) return null
    const mimeType = f.mimeType || 'application/octet-stream'
    if (f.path && (/^image\/hei[cf]/i.test(mimeType) || /\.hei[cf]$/i.test(f.name))) {
      onPreparing?.()
      const jpeg = await heicToJpeg(f.path, f.name).catch(() => null)
      if (jpeg) return { fileName: jpeg.name, mimeType: 'image/jpeg', source: { kind: 'path', path: jpeg.path } }
    }
    if (f.path) return { fileName: f.name, mimeType, source: { kind: 'path', path: f.path } }
    if (f.blob) return { fileName: f.name, mimeType, source: { kind: 'base64', data: bytesToBase64(new Uint8Array(await f.blob.arrayBuffer())) } }
    return null
  } catch (e) {
    if (String(e).toLowerCase().includes('cancel')) return null
    throw e
  }
}

/** Google baja su escáner la primera vez que se usa: mientras tanto, esto es lo que hay que decir. null si es otro fallo. */
export const scannerNotReady = (e: unknown): string | null =>
  (e as { code?: unknown } | null)?.code === 'UNAVAILABLE' ? 'Google está preparando el escáner. Prueba en un minuto o haz una foto.' : null

/** Escanea un papel (una o varias páginas) con el escáner de Google y lo devuelve como un PDF. */
export async function scanDocument(): Promise<(PickedFile & { pageCount: number }) | null> {
  try {
    const r = await DocumentScanner.scan()
    return {
      fileName: r.name,
      mimeType: 'application/pdf',
      source: { kind: 'path', path: r.path },
      defaultTitle: `Escaneo del ${nowLabel()}`,
      pageCount: r.pageCount,
    }
  } catch (e) {
    if (String(e).toLowerCase().includes('cancel')) return null
    throw e
  }
}

