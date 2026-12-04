import { Capacitor } from '@capacitor/core'
import { Directory, Filesystem } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'
import { FilePicker } from '@capawesome/capacitor-file-picker'
import { base64ToBytes } from './backup'
import { readBytes, readBytesFromUri, writeBytes } from './files/nativeIo'
import { formatDate } from './format'

/** Entrada y salida de copias de seguridad: compartir el .zip, elegirlo y copias internas de seguridad. */

const SAFETY_DIR = 'backups'
const KEEP_SAFETY = 3

/**
 * «dosier-copia-2026-10-04_19-08.zip», con la hora local. Las copias de antes se llamaban «personalos-copia-…»: se
 * importan igual, porque lo que cuenta es lo que hay dentro (el formato `personalos-backup`), no el nombre.
 */
export function backupFileName(now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `dosier-copia-${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}_${p(now.getHours())}-${p(now.getMinutes())}.zip`
}

/** Abre el menú «Compartir» de Android con el .zip (para guardarlo en Drive, Archivos…). En web, lo descarga. */
export async function shareBackup(bytes: Uint8Array, fileName: string): Promise<void> {
  if (!Capacitor.isNativePlatform()) {
    const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/zip' }))
    const a = Object.assign(document.createElement('a'), { href: url, download: fileName })
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
    return
  }
  const path = `exports/${fileName}`
  await writeBytes(path, bytes, Directory.Cache)
  const { uri } = await Filesystem.getUri({ path, directory: Directory.Cache })
  await Share.share({ title: 'Copia de seguridad de Dosier', files: [uri], dialogTitle: 'Guardar la copia en…' })
}

/** Deja elegir un .zip y devuelve su contenido, o null si se cancela. */
export async function pickBackupFile(): Promise<{ name: string; bytes: Uint8Array } | null> {
  try {
    const { files } = await FilePicker.pickFiles({
      types: ['application/zip', 'application/x-zip-compressed', 'application/octet-stream'],
      limit: 1,
      // Sin readData: un .zip grande en base64 agota la memoria. Se lee por su ruta.
    })
    const f = files[0]
    if (!f) return null
    if (f.path) return { name: f.name, bytes: await readBytesFromUri(f.path) }
    if (f.data) return { name: f.name, bytes: base64ToBytes(f.data) }
    if (f.blob) return { name: f.name, bytes: new Uint8Array(await f.blob.arrayBuffer()) }
    return null
  } catch (e) {
    if (String(e).toLowerCase().includes('cancel')) return null
    throw e
  }
}

export interface SafetyCopy {
  name: string
  date: string
}

/** Guarda una copia interna (antes de importar). Se conservan las últimas 3. */
export async function saveSafetyCopy(bytes: Uint8Array, now = new Date()): Promise<void> {
  const pad = (n: number) => String(n).padStart(2, '0')
  const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}-${pad(now.getMinutes())}-${pad(now.getSeconds())}`
  const name = `antes-de-importar-${stamp}.zip`
  await writeBytes(`${SAFETY_DIR}/${name}`, bytes, Directory.Data)
  const copies = await listSafetyCopies()
  for (const old of copies.slice(KEEP_SAFETY)) {
    await Filesystem.deleteFile({ path: `${SAFETY_DIR}/${old.name}`, directory: Directory.Data }).catch(() => {})
  }
}

/** Copias internas, de la más reciente a la más antigua. */
export async function listSafetyCopies(): Promise<SafetyCopy[]> {
  try {
    const { files } = await Filesystem.readdir({ path: SAFETY_DIR, directory: Directory.Data })
    return files
      .filter((f) => f.name.endsWith('.zip'))
      .map((f) => {
        const m = /(\d{4}-\d{2}-\d{2})T?(\d{2})-(\d{2})/.exec(f.name)
        return { name: f.name, date: m ? `${formatDate(m[1])}, ${m[2]}:${m[3]}` : '' }
      })
      .sort((a, b) => b.name.localeCompare(a.name))
  } catch {
    return []
  }
}

export async function readSafetyCopy(name: string): Promise<Uint8Array> {
  return readBytes(`${SAFETY_DIR}/${name}`, Directory.Data)
}
