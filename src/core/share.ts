import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core'
import { findUrl } from './webLinks'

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
}

interface ShareTargetPlugin {
  addListener(
    event: 'shareReceived',
    fn: (data: { files?: SharedFile[]; title?: string; text?: string }) => void,
  ): Promise<PluginListenerHandle>
  clear(): Promise<void>
}

/** Plugin propio (android/app/src/main/java/.../ShareTargetPlugin.java). */
const ShareTarget = registerPlugin<ShareTargetPlugin>('ShareTarget')

const EMPTY: SharedPayload = { files: [], url: null, title: null }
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

/** Escucha los envíos desde otras apps. Devuelve la función para dejar de escuchar. */
export function listenForShares(onShare: (payload: SharedPayload) => void): () => void {
  if (!Capacitor.isNativePlatform()) return () => {}
  const handle = ShareTarget.addListener('shareReceived', ({ files, title, text }) => {
    const url = text ? findUrl(text) : null
    if (!files?.length && !url && !text?.trim()) return
    pending = { files: files ?? [], url, title: title?.trim() || null }
    textWithoutLink = !files?.length && !url
    onShare(pending)
  })
  return () => void handle.then((h) => h.remove())
}

/** Tipo de documento probable según el nombre y el formato. */
export function guessKind(fileName: string, mimeType: string): string {
  if (/factura|invoice|ticket|recibo|pedido|order/i.test(fileName)) return 'invoice'
  if (/manual|instrucciones|guide|guia|guía/i.test(fileName)) return 'manual'
  if (/garant/i.test(fileName)) return 'warranty'
  if (mimeType.startsWith('image/')) return 'photo'
  return 'other'
}
