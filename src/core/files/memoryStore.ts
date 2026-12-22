import { base64ToBytes, bytesToBase64, memorySink, memorySource } from './bytes'
import type { FileStore } from './types'

/** Almacén en memoria para los tests. */
export function memoryFileStore(): FileStore & { files: Map<string, string>; sent: Parameters<FileStore['send']>[0][] } {
  const files = new Map<string, string>()
  const sent: Parameters<FileStore['send']>[0][] = []
  return {
    files,
    sent,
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
    async source(path) {
      return memorySource(base64ToBytes(await this.readBase64(path)))
    },
    async create(storageName) {
      const sink = memorySink()
      const path = `attachments/${storageName}`
      return { ...sink, path, close: async () => void files.set(path, bytesToBase64(sink.bytes())) }
    },
    async displayUrl(path, mimeType) {
      return `data:${mimeType};base64,${await this.readBase64(path)}`
    },
    async open() {},
    firstPage: async () => null,
    async send(items) {
      sent.push(items)
    },
    async exists(path) {
      return files.has(path)
    },
    async stat(path) {
      const data = files.get(path)
      return data === undefined ? null : { size: base64ToBytes(data).length, mtime: 0 }
    },
    async remove(path) {
      files.delete(path)
    },
    async list() {
      return [...files.keys()]
    },
  }
}
