import { Capacitor, registerPlugin } from '@capacitor/core'
import { Directory, Filesystem } from '@capacitor/filesystem'
import { FilePicker } from '@capawesome/capacitor-file-picker'
import { memorySink, memorySource, type ByteSink, type ByteSource } from './files/bytes'
import { fileSink, fileSource, PARTIAL_DIR } from './files/nativeIo'
import { formatDate } from './format'

/** Entrada y salida de copias de seguridad: guardar el .zip donde se elija, elegir uno y las copias internas. */

const SAFETY_DIR = 'backups'
const KEEP_SAFETY = 3

/** Plugin propio (android/app/src/main/java/.../BackupFilePlugin.java): copia archivos grandes sin pasar por la web. */
const BackupFile = registerPlugin<{
  /** «Guardar como» de Android: se elige el sitio y se copia allí. Si se cancela, falla con «cancelled». */
  saveAs(o: { path: string; name: string }): Promise<void>
  /** Trae a la carpeta de lo que está a medias un archivo elegido (content://) para poder leerlo por trozos. */
  bring(o: { uri: string }): Promise<{ path: string }>
}>('BackupFile')

const cancelled = (e: unknown) => String(e).toLowerCase().includes('cancel')

/**
 * «dosier-copia-2026-10-04_19-08.zip», con la hora local. Las copias de antes se llamaban «personalos-copia-…»: se
 * importan igual, porque lo que cuenta es lo que hay dentro (el formato `personalos-backup`), no el nombre.
 */
export function backupFileName(now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `dosier-copia-${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}_${p(now.getHours())}-${p(now.getMinutes())}.zip`
}

/**
 * Hace la copia con `write` y la guarda donde se elija («Guardar como» de Android; en el navegador, se descarga).
 * Devuelve false si se cancela. Solo termina bien cuando el archivo está escrito entero en su destino.
 */
export async function exportBackup(fileName: string, write: (sink: ByteSink) => Promise<unknown>): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) {
    const sink = memorySink()
    await write(sink)
    const url = URL.createObjectURL(new Blob([sink.bytes() as BlobPart], { type: 'application/zip' }))
    const a = Object.assign(document.createElement('a'), { href: url, download: fileName })
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
    return true
  }
  // En los datos de la app y no en la caché: con el móvil casi lleno, Android vacía la caché aunque se esté usando.
  const path = `${PARTIAL_DIR}/${fileName}`
  await write(fileSink(path, Directory.Data))
  try {
    const { uri } = await Filesystem.getUri({ path, directory: Directory.Data })
    await BackupFile.saveAs({ path: uri, name: fileName })
    return true
  } catch (e) {
    if (cancelled(e)) return false
    throw e
  } finally {
    await Filesystem.deleteFile({ path, directory: Directory.Data }).catch(() => {})
  }
}

/** Una copia elegida, lista para leerla por trozos. `done` suelta lo que ocupaba. */
export interface PickedBackup {
  source: ByteSource
  done(): Promise<void>
}

/** Deja elegir un .zip. Devuelve null si se cancela; `onPicked` avisa de que ya se está trayendo. */
export async function pickBackupFile(onPicked?: () => void): Promise<PickedBackup | null> {
  try {
    const { files } = await FilePicker.pickFiles({
      types: ['application/zip', 'application/x-zip-compressed', 'application/octet-stream'],
      limit: 1,
      // Sin readData: un .zip grande en base64 agota la memoria. Se lee por su ruta.
    })
    const f = files[0]
    if (!f) return null
    onPicked?.()
    if (f.blob) return { source: memorySource(new Uint8Array(await f.blob.arrayBuffer())), done: async () => {} }
    if (!f.path) return null
    const { path } = await BackupFile.bring({ uri: f.path })
    return {
      source: await fileSource(path, Directory.Data),
      done: () => Filesystem.deleteFile({ path, directory: Directory.Data }).catch(() => {}),
    }
  } catch (e) {
    if (cancelled(e)) return null
    throw e
  }
}

export interface SafetyCopy {
  name: string
  date: string
  size: number
}

/** Guarda una copia interna (antes de importar) con `write`. */
export async function saveSafetyCopy(write: (sink: ByteSink) => Promise<unknown>, now = new Date()): Promise<void> {
  const pad = (n: number) => String(n).padStart(2, '0')
  const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}-${pad(now.getMinutes())}-${pad(now.getSeconds())}`
  await write(fileSink(`${SAFETY_DIR}/antes-de-importar-${stamp}.zip`, Directory.Data))
}

/** Se conservan las tres últimas. Va después de importar: la que se está trayendo puede ser la más antigua. */
export async function trimSafetyCopies(): Promise<void> {
  for (const old of (await listSafetyCopies()).slice(KEEP_SAFETY)) await deleteSafetyCopy(old.name).catch(() => {})
}

export async function deleteSafetyCopy(name: string): Promise<void> {
  await Filesystem.deleteFile({ path: `${SAFETY_DIR}/${name}`, directory: Directory.Data })
}

/** Copias internas, de la más reciente a la más antigua. */
export async function listSafetyCopies(): Promise<SafetyCopy[]> {
  try {
    const { files } = await Filesystem.readdir({ path: SAFETY_DIR, directory: Directory.Data })
    return files
      .filter((f) => f.name.endsWith('.zip'))
      .map((f) => {
        const m = /(\d{4}-\d{2}-\d{2})T?(\d{2})-(\d{2})/.exec(f.name)
        return { name: f.name, date: m ? `${formatDate(m[1])}, ${m[2]}:${m[3]}` : '', size: f.size }
      })
      .sort((a, b) => b.name.localeCompare(a.name))
  } catch {
    return []
  }
}

export const readSafetyCopy = (name: string): Promise<ByteSource> => fileSource(`${SAFETY_DIR}/${name}`, Directory.Data)
