/**
 * Las palabras de casa (encargo 004, como en Cuaderno): los nombres de la familia, su ciudad y el usuario del correo
 * personal. Van como huellas SHA-256 de la palabra en minúsculas y sin tildes, para que el cazador no tenga que
 * escribir los nombres que caza en un repo público. No es un secreto (una lista de nombres los encuentra), solo no se
 * leen de pasada. Son las mismas que las de Cuaderno: es la misma casa.
 */
import { createHash } from 'node:crypto'

export const HOME_WORDS = [
  'd277670919a94ba361be1887d39852c3f31d7eed817343cbb70fcd8910841f86',
  '24d4b96f58da6d4a8512313bbd02a28ebf0ca95dec6e4c86ef78ce7f01e788ac',
  'ee7d81103f122bb171ce1eb2b8da9b44403f2b2da7924b48b3fafe0ba36b5a81',
  '00c0ca72f1be07fa98b45e285a21fa5b875bbd2f93da84d85e46984729f915da',
  '91decd0c42b79a764bbc9d12792363115ad4392c5b91e731c772141575daf369',
  '5d61be131f92c97c610a63f0dcbc66f5040b5e1f1f03124d1ccfb65ba3e4440e',
]

export const wordHash = (word: string) =>
  createHash('sha256')
    .update(word.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase())
    .digest('hex')

/** Las palabras de `text` que son de casa. Una palabra es una tira de letras entera, no un trozo de otra. */
export function homeWords(text: string, list: readonly string[] = HOME_WORDS): string[] {
  return (text.normalize('NFC').match(/\p{L}+/gu) ?? []).filter((w) => list.includes(wordHash(w)))
}
