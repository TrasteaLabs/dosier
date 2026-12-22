import type { Attachment } from './attachments'
import { extensionFor, type FileStore } from './files/types'

/**
 * «Enviar» (encargo 006): los papeles salen a otra app con «Compartir» de Android, con un nombre que se entiende. En la
 * app se guardan con uno interno (`<id>.pdf`), que a quien los recibe no le dice nada.
 */

export type SendItem = Pick<Attachment, 'title' | 'fileName' | 'mimeType' | 'storagePath'>

/** Largo máximo del nombre, sin la extensión: de sobra para leerlo, y lejos del límite de Android (255 bytes). */
const MAX = 80

/**
 * Un título como nombre de archivo: fuera lo que Android, Windows o un correo no admiten, y lo que haría que la otra app
 * no supiera qué tipo de archivo es.
 */
export function cleanFileName(title: string): string {
  const name = [
    ...title
      .normalize('NFC')
      .replace(/[/\\|:]+/g, '-')
      // eslint-disable-next-line no-control-regex -- los de control son justo lo que se quita
      .replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, ' ')
      .replace(/[*?"<>#%!~']/g, '')
      .replace(/\s+/g, ' ')
      .replace(/^[\s.-]+|[\s.-]+$/g, ''),
  ]
    .slice(0, MAX)
    .join('')
    .trim()
  return name || 'Papel'
}

/** Los nombres con los que se envían, sin repetir ninguno: «Factura.pdf», «Factura 2.pdf». */
export function sendNames(items: Pick<SendItem, 'title' | 'fileName' | 'mimeType'>[]): string[] {
  const used = new Set<string>()
  return items.map((item) => {
    const ext = extensionFor(item.fileName, item.mimeType)
    // Un título que ya trae su extensión («contrato.pdf») no la lleva dos veces.
    const title = item.title.toLowerCase().endsWith(`.${ext}`) ? item.title.slice(0, -ext.length - 1) : item.title
    const base = cleanFileName(title)
    let name = `${base}.${ext}`
    for (let n = 2; used.has(name.toLowerCase()); n++) name = `${base} ${n}.${ext}`
    used.add(name.toLowerCase())
    return name
  })
}

/** Las páginas de un papel, con su nombre: «Seguro del hogar», o «Seguro del hogar 1», «Seguro del hogar 2»… */
export const pagesToSend = (title: string, pages: SendItem[]): SendItem[] =>
  pages.map((p, i) => ({ ...p, title: !title.trim() ? p.title : pages.length > 1 ? `${title} ${i + 1}` : title }))

/** Abre «Compartir» con estos papeles. Que se cancele allí no es un fallo. */
export async function sendFiles(files: FileStore, items: SendItem[]): Promise<void> {
  const names = sendNames(items)
  await files.send(items.map((item, i) => ({ path: item.storagePath, mimeType: item.mimeType, name: names[i] })))
}
