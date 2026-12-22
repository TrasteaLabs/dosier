import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core'
import { addFiles, type Owner } from './attachments'
import type { Db } from './db/types'
import type { FileStore } from './files/types'
import { addWebLink, findUrl } from './webLinks'

/** Archivo recibido desde el menú «Compartir» de Android (ya copiado a la caché de la app). */
export interface SharedFile {
  path: string
  name: string
  mimeType: string
  size: number
}

/** Lo recibido de otra app: archivos y, si era un enlace, su dirección. */
export interface SharedPayload {
  files: SharedFile[]
  url: string | null
  /** Asunto o título que manda la otra app, si lo manda. */
  title: string | null
  /** Archivos que la otra app mandó y no se pudieron leer. */
  failed: number
}

interface ShareTargetPlugin {
  addListener(
    event: 'shareReceived',
    fn: (data: { files?: SharedFile[]; failed?: number; title?: string; text?: string }) => void,
  ): Promise<PluginListenerHandle>
  addListener(event: 'shareSlow', fn: () => void): Promise<PluginListenerHandle>
  toJpeg(options: { path: string; name: string }): Promise<{ path?: string; name?: string }>
  clear(): Promise<void>
}

/** Plugin propio (android/app/src/main/java/.../ShareTargetPlugin.java). */
const ShareTarget = registerPlugin<ShareTargetPlugin>('ShareTarget')

/** Una foto HEIC (que la app no puede enseñar) pasada a JPEG, o null si no se pudo. Solo en el móvil. */
export async function heicToJpeg(path: string, name: string): Promise<{ path: string; name: string } | null> {
  const r = await ShareTarget.toJpeg({ path, name })
  return r.path && r.name ? { path: r.path, name: r.name } : null
}

const EMPTY: SharedPayload = { files: [], url: null, title: null, failed: 0 }
let pending: SharedPayload = EMPTY
/** El último envío era un texto sin enlace: no hay nada que guardar, pero se dice. */
let textWithoutLink = false

export const sharedTextWithoutLink = () => textWithoutLink

export const getPendingShare = () => pending
export const hasPendingShare = () => pending.files.length > 0 || pending.url !== null

export function clearPendingShare() {
  pending = EMPTY
  textWithoutLink = false
  if (Capacitor.isNativePlatform()) void ShareTarget.clear().catch(() => {})
}

/** Para la demo y las pruebas en el navegador. */
export function setPendingShare(p: Partial<SharedPayload>) {
  pending = { ...EMPTY, ...p }
}

/**
 * Escucha los envíos desde otras apps (`onSlow`, si copiar lo recibido está tardando). Devuelve la función para dejar
 * de escuchar.
 */
export function listenForShares(onShare: (payload: SharedPayload) => void, onSlow: () => void): () => void {
  if (!Capacitor.isNativePlatform()) return () => {}
  const handle = ShareTarget.addListener('shareReceived', ({ files, failed = 0, title, text }) => {
    const url = text ? findUrl(text) : null
    if (!files?.length && !url && !text?.trim() && !failed) return
    pending = { files: files ?? [], url, title: title?.trim() || null, failed }
    textWithoutLink = !files?.length && !url && !failed
    onShare(pending)
  })
  const slow = ShareTarget.addListener('shareSlow', onSlow)
  return () => {
    void handle.then((h) => h.remove())
    void slow.then((h) => h.remove())
  }
}

/** «No llegó 1 de los 10 archivos…», o null si llegaron todos. */
export function failedText(p: SharedPayload): string | null {
  if (!p.failed) return null
  const total = p.files.length + p.failed
  if (total === 1) return 'El archivo no llegó'
  if (!p.files.length) return `No llegó ninguno de los ${total} archivos`
  return `${p.failed === 1 ? 'No llegó 1' : `No llegaron ${p.failed}`} de los ${total} archivos`
}

/** Añade lo recibido a una ficha que ya existe: todo o nada, para que reintentar no repita lo que sí entró. */
export async function attachShared(db: Db, files: FileStore, owner: Owner, shared: SharedPayload, onlyKind: string | null): Promise<void> {
  await db.transaction(async (tx) => {
    await addFiles(
      tx,
      files,
      owner,
      shared.files.map((f) => ({ fileName: f.name, mimeType: f.mimeType, source: { kind: 'path', path: f.path } })),
      { kind: (f) => onlyKind ?? guessKind(f.fileName, f.mimeType) },
    )
    if (shared.url) await addWebLink(tx, owner, { url: shared.url, title: shared.title ?? undefined })
  })
}

/** Tipo de documento probable según el nombre y el formato. */
export function guessKind(fileName: string, mimeType: string): string {
  if (/factura|invoice|ticket|recibo|pedido|order/i.test(fileName)) return 'invoice'
  if (/manual|instrucciones|guide|guia|guía/i.test(fileName)) return 'manual'
  if (/garant/i.test(fileName)) return 'warranty'
  if (mimeType.startsWith('image/')) return 'photo'
  return 'other'
}
