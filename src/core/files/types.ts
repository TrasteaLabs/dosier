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
  /** Contenido como bytes (para archivos grandes es mucho más eficiente que base64). */
  readBytes(path: string): Promise<Uint8Array>
  /** URL utilizable en un `<img>`. */
  displayUrl(path: string, mimeType: string): Promise<string>
  /** Abre el archivo con la app del sistema (visor de PDF, galería…). */
  open(path: string, mimeType: string): Promise<void>
  exists(path: string): Promise<boolean>
  remove(path: string): Promise<void>
  /** Rutas de todos los archivos guardados. */
  list(): Promise<string[]>
}

export const extensionFor = (fileName: string, mimeType: string): string => {
  const fromName = /\.([a-z0-9]{1,8})$/i.exec(fileName)?.[1]
  if (fromName) return fromName.toLowerCase()
  const known: Record<string, string> = {
    'application/pdf': 'pdf',
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    'image/heic': 'heic',
  }
  return known[mimeType] ?? 'bin'
}
