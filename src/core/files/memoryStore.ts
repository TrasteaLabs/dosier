import type { FileStore } from './types'

/** Almacén en memoria para los tests. */
export function memoryFileStore(): FileStore & { files: Map<string, string> } {
  const files = new Map<string, string>()
  return {
    files,
    async save(source, storageName) {
      const path = `attachments/${storageName}`
      const data = source.kind === 'base64' ? source.data : btoa(`contenido de ${source.path}`)
      files.set(path, data)
      return { path, size: Math.floor((data.length * 3) / 4) }
    },
    async readBase64(path) {
      const data = files.get(path)
      if (data === undefined) throw new Error(`No existe ${path}`)
      return data
    },
    async readBytes(path) {
      return Uint8Array.from(atob(await this.readBase64(path)), (c) => c.charCodeAt(0))
    },
    async displayUrl(path, mimeType) {
      return `data:${mimeType};base64,${await this.readBase64(path)}`
    },
    async open() {},
    async exists(path) {
      return files.has(path)
    },
    async remove(path) {
      files.delete(path)
    },
    async list() {
      return [...files.keys()]
    },
  }
}
