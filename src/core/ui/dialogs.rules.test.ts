/**
 * Un desplegable (`SelectField`) o el selector de enlaces abren una hoja, que va a `document.body`. Un diálogo normal
 * es un `<dialog>` nativo en la capa superior y deja inerte todo lo de fuera, también esa hoja: el desplegable no se
 * podría tocar. Así que lo que lleve uno de ellos tiene que ser un diálogo con `sheet` (jsdom no pinta la capa
 * superior, por eso se vigila en el código).
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { expect, it } from 'vitest'

const SRC = new URL('../..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name)
    return statSync(p).isDirectory() ? walk(p) : [p]
  })
}

/** La etiqueta de apertura que empieza en `from` (salta lo que va entre llaves). */
function openingTag(text: string, from: number): string {
  let depth = 0
  for (let i = from; i < text.length; i++) {
    const c = text[i]
    if (c === '{') depth++
    else if (c === '}') depth--
    else if (c === '>' && depth === 0) return text.slice(from, i + 1)
  }
  return text.slice(from)
}

it('ningún desplegable ni selector de enlaces dentro de un diálogo nativo', () => {
  const hits: string[] = []
  for (const f of walk(SRC).filter((f) => f.endsWith('.tsx'))) {
    const text = readFileSync(f, 'utf8')
    for (const m of text.matchAll(/<Dialog\b/g)) {
      const tag = openingTag(text, m.index)
      // La prop `sheet` suelta o `sheet={true}`; no vale la palabra en otro sitio (`open={sheet}`, una clase…).
      if (/\ssheet(?=\s|>|\/|=\{true\})/.test(tag) || tag.endsWith('/>')) continue
      const end = text.indexOf('</Dialog>', m.index)
      const body = text.slice(m.index + tag.length, end < 0 ? undefined : end)
      if (/<(SelectField|LinkPicker)\b/.test(body)) {
        const line = text.slice(0, m.index).split('\n').length
        hits.push(`${relative(SRC, f).split(sep).join('/')}:${line}`)
      }
    }
  }
  expect(hits).toEqual([])
})
