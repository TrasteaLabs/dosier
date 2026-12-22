import { Inflate, strFromU8, Zip, ZipDeflate, ZipPassThrough } from 'fflate'
import { CHUNK, concatBytes, type ByteSink, type ByteSource } from './files/bytes'

/**
 * Zip por trozos (decisión 0018). Escribe con `Zip` de fflate. Para leer no se usa su `Unzip`: recorre el archivo de
 * principio a fin y, en lo guardado sin comprimir, tiene que adivinar dónde acaba cada archivo buscando unas marcas
 * que también pueden salir dentro de una foto. Aquí se lee el índice del final, que dice dónde está cada cosa.
 */

export class ZipError extends Error {}

const LIMIT = 0xffffffff

export interface ZipWriter {
  /** Texto o datos pequeños, comprimidos. */
  add(name: string, bytes: Uint8Array): Promise<void>
  /** Un archivo tal cual (las fotos y los PDF ya vienen comprimidos), trozo a trozo. */
  addFile(name: string, source: ByteSource, onBytes?: (n: number) => void): Promise<void>
  finish(): Promise<void>
}

export function zipWriter(sink: ByteSink): ZipWriter {
  let out: Uint8Array[] = []
  let total = 0
  let failed: Error | null = null
  const zip = new Zip((err, chunk) => {
    if (err) failed = err
    else out.push(chunk)
  })
  // fflate entrega lo escrito al momento; aquí se espera al disco antes de darle más.
  async function drain() {
    if (failed) throw failed
    const parts = out
    out = []
    for (const p of parts) {
      total += p.length
      if (total >= LIMIT) throw new ZipError('La copia pasa de 4 GB, que es lo más que cabe en un .zip.')
      await sink.write(p)
    }
  }
  return {
    async add(name, bytes) {
      const f = new ZipDeflate(name, { level: 6 })
      zip.add(f)
      f.push(bytes, true)
      await drain()
    },
    async addFile(name, source, onBytes) {
      const f = new ZipPassThrough(name)
      zip.add(f)
      for (let at = 0; at < source.size; ) {
        const part = await source.read(at, Math.min(CHUNK, source.size - at))
        if (!part.length) throw new ZipError(`No se pudo leer entero ${name}`)
        at += part.length
        f.push(part, at >= source.size)
        await drain()
        onBytes?.(part.length)
      }
      if (source.size === 0) f.push(new Uint8Array(0), true)
      await drain()
    },
    async finish() {
      zip.end()
      await drain()
    },
  }
}

export interface ZipEntry {
  name: string
  /** Tamaño ya descomprimido. */
  size: number
  packedSize: number
  method: number
  crc: number
  offset: number
}

export interface ZipReader {
  entries: Map<string, ZipEntry>
  read(name: string): Promise<Uint8Array>
  /** El contenido, trozo a trozo. Falla si no es el que se guardó (tamaño y suma de control). */
  stream(name: string, onChunk: (bytes: Uint8Array) => Promise<void>): Promise<void>
}

const CRC = new Int32Array(256).map((_, i) => {
  let c = i
  for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ -306674912 : c >>> 1
  return c
})
function crc32(bytes: Uint8Array, from: number): number {
  let c = from
  for (let i = 0; i < bytes.length; i++) c = CRC[(c ^ bytes[i]) & 255] ^ (c >>> 8)
  return c
}

const END = 0x06054b50
const CENTRAL = 0x02014b50
const LOCAL = 0x04034b50
const END_MAX = 22 + 0xffff

const view = (b: Uint8Array) => new DataView(b.buffer, b.byteOffset, b.byteLength)

async function readExactly(source: ByteSource, offset: number, length: number): Promise<Uint8Array> {
  const parts: Uint8Array[] = []
  for (let got = 0; got < length; ) {
    const part = await source.read(offset + got, length - got)
    if (!part.length) throw new ZipError('El .zip está cortado')
    parts.push(part)
    got += part.length
  }
  return concatBytes(parts.length ? parts : [new Uint8Array(0)])
}

export async function openZip(source: ByteSource): Promise<ZipReader> {
  const tailSize = Math.min(source.size, END_MAX)
  const tail = await readExactly(source, source.size - tailSize, tailSize)
  const t = view(tail)
  let end = tail.length - 22
  while (end >= 0 && t.getUint32(end, true) !== END) end--
  if (end < 0) throw new ZipError('No es un .zip')
  const count = t.getUint16(end + 10, true)
  const size = t.getUint32(end + 12, true)
  const start = t.getUint32(end + 16, true)
  if (start === LIMIT || start + size > source.size) throw new ZipError('El .zip está dañado')

  const index = await readExactly(source, start, size)
  const v = view(index)
  const entries = new Map<string, ZipEntry>()
  for (let i = 0, at = 0; i < count; i++) {
    if (at + 46 > index.length || v.getUint32(at, true) !== CENTRAL) throw new ZipError('El .zip está dañado')
    const nameLength = v.getUint16(at + 28, true)
    const name = strFromU8(index.subarray(at + 46, at + 46 + nameLength), !(v.getUint16(at + 8, true) & 0x800))
    entries.set(name, {
      name,
      method: v.getUint16(at + 10, true),
      crc: v.getUint32(at + 16, true),
      packedSize: v.getUint32(at + 20, true),
      size: v.getUint32(at + 24, true),
      offset: v.getUint32(at + 42, true),
    })
    at += 46 + nameLength + v.getUint16(at + 30, true) + v.getUint16(at + 32, true)
  }

  async function stream(name: string, onChunk: (bytes: Uint8Array) => Promise<void>) {
    const e = entries.get(name)
    if (!e) throw new ZipError(`Falta ${name}`)
    if (e.method !== 0 && e.method !== 8) throw new ZipError(`No se puede descomprimir ${name}`)
    const head = view(await readExactly(source, e.offset, 30))
    if (head.getUint32(0, true) !== LOCAL) throw new ZipError(`${name} está dañado`)
    const from = e.offset + 30 + head.getUint16(26, true) + head.getUint16(28, true)

    let crc = -1
    let got = 0
    const give = async (b: Uint8Array) => {
      if (!b.length) return
      crc = crc32(b, crc)
      got += b.length
      if (got > e.size) throw new ZipError(`${name} está dañado`)
      await onChunk(b)
    }
    let out: Uint8Array[] = []
    const inflate = e.method === 8 ? new Inflate((b) => void out.push(b)) : null
    for (let at = 0; at < e.packedSize; ) {
      const part = await readExactly(source, from + at, Math.min(CHUNK, e.packedSize - at))
      at += part.length
      if (!inflate) {
        await give(part)
        continue
      }
      try {
        inflate.push(part, at >= e.packedSize)
      } catch {
        throw new ZipError(`${name} está dañado`)
      }
      const parts = out
      out = []
      for (const p of parts) await give(p)
    }
    if (got !== e.size || (~crc >>> 0) !== e.crc) throw new ZipError(`${name} está dañado`)
  }

  return {
    entries,
    stream,
    async read(name) {
      const parts: Uint8Array[] = []
      await stream(name, async (b) => void parts.push(b.slice()))
      return concatBytes(parts.length ? parts : [new Uint8Array(0)])
    },
  }
}
