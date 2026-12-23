import { Capacitor, registerPlugin } from '@capacitor/core'
import { Directory, Filesystem } from '@capacitor/filesystem'
import { base64ToBytes, bytesToBase64, CHUNK, concatBytes, memorySink, memorySource, type ByteSink, type ByteSource } from './bytes'

/**
 * Lectura y escritura de archivos grandes sin pasarlos enteros por el puente nativo.
 * Pasar decenas de MB en base64 de una vez agota la memoria del WebView en Android.
 */

const native = () => Capacitor.isNativePlatform()

/** Plugin propio (android/app/src/main/java/.../BackupFilePlugin.java): archivos grandes sin pasarlos por la web. */
export const BackupFile = registerPlugin<{
  /** «Guardar como» de Android: se elige el sitio y se copia allí. Si se cancela, falla con «cancelled». */
  saveAs(o: { path: string; name: string; mimeType: string }): Promise<void>
  /** Trae a la carpeta de lo que está a medias un archivo elegido (content://) para poder leerlo por trozos. */
  bring(o: { uri: string }): Promise<{ path: string }>
  /** Un trozo de un archivo de la app, en base64. */
  read(o: { path: string; offset: number; length: number }): Promise<{ data: string }>
}>('BackupFile')

/** Escribe bytes en un archivo por trozos. */
export async function writeBytes(path: string, bytes: Uint8Array, directory: Directory): Promise<void> {
  if (bytes.length === 0) {
    await Filesystem.writeFile({ path, data: '', directory, recursive: true })
    return
  }
  for (let offset = 0; offset < bytes.length; offset += CHUNK) {
    const data = bytesToBase64(bytes.subarray(offset, offset + CHUNK))
    if (offset === 0) await Filesystem.writeFile({ path, data, directory, recursive: true })
    else await Filesystem.appendFile({ path, data, directory })
  }
}

/** Escribe base64 en un archivo por trozos (los cortes caen en múltiplos de 4 caracteres). */
export async function writeBase64(path: string, data: string, directory: Directory): Promise<void> {
  const size = (CHUNK / 3) * 4
  if (data.length <= size) {
    await Filesystem.writeFile({ path, data, directory, recursive: true })
    return
  }
  for (let offset = 0; offset < data.length; offset += size) {
    const part = data.slice(offset, offset + size)
    if (offset === 0) await Filesystem.writeFile({ path, data: part, directory, recursive: true })
    else await Filesystem.appendFile({ path, data: part, directory })
  }
}

/**
 * Lee un archivo (ruta file:// o content://) directamente como bytes, a través del servidor
 * local del WebView, sin pasar por base64.
 */
export async function readBytesFromUri(uri: string): Promise<Uint8Array> {
  const url = native() ? Capacitor.convertFileSrc(uri) : uri
  const res = await fetch(url)
  if (!res.ok) throw new Error(`No se pudo leer el archivo (${res.status})`)
  return new Uint8Array(await res.arrayBuffer())
}

/** En el navegador los archivos están en IndexedDB: se leen enteros. */
async function readWebFile(path: string, directory: Directory): Promise<Uint8Array> {
  const { data } = await Filesystem.readFile({ path, directory })
  return typeof data === 'string' ? base64ToBytes(data) : new Uint8Array(await data.arrayBuffer())
}

/**
 * Cuánto se pide en cada viaje al plugin, y cuántos a la vez: el puente con la web va mucho más lento cuanto mayor es
 * el mensaje (3 MB de una vez tardan unas seis veces más que en trozos pequeños).
 */
const READ_PIECE = 128 * 1024
const READS_AT_ONCE = 4

/**
 * Un archivo de la app para leerlo por trozos. En el móvil lee el plugin propio: el servidor del WebView ignora dónde
 * empieza el trozo, y el plugin de archivos, pasados los 2 GB, lee otra vez desde el principio.
 */
export async function fileSource(path: string, directory: Directory): Promise<ByteSource> {
  if (!native()) return memorySource(await readWebFile(path, directory))
  const { size, uri } = await Filesystem.stat({ path, directory })
  return {
    size,
    async read(offset, length) {
      const end = Math.min(offset + length, size)
      if (end <= offset) return new Uint8Array(0)
      const starts: number[] = []
      for (let at = offset; at < end; at += READ_PIECE) starts.push(at)
      const pieces: Uint8Array[] = []
      for (let i = 0; i < starts.length; i += READS_AT_ONCE) {
        const read = starts.slice(i, i + READS_AT_ONCE).map((at) => BackupFile.read({ path: uri, offset: at, length: Math.min(READ_PIECE, end - at) }))
        for (const { data } of await Promise.all(read)) pieces.push(base64ToBytes(data))
      }
      return concatBytes(pieces)
    },
  }
}

/** Dónde se va escribiendo lo que aún no está entero. Lo que quede de un corte se limpia al arrancar. */
export const PARTIAL_DIR = 'a-medias'
let partials = 0

/** Escribe `path` por trozos: primero con un nombre temporal y, ya entero, en su sitio. */
export function fileSink(path: string, directory: Directory): ByteSink {
  const temp = `${PARTIAL_DIR}/${Date.now()}-${++partials}`
  const memory = native() ? null : memorySink()
  let started = false
  const write = async (bytes: Uint8Array) => {
    const data = bytesToBase64(bytes)
    if (started) await Filesystem.appendFile({ path: temp, data, directory })
    else await Filesystem.writeFile({ path: temp, data, directory, recursive: true })
    started = true
  }
  return {
    write: memory ? memory.write : write,
    async close() {
      if (memory) return void (await Filesystem.writeFile({ path, data: bytesToBase64(memory.bytes()), directory, recursive: true }))
      if (!started) await write(new Uint8Array(0))
      const dir = path.slice(0, path.lastIndexOf('/'))
      await Filesystem.mkdir({ path: dir, directory, recursive: true }).catch(() => {}) // Ya existe.
      await Filesystem.rename({ from: temp, to: path, directory, toDirectory: directory })
    },
    async abort() {
      if (started) await Filesystem.deleteFile({ path: temp, directory }).catch(() => {})
    },
  }
}
