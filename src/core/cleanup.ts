import { Capacitor } from '@capacitor/core'
import { Directory, Filesystem } from '@capacitor/filesystem'
import { isRestoring, referencedFiles } from './backup'
import type { Db } from './db/types'
import { SEND_DIR } from './files/capacitorStore'
import { PARTIAL_DIR } from './files/nativeIo'
import type { FileStore } from './files/types'

/**
 * Limpieza al arrancar (encargo 005): lo temporal y los adjuntos que ya no nombra ninguna fila, tampoco las borradas.
 * Solo toca lo que lleva más de un día quieto: lo que se está añadiendo o importando ahora es siempre más nuevo.
 */
const DAY = 24 * 60 * 60 * 1000

const TEMP_DIRS: { path: string; directory: Directory }[] = [
  // Los .zip de la copia que dejaba aquí la 0.6.
  { path: 'exports', directory: Directory.Cache },
  { path: 'shared', directory: Directory.Cache },
  { path: 'scans', directory: Directory.Cache },
  { path: PARTIAL_DIR, directory: Directory.Cache },
  { path: PARTIAL_DIR, directory: Directory.Data },
  // Lo enviado a otra app: una carpeta por envío.
  { path: SEND_DIR, directory: Directory.Cache },
]

export async function removeOrphans(db: Db, files: FileStore, now = Date.now()): Promise<string[]> {
  const referenced = await referencedFiles(db)
  // Sin ninguna fila que nombre un archivo, lo raro no son los archivos: no se toca nada.
  if (!referenced.size) return []
  const removed: string[] = []
  for (const path of await files.list()) {
    if (isRestoring()) break
    if (referenced.has(path)) continue
    const stat = await files.stat(path)
    if (!stat || now - stat.mtime < DAY) continue
    await files.remove(path)
    removed.push(path)
  }
  return removed
}

async function removeOldTemps(now = Date.now()) {
  if (!Capacitor.isNativePlatform()) return
  for (const { path, directory } of TEMP_DIRS) {
    const list = await Filesystem.readdir({ path, directory }).catch(() => ({ files: [] }))
    for (const f of list.files) {
      if (now - f.mtime < DAY) continue
      if (f.type === 'file') await Filesystem.deleteFile({ path: `${path}/${f.name}`, directory }).catch(() => {})
      else if (path === SEND_DIR) await Filesystem.rmdir({ path: `${path}/${f.name}`, directory, recursive: true }).catch(() => {})
    }
  }
}

export async function cleanUp(db: Db, files: FileStore): Promise<void> {
  await removeOldTemps()
  await removeOrphans(db, files)
}
