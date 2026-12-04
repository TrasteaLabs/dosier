import { describe, expect, it } from 'vitest'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { HOME_WORDS, homeWords, wordHash } from './test/casa'

/**
 * Nada de casa en lo que irá al repo público (encargo 004, como en Cuaderno): todo el árbol de git, no solo `src/`
 * (también `docs/`, `scripts/`, `.claude/`, `android/` y la raíz). Falla con un nombre de la familia o su ciudad
 * (`test/casa.ts`), un correo personal, una ruta de este PC, el móvil de casa o el paquete de la app de antes fuera de
 * donde se cuenta la mudanza. Las imágenes no se leen: se miran (lista en `docs/publicar.md`).
 */

// Los encargos 001 a 004 cuentan cómo se usa la app en casa: no van al repo público (el corte los deja fuera; copia en
// `../Dosier-encargos-privados/`). Solo esos cuatro: los encargos nuevos viven en el repo público y el cazador los
// mira como todo lo demás.
const PRIVATE = ['docs/encargos/001-', 'docs/encargos/002-', 'docs/encargos/003-', 'docs/encargos/004-']
// El cazador escribe lo que caza (con palabras públicas).
const HUNTERS = ['src/casaFuera.test.ts']
const BINARY = /\.(png|jpe?g|webp|gif|ico|woff2?|ttf|otf|pdf|jks|keystore|mp4|webm|bin|jar|gz|zip|apk)$/i

const OLD_PACKAGE = ['com', 'alvaro', 'personalos'].join('.')

const PATTERNS: [string, RegExp][] = [
  ['ruta del PC', /[A-Za-z]:[\\/]+Users[\\/]|\/c\/Users\//i],
  ['correo personal', /[\w.+-]+@(?:gmail|hotmail|outlook|icloud|yahoo)\.[a-z]+/i],
  ['el móvil de casa', /\bOppo\b|Find X8/i],
  ['el coche de casa', /(?<!\p{L})Golf(?!\p{L})/iu],
  ['el paquete de antes', new RegExp(OLD_PACKAGE.replace(/\./g, '\\.'))],
]

/** Lo que sí puede ir, con su porqué: se quita de la línea antes de buscar. */
const ALLOWED: { files: (f: string) => boolean; text: string; why: string }[] = [
  {
    files: (f) => f === 'docs/decisiones/0017-publicar-en-trastea-labs.md',
    text: OLD_PACKAGE,
    why: 'la decisión que cuenta el cambio de identificador y por qué hay mudanza',
  },
]

export function leaks(file: string, text: string): string[] {
  const allowed = ALLOWED.filter((a) => a.files(file))
  return text.split('\n').flatMap((raw, i) => {
    const line = allowed.reduce((l, a) => l.split(a.text).join(' '), raw)
    const found = [...homeWords(line).map(() => 'palabra de casa'), ...PATTERNS.filter(([, re]) => re.test(line)).map(([what]) => what)]
    return found.length ? [`${file}:${i + 1} (${[...new Set(found)].join(', ')})`] : []
  })
}

/** Lo que está en git y lo nuevo sin ignorar: lo que se publicaría. */
const tree = () =>
  execFileSync('git', ['ls-files', '-co', '--exclude-standard', '-z'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
    .split('\0')
    .filter((f) => f && !HUNTERS.includes(f) && !BINARY.test(f) && !PRIVATE.some((p) => f.startsWith(p)))

describe('Lo de casa fuera del repo', { timeout: 60_000 }, () => {
  it('caza lo que promete', () => {
    const sample = [
      'Probado por Álvaro',
      `appId: '${OLD_PACKAGE}'`,
      'C:\\Users\\alguien\\x',
      'cd /c/Users/alguien',
      'escribe a alguien.mas@gmail.com',
      'probado en el Oppo',
      'en el OPPO Find X8 Pro',
      'Anabel y Alvarez, de Cordobilla',
      'hola@trastealabs.com · com.trastealabs.dosier · ColorOS',
      'la ANA y la julia',
      'los papeles del golf · golfo',
    ].join('\n')
    expect(leaks('x.md', sample).map((l) => l.replace(/ \(.*/, ''))).toEqual(['x.md:1', 'x.md:2', 'x.md:3', 'x.md:4', 'x.md:5', 'x.md:6', 'x.md:7', 'x.md:10', 'x.md:11'])
    expect(leaks('x.md', 'un golfo y un golfista')).toEqual([])
    // El paquete de antes, solo donde tiene su porqué.
    expect(leaks('docs/decisiones/0017-publicar-en-trastea-labs.md', `Mantener \`${OLD_PACKAGE}\``)).toEqual([])
    expect(leaks('src/x.ts', `const OLD = '${OLD_PACKAGE}'`)).toHaveLength(1)
    // Las huellas: sin tildes ni mayúsculas, una palabra entera, también con la tilde descompuesta.
    expect(HOME_WORDS).toHaveLength(6)
    expect(wordHash('ÁLVARO')).toBe(wordHash('alvaro'))
    expect(homeWords('A\u0301lvaro')).toHaveLength(1)
    expect(homeWords('la zarzamora y la mora', [wordHash('zarzamora')])).toEqual(['zarzamora'])
  })

  it('solo se salta los encargos de antes de publicar', () => {
    const skipped = (f: string) => PRIVATE.some((p) => f.startsWith(p))
    expect(skipped('docs/encargos/004-preparar-publicacion/plan.md')).toBe(true)
    expect(skipped('docs/encargos/005-algo-nuevo/plan.md')).toBe(false)
    expect(skipped('docs/encargos/010-otro/entrega.md')).toBe(false)
    expect(skipped('docs/decisiones/0017-publicar-en-trastea-labs.md')).toBe(false)
    expect(skipped('ESTADO.md')).toBe(false)
  })

  it('el árbol que se publicará no lleva nada de casa', () => {
    const files = tree()
    expect(files.length).toBeGreaterThan(200)
    expect(files).toContain('CLAUDE.md')
    expect(files).not.toContain('docs/encargos/004-preparar-publicacion/plan.md')
    expect(files.flatMap((f) => leaks(f, readFileSync(f, 'utf8')))).toEqual([])
  })
})
