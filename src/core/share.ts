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
  /** El envío de Android del que viene, para no volver a ofrecerlo una vez guardado. */
  id?: string
  /** Era un texto sin ningún enlace. */
  onlyText?: boolean
}

interface ShareTargetPlugin {
  addListener(
    event: 'shareReceived',
    fn: (data: { id?: string; files?: SharedFile[]; failed?: number; title?: string; text?: string }) => void,
  ): Promise<PluginListenerHandle>
  addListener(event: 'shareSlow', fn: () => void): Promise<PluginListenerHandle>
  toJpeg(options: { path: string; name: string }): Promise<{ path?: string; name?: string }>
  clear(o: { id?: string }): Promise<void>
}

/** Plugin propio (android/app/src/main/java/.../ShareTargetPlugin.java). */
const ShareTarget = registerPlugin<ShareTargetPlugin>('ShareTarget')

/** Una foto HEIC (que la app no puede enseñar) pasada a JPEG, o null si no se pudo. Solo en el móvil. */
export async function heicToJpeg(path: string, name: string): Promise<{ path: string; name: string } | null> {
  const r = await ShareTarget.toJpeg({ path, name })
  return r.path && r.name ? { path: r.path, name: r.name } : null
}

const EMPTY: SharedPayload = { files: [], url: null, title: null, failed: 0 }
/** Lo recibido y sin guardar, del más antiguo al último. Un envío nuevo no quita el sitio al anterior. */
let queue: SharedPayload[] = []
/** Los que se han visto y se han dejado: siguen ahí, pero no se vuelven a enseñar solos. */
const left = new WeakSet<SharedPayload>()
/** El último envío no traía nada que guardar (un texto sin enlace, o archivos que no se pudieron leer), pero se dice. */
let nothing: SharedPayload | null = null
/** El que se está viendo en su pantalla. */
let showing: SharedPayload | null = null
let turn: ReturnType<typeof setTimeout> | undefined
/** Quien enseña lo recibido (listenForShares). */
let announce: () => void = () => {}

const waiting = () => queue.findLast((p) => !left.has(p))
export const getPendingShare = (): SharedPayload => nothing ?? waiting() ?? queue.at(-1) ?? EMPTY
export const hasPendingShare = () => !nothing && queue.length > 0

/** Ya está guardado. Si queda otro que llegó antes o mientras tanto, le toca. */
export function clearPendingShare(done: SharedPayload) {
  queue = queue.filter((p) => p !== done)
  if (nothing === done) nothing = null
  settle(done)
}

/** Android ya no lo vuelve a dar, y se enseña el siguiente que espere. */
function settle(done: SharedPayload) {
  if (Capacitor.isNativePlatform()) void ShareTarget.clear({ id: done.id }).catch(() => {})
  // Un momento después, cuando la hoja desde la que se ha guardado ya se ha cerrado.
  clearTimeout(turn)
  turn = setTimeout(() => {
    if (waiting() && (!showing || showing === done)) announce()
  }, 100)
}

/**
 * Se ha llegado a la pantalla de lo recibido (`seen`) o se ha salido de ella sin guardarlo. Al salir, le toca al siguiente,
 * y Android ya no lo vuelve a dar si cierra la app. Si se sale porque ha llegado otro, este espera su turno.
 */
export function markShare(p: SharedPayload, seen: boolean) {
  if (seen) {
    left.delete(p)
    showing = p
    return
  }
  if (showing === p) showing = null
  if (p === EMPTY || getPendingShare() !== p) return
  if (p === nothing) nothing = null
  else left.add(p)
  settle(p)
}

/** Lo que acaba de llegar (también para la demo y las pruebas en el navegador). */
export function setPendingShare(p: Partial<SharedPayload>) {
  const share = { ...EMPTY, ...p }
  const empty = !share.files.length && !share.url
  nothing = empty ? share : null
  if (!empty) queue.push(share)
}

/**
 * Escucha los envíos desde otras apps (`onSlow`, si copiar lo recibido está tardando). Devuelve la función para dejar
 * de escuchar.
 */
export function listenForShares(onShare: () => void, onSlow: () => void): () => void {
  announce = onShare
  if (!Capacitor.isNativePlatform()) return () => {}
  const handle = ShareTarget.addListener('shareReceived', ({ id, files, failed = 0, title, text }) => {
    const url = text ? findUrl(text) : null
    if (!files?.length && !url && !text?.trim() && !failed) return
    setPendingShare({ id, files: files ?? [], url, title: title?.trim() || null, failed, onlyText: !files?.length && !url && !failed })
    onShare()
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
