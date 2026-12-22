import { Capacitor, registerPlugin } from '@capacitor/core'
import { Directory, Filesystem } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'
import { FileOpener } from '@capacitor-community/file-opener'
import { base64ToBytes } from './bytes'
import type { FileSource, FileStore } from './types'
import { fileSink, fileSource, readBytesFromUri, writeBase64, writeBytes } from './nativeIo'

const DIR = 'attachments'
const directory = Directory.Data
/** Las copias con nombre legible de lo que se envía, en la caché. */
export const SEND_DIR = 'enviar'

/** Plugin propio (android/app/src/main/java/.../PdfThumbPlugin.java). */
const PdfThumb = registerPlugin<{ firstPage(o: { path: string; size: number }): Promise<{ data: string }> }>('PdfThumb')

async function blobToBase64(blob: Blob): Promise<string> {
  const buffer = new Uint8Array(await blob.arrayBuffer())
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < buffer.length; i += chunk) {
    binary += String.fromCharCode(...buffer.subarray(i, i + chunk))
  }
  return btoa(binary)
}

/**
 * Archivos en el almacenamiento privado de la app (Android) o en IndexedDB (navegador).
 * Nada sale del dispositivo.
 */
export function capacitorFileStore(): FileStore {
  const native = Capacitor.isNativePlatform()

  async function sizeOf(path: string): Promise<number> {
    try {
      return (await Filesystem.stat({ path, directory })).size
    } catch {
      return 0
    }
  }

  async function writeFromSource(source: FileSource, path: string) {
    if (source.kind === 'base64') {
      await writeBase64(path, source.data, directory)
      return
    }
    if (native) {
      try {
        // Copia directa: no pasa el archivo por memoria.
        await Filesystem.copy({ from: source.path, to: path, toDirectory: directory })
        return
      } catch {
        // Algunas URIs (content://) no se pueden copiar así; se leen y se escriben.
      }
    }
    await writeBytes(path, await readBytesFromUri(source.path), directory)
  }

  return {
    async save(source, storageName) {
      try {
        await Filesystem.mkdir({ path: DIR, directory, recursive: true })
      } catch {
        // Ya existe.
      }
      const path = `${DIR}/${storageName}`
      await writeFromSource(source, path)
      return { path, size: await sizeOf(path) }
    },
    async readBase64(path) {
      const { data } = await Filesystem.readFile({ path, directory })
      return typeof data === 'string' ? data : blobToBase64(data)
    },
    source: (path) => fileSource(path, directory),
    async create(storageName) {
      const path = `${DIR}/${storageName}`
      return { ...fileSink(path, directory), path }
    },
    async displayUrl(path, mimeType) {
      if (native) {
        const { uri } = await Filesystem.getUri({ path, directory })
        return Capacitor.convertFileSrc(uri)
      }
      return `data:${mimeType};base64,${await this.readBase64(path)}`
    },
    async open(path, mimeType) {
      if (native) {
        const { uri } = await Filesystem.getUri({ path, directory })
        await FileOpener.open({ filePath: uri, contentType: mimeType, openWithDefault: true })
        return
      }
      const bytes = Uint8Array.from(atob(await this.readBase64(path)), (c) => c.charCodeAt(0))
      const url = URL.createObjectURL(new Blob([bytes], { type: mimeType }))
      window.open(url, '_blank', 'noopener')
    },
    async firstPage(path, size) {
      if (!native) return null
      try {
        const { uri } = await Filesystem.getUri({ path, directory })
        const { data } = await PdfThumb.firstPage({ path: uri, size })
        return new Blob([base64ToBytes(data) as Uint8Array<ArrayBuffer>], { type: 'image/jpeg' })
      } catch {
        return null
      }
    },
    async send(items) {
      if (!native) {
        // En el navegador no hay «Compartir» con archivos en el que confiar: se descargan.
        for (const { path, name, mimeType } of items) {
          const a = document.createElement('a')
          a.href = await this.displayUrl(path, mimeType)
          a.download = name
          a.click()
        }
        return
      }
      // Una carpeta por envío: la otra app puede seguir leyendo el anterior. La limpieza al arrancar (cleanup.ts) las quita.
      const dir = `${SEND_DIR}/${Date.now()}`
      await Filesystem.mkdir({ path: dir, directory: Directory.Cache, recursive: true })
      const uris: string[] = []
      for (const { path, name } of items) {
        const { uri } = await Filesystem.copy({ from: path, directory, to: `${dir}/${name}`, toDirectory: Directory.Cache })
        uris.push(uri)
      }
      try {
        await Share.share({ files: uris, dialogTitle: 'Enviar' })
      } catch (e) {
        if (!/cancel/i.test(String((e as Error)?.message ?? e))) throw e
      }
    },
    async exists(path) {
      try {
        await Filesystem.stat({ path, directory })
        return true
      } catch {
        return false
      }
    },
    async stat(path) {
      try {
        const { size, mtime } = await Filesystem.stat({ path, directory })
        // El navegador guarda el tamaño del base64, no el del archivo.
        return { size: native ? size : (await fileSource(path, directory)).size, mtime: mtime ?? 0 }
      } catch {
        return null
      }
    },
    async remove(path) {
      try {
        await Filesystem.deleteFile({ path, directory })
      } catch {
        // Si no existe, no hay nada que borrar.
      }
    },
    async list() {
      try {
        const { files } = await Filesystem.readdir({ path: DIR, directory })
        return files.filter((f) => f.type === 'file').map((f) => `${DIR}/${f.name}`)
      } catch {
        return []
      }
    },
  }
}
