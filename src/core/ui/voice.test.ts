/**
 * La voz de la casa (Cristal, §9 y §14): en el código de la app, comentarios incluidos,
 * no aparecen las muletillas que la voz prohíbe ni emojis.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { describe, expect, it } from 'vitest'

const SRC = new URL('../..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name)
    return statSync(p).isDirectory() ? walk(p) : [p]
  })
}
const rel = (f: string) => relative(SRC, f).split(sep).join('/')
const FILES = walk(SRC)
  .filter((f) => /\.(tsx?|css|html)$/.test(f))
  .filter((f) => !/\.test\.tsx?$/.test(f) && !rel(f).startsWith('test/') && !rel(f).startsWith('dev/'))

const BANNED: [string, RegExp][] = [
  ['¿Estás seguro', /¿Estás segur[oa]/i],
  ['Cargando…', /Cargando(…|\.\.\.)/i],
  ['pronto', /\bpronto\b/i],
  ['¡Ups', /¡Ups/i],
  ['nosotros', /\bnosotros\b/i],
  ['emoji', /\p{Extended_Pictographic}/u],
  // La app es pública: ni el nombre antiguo ni el sello en lo que se ve. Lo de casa (nombres, el coche, el móvil) lo
  // caza src/casaFuera.test.ts en todo el repo.
  ['PersonalOS', /PersonalOS/],
  ['el sello «Hecho en casa por…»', /Hecho en casa por/i],
  ['Próximamente (la sección ya no existe: es Inicio)', /Próximamente/],
]

describe('la voz de la casa', () => {
  for (const [what, re] of BANNED) {
    it(`sin «${what}» en src/ (tampoco en los comentarios)`, () => {
      const hits = FILES.flatMap((f) =>
        readFileSync(f, 'utf8')
          .split('\n')
          .flatMap((line, i) => (re.test(line) ? [`${rel(f)}:${i + 1}: ${line.trim().slice(0, 100)}`] : [])),
      )
      expect(hits).toEqual([])
    })
  }
})
