import { Capacitor } from '@capacitor/core'
import { Directory, Filesystem } from '@capacitor/filesystem'
import { base64ToBytes, bytesToBase64, CHUNK, concatBytes, memorySink, memorySource, type ByteSink, type ByteSource } from './bytes'

/**
 * Lectura y escritura de archivos grandes sin pasarlos enteros por el puente nativo.
 * Pasar decenas de MB en base64 de una vez agota la memoria del WebView en Android.
 */

const native = () => Capacitor.isNativePlatform()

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
 * Lo que se pide al plugin en cada lectura, y cuántas a la vez. Su lectura con posición se vuelve mucho más lenta
 * cuanto mayor es el trozo (3 MB de una vez tardan seis veces más que en trozos de 128 KB).
 */
const READ_PIECE = 128 * 1024
const READS_AT_ONCE = 4

/**
 * Un archivo de la app para leerlo por trozos. En el móvil, cada lectura pide al plugin solo su trozo: pedirlo por el
 * servidor del WebView con `Range` trae el archivo entero (Capacitor ignora dónde empieza).
 */
export async function fileSource(path: string, directory: Directory): Promise<ByteSource> {
  if (!native()) return memorySource(await readWebFile(path, directory))
  const { size } = await Filesystem.stat({ path, directory })
  return {
    size,
    async read(offset, length) {
      const end = Math.min(offset + length, size)
      if (end <= offset) return new Uint8Array(0)
      const starts: number[] = []
      for (let at = offset; at < end; at += READ_PIECE) starts.push(at)
      const pieces: Uint8Array[] = []
      for (let i = 0; i < starts.length; i += READS_AT_ONCE) {
        const read = await Promise.all(
          starts.slice(i, i + READS_AT_ONCE).map(async (at) => {
            const { data } = await Filesystem.readFile({ path, directory, offset: at, length: Math.min(READ_PIECE, end - at) })
            return base64ToBytes(data as string)
          }),
        )
        pieces.push(...read)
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
