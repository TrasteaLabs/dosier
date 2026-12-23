import { FilePicker } from '@capawesome/capacitor-file-picker'
import { exportFile } from './backupIo'
import { readBytesFromUri } from './files/nativeIo'

/** Elegir y guardar archivos de texto pequeños. */

/**
 * JSON, texto y tipo desconocido: según de dónde venga (Descargas, Drive, mensajería), Android le pone uno u otro a un
 * `.json`. Lo que cuenta es lo que hay dentro.
 */
const TEXT_TYPES = ['application/json', 'text/*', 'application/octet-stream']

export class FileTooBig extends Error {}

/** Deja elegir un archivo y lo lee como texto. null si se cancela; `FileTooBig` si pasa de `maxBytes`, sin leerlo. */
export async function pickTextFile(maxBytes: number): Promise<string | null> {
  let picked
  try {
    picked = (await FilePicker.pickFiles({ types: TEXT_TYPES, limit: 1 })).files[0]
  } catch (e) {
    if (String(e).toLowerCase().includes('cancel')) return null
    throw e
  }
  if (!picked) return null
  if (picked.size > maxBytes) throw new FileTooBig()
  const bytes = picked.blob ? new Uint8Array(await picked.blob.arrayBuffer()) : picked.path ? await readBytesFromUri(picked.path) : null
  if (!bytes) throw new Error('No se pudo leer el archivo')
  // Un archivo de Drive puede no decir lo que ocupa hasta leerlo.
  if (bytes.length > maxBytes) throw new FileTooBig()
  return decodeText(bytes)
}

/** UTF-8, o UTF-16 si lo dice su marca: así guarda los textos PowerShell. */
export function decodeText(bytes: Uint8Array): string {
  const encoding = bytes[0] === 0xff && bytes[1] === 0xfe ? 'utf-16le' : bytes[0] === 0xfe && bytes[1] === 0xff ? 'utf-16be' : 'utf-8'
  return new TextDecoder(encoding).decode(bytes)
}

/** Lo guarda donde se elija. false si se cancela. */
export const saveTextFile = (fileName: string, mimeType: string, text: string): Promise<boolean> =>
  exportFile(fileName, mimeType, async (sink) => {
    await sink.write(new TextEncoder().encode(text))
    await sink.close()
  })
