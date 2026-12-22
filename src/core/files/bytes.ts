/** Bytes por trozos: lo que permite hacer y traer copias de cientos de megas sin tenerlas enteras en memoria. */

/** 3 MiB: múltiplo de 3, así cada trozo se codifica en base64 sin relleno intermedio. */
export const CHUNK = 3 * 1024 * 1024

/** De dónde se lee: por posición, como un archivo abierto. */
export interface ByteSource {
  size: number
  /** Lee `length` bytes desde `offset` (menos, si se acaba). */
  read(offset: number, length: number): Promise<Uint8Array>
}

/** A dónde se escribe, siempre por el final. */
export interface ByteSink {
  write(bytes: Uint8Array): Promise<void>
  /** Lo escrito queda en su sitio. Hasta aquí, no hay nada a la vista. */
  close(): Promise<void>
  /** Se deja como si no se hubiera empezado. */
  abort(): Promise<void>
}

export function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

export function bytesToBase64(bytes: Uint8Array): string {
  let bin = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) bin += String.fromCharCode(...bytes.subarray(i, i + chunk))
  return btoa(bin)
}

export function concatBytes(parts: Uint8Array[]): Uint8Array {
  if (parts.length === 1) return parts[0]
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let at = 0
  for (const p of parts) {
    out.set(p, at)
    at += p.length
  }
  return out
}

export const memorySource = (bytes: Uint8Array): ByteSource => ({
  size: bytes.length,
  read: async (offset, length) => bytes.subarray(offset, offset + length),
})

/** Junta en memoria lo escrito (tests, navegador y generadores de datos). */
export function memorySink(): ByteSink & { bytes(): Uint8Array } {
  let parts: Uint8Array[] = []
  return {
    write: async (b) => void parts.push(b.slice()),
    close: async () => {},
    abort: async () => void (parts = []),
    bytes: () => concatBytes(parts.length ? parts : [new Uint8Array(0)]),
  }
}

/** Junta los trozos pequeños (cabeceras, archivos de pocos KB) para no hacer un viaje al disco por cada uno. */
export function buffered(sink: ByteSink, size = CHUNK): ByteSink {
  let parts: Uint8Array[] = []
  let pending = 0
  async function flush(all: boolean) {
    if (!pending || (!all && pending < size)) return
    const bytes = concatBytes(parts)
    parts = []
    pending = 0
    let at = 0
    for (; at + size <= bytes.length; at += size) await sink.write(bytes.subarray(at, at + size))
    if (at === bytes.length) return
    if (all) return sink.write(bytes.subarray(at))
    parts = [bytes.slice(at)]
    pending = bytes.length - at
  }
  return {
    async write(b) {
      if (!b.length) return
      parts.push(b)
      pending += b.length
      await flush(false)
    },
    async close() {
      await flush(true)
      await sink.close()
    },
    abort: () => sink.abort(),
  }
}
