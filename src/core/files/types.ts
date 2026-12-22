import type { ByteSink, ByteSource } from './bytes'

/** Origen de un archivo que se va a guardar como adjunto. */
export type FileSource =
  /** Ruta o URI de un archivo ya existente en el dispositivo (cámara, selector de archivos, compartir). */
  | { kind: 'path'; path: string }
  /** Contenido en base64 (sin el prefijo `data:`). */
  | { kind: 'base64'; data: string }

/**
 * Almacén de los archivos adjuntos. Los archivos se guardan con un nombre interno
 * (`<id>.<ext>`); el nombre original va en la base de datos.
 */
export interface FileStore {
  /** Guarda el archivo y devuelve su ruta interna y su tamaño en bytes. */
  save(source: FileSource, storageName: string): Promise<{ path: string; size: number }>
  readBase64(path: string): Promise<string>
  /** URL utilizable en un `<img>`. */
  displayUrl(path: string, mimeType: string): Promise<string>
  /** Abre el archivo con la app del sistema (visor de PDF, galería…). */
  open(path: string, mimeType: string): Promise<void>
  /** La primera página de un PDF como imagen de `size` de lado mayor, o null si aquí no se puede (navegador, contraseña, roto). */
  firstPage(path: string, size: number): Promise<Blob | null>
  /** Los manda a otra app, cada uno con su nombre. Si se cancela allí, termina bien. */
  send(items: { path: string; name: string; mimeType: string }[]): Promise<void>
  /** Para leerlo por trozos (la copia de seguridad). */
  source(path: string): Promise<ByteSource>
  /** Para escribirlo por trozos. Va con un nombre temporal y solo ocupa su sitio al cerrarlo entero. */
  create(storageName: string): Promise<ByteSink & { path: string }>
  exists(path: string): Promise<boolean>
  /** Tamaño y fecha de modificación (ms), o null si no está. */
  stat(path: string): Promise<{ size: number; mtime: number } | null>
  remove(path: string): Promise<void>
  /** Rutas de todos los archivos guardados. */
  list(): Promise<string[]>
}

export const extensionFor = (fileName: string, mimeType: string): string => {
  const fromName = /\.([a-z0-9]{1,8})$/i.exec(fileName)?.[1].toLowerCase()
  const known: Record<string, string[]> = {
    'application/pdf': ['pdf'],
    'image/jpeg': ['jpg', 'jpeg', 'jpe', 'jfif'],
    'image/png': ['png'],
    'image/webp': ['webp'],
    'image/heic': ['heic', 'heif'],
  }
  // De un tipo conocido, solo las suyas: en «Contrato v1.2», el 2 no es una extensión.
  const own = known[mimeType]
  if (own) return fromName && own.includes(fromName) ? fromName : own[0]
  return fromName ?? 'bin'
}
