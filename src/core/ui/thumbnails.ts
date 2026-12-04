import { useEffect, useState } from 'react'
import type { Attachment } from '../attachments'
import { useServices } from '../services'
import type { FileStore } from '../files/types'

/**
 * Miniaturas de las fotos para las listas y la cuadrícula: una cuadrícula con cien fotos
 * enteras no se desplaza fina en el móvil. Se hacen una vez (fuera del hilo principal cuando
 * se puede) y se guardan en la caché del navegador de este dispositivo, no en la base de
 * datos ni en la copia: si se pierden, se vuelven a hacer.
 */

/** Lado mayor de la miniatura, en píxeles de imagen (≈ 2× la casilla más grande de la cuadrícula). */
export const THUMB_SIZE = 384
const CACHE = 'dosier-miniaturas-1'
const MAX_PARALLEL = 2

const memory = new Map<string, string>()
const inflight = new Map<string, Promise<string | null>>()
let running = 0
const queue: (() => void)[] = []

async function slot<T>(fn: () => Promise<T>): Promise<T> {
  if (running >= MAX_PARALLEL) await new Promise<void>((r) => queue.push(r))
  running++
  try {
    return await fn()
  } finally {
    running--
    queue.shift()?.()
  }
}

const cacheKey = (path: string) => `https://miniatura.invalid/${encodeURIComponent(path)}`

async function fromCache(path: string): Promise<Blob | null> {
  if (typeof caches === 'undefined') return null
  try {
    const hit = await (await caches.open(CACHE)).match(cacheKey(path))
    return hit ? await hit.blob() : null
  } catch {
    return null
  }
}

async function toCache(path: string, blob: Blob) {
  if (typeof caches === 'undefined') return
  try {
    await (await caches.open(CACHE)).put(cacheKey(path), new Response(blob, { headers: { 'content-type': blob.type } }))
  } catch {
    // Sin caché (p. ej. sin espacio): se rehará la próxima vez.
  }
}

async function makeThumb(files: FileStore, path: string, mime: string): Promise<Blob | null> {
  if (typeof createImageBitmap === 'undefined') return null
  const source = await (await fetch(await files.displayUrl(path, mime))).blob()
  const probe = await createImageBitmap(source)
  const scale = Math.min(1, THUMB_SIZE / Math.max(probe.width, probe.height))
  const width = Math.max(1, Math.round(probe.width * scale))
  const height = Math.max(1, Math.round(probe.height * scale))
  probe.close()
  const bitmap = await createImageBitmap(source, { resizeWidth: width, resizeHeight: height, resizeQuality: 'medium' })
  try {
    if (typeof OffscreenCanvas !== 'undefined') {
      const canvas = new OffscreenCanvas(width, height)
      canvas.getContext('2d')?.drawImage(bitmap, 0, 0)
      return await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.8 })
    }
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    canvas.getContext('2d')?.drawImage(bitmap, 0, 0)
    return await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.8))
  } finally {
    bitmap.close()
  }
}

async function thumbnailUrl(files: FileStore, path: string, mime: string): Promise<string | null> {
  const known = memory.get(path)
  if (known) return known
  let p = inflight.get(path)
  if (!p) {
    p = slot(async () => {
      let blob = await fromCache(path)
      if (!blob) {
        try {
          blob = await makeThumb(files, path, mime)
        } catch {
          blob = null
        }
        if (blob) await toCache(path, blob)
      }
      // Si no se pudo hacer la miniatura, la foto entera: mejor lenta que en blanco.
      const url = blob ? URL.createObjectURL(blob) : await files.displayUrl(path, mime)
      memory.set(path, url)
      return url
    }).finally(() => inflight.delete(path))
    inflight.set(path, p)
  }
  return p
}

/** URL de la miniatura de una foto (undefined mientras se hace o si no es una imagen). */
export function useThumbnailUrl(a: Pick<Attachment, 'storagePath' | 'mimeType'> | null | undefined): string | undefined {
  const { files } = useServices()
  const path = a?.storagePath
  const mime = a?.mimeType
  const [url, setUrl] = useState<string | undefined>(() => (path ? memory.get(path) : undefined))
  useEffect(() => {
    let alive = true
    if (!path || !mime?.startsWith('image/')) {
      setUrl(undefined)
      return
    }
    const known = memory.get(path)
    if (known) {
      setUrl(known)
      return
    }
    setUrl(undefined)
    thumbnailUrl(files, path, mime)
      .then((u) => alive && setUrl(u ?? undefined))
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [path, mime, files])
  return url
}
