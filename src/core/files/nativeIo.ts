import { Capacitor } from '@capacitor/core'
import { Directory, Filesystem } from '@capacitor/filesystem'
import { bytesToBase64 } from '../backup'

/**
 * Lectura y escritura de archivos grandes sin pasarlos enteros por el puente nativo.
 * Pasar decenas de MB en base64 de una vez agota la memoria del WebView en Android.
 */

/** 3 MiB: múltiplo de 3, así cada trozo se codifica en base64 sin relleno intermedio. */
const CHUNK = 3 * 1024 * 1024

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
  const url = Capacitor.isNativePlatform() ? Capacitor.convertFileSrc(uri) : uri
  const res = await fetch(url)
  if (!res.ok) throw new Error(`No se pudo leer el archivo (${res.status})`)
  return new Uint8Array(await res.arrayBuffer())
}

export async function readBytes(path: string, directory: Directory): Promise<Uint8Array> {
  if (!Capacitor.isNativePlatform()) {
    // En el navegador los archivos están en IndexedDB: no tienen URL que se pueda descargar.
    const { data } = await Filesystem.readFile({ path, directory })
    return typeof data === 'string' ? Uint8Array.from(atob(data), (c) => c.charCodeAt(0)) : new Uint8Array(await data.arrayBuffer())
  }
  const { uri } = await Filesystem.getUri({ path, directory })
  return readBytesFromUri(uri)
}
