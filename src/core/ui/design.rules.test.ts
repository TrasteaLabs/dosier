/**
 * Lo que no hacemos (DESIGN.md, cristal.md §10 y §14), vigilado en el `check`:
 * - desenfoque solo en las dos barras fijas;
 * - sin luz que siga al dedo;
 * - «reducir movimiento», «reducir transparencia» y «más contraste» atendidos, y con ellos todo el cristal opaco;
 * - campos de texto a 16 o más.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { describe, expect, it } from 'vitest'
import { block, tokensCss, vars } from '../../test/cssTokens'

const SRC = new URL('../..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n)
    return statSync(p).isDirectory() ? walk(p) : [p]
  })
const rel = (f: string) => relative(SRC, f).split(sep).join('/')
const CSS = walk(SRC)
  .filter((f) => f.endsWith('.css'))
  .map((f) => ({ file: rel(f), text: readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '') }))
const CODE = walk(SRC).filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f) && !rel(f).startsWith('dev/'))

/** Los selectores de cada regla que declara `prop`. */
function rulesWith(text: string, prop: RegExp): string[] {
  const out: string[] = []
  for (const m of text.matchAll(/([^{}]+)\{([^{}]*)\}/g)) if (prop.test(m[2])) out.push(m[1].trim())
  return out
}

/** Un desenfoque de verdad: cualquier `backdrop-filter` que no sea `none`. */
const BLUR = /backdrop-filter\s*:(?!\s*none\b)/

describe('lo prohibido', () => {
  it('desenfoque solo en las barras fijas (.glass--bar) y apagado en lo opaco', () => {
    const offenders = CSS.flatMap(({ file, text }) =>
      rulesWith(text, BLUR)
        .filter((sel) => sel !== '.glass--bar')
        .map((sel) => `${file}: ${sel}`),
    )
    expect(offenders).toEqual([])
  })

  it('el test caza un desenfoque fuera de su sitio', () => {
    expect(rulesWith('.card { backdrop-filter: blur(4px); }', BLUR)).toEqual(['.card'])
    expect(rulesWith('.card { -webkit-backdrop-filter: var(--glass-blur); }', BLUR)).toEqual(['.card'])
    expect(rulesWith('.x { backdrop-filter: none; }', BLUR)).toEqual([])
  })

  it('sin luz que siga al dedo (nada pinta con la posición del puntero)', () => {
    const hits = CODE.filter((f) => /setProperty\(\s*['"]--(x|y|pointer|light|touch)/.test(readFileSync(f, 'utf8'))).map(rel)
    expect(hits).toEqual([])
  })

  it('sin mayúsculas con espaciado', () => {
    const hits = CSS.filter(({ text }) => /text-transform\s*:\s*uppercase/.test(text)).map((c) => c.file)
    expect(hits).toEqual([])
  })
})

/** Hojas de estilo ya pasadas a Cristal: ni px, ni colores escritos a mano (todo sale de tokens.css). */
/** Todas las hojas de estilo, salvo los tokens (donde viven los valores) y las letras (sus @font-face). */
const CLEAN = CSS.map((c) => c.file).filter((f) => !/(^|\/)(tokens|fonts)\.css$/.test(f))
const LOOSE = /\b\d+(\.\d+)?px\b|#[0-9a-f]{3,8}\b|\brgba?\(|\bhsla?\(/i

/** Un color escrito en el código: hexadecimal, `rgb()` o dado a mano a la biblioteca del 3D. */
const PAINT = /#[0-9a-f]{3,8}\b|\b0x[0-9a-f]{3,8}\b|\brgba?\(|\bhsla?\(|new Color\([^)]|setStyle\(|setHex\(|setHSL\(/i

describe('valores sueltos', () => {
  for (const file of CLEAN) {
    it(`${file}: sin px ni colores fuera de tokens.css`, () => {
      const text = CSS.find((c) => c.file === file)?.text ?? ''
      expect(text).not.toBe('')
      const hits = text.split('\n').filter((l) => LOOSE.test(l))
      expect(hits).toEqual([])
    })
  }
  it('los iconos son letras (.icon), no dibujos: ningún selector apunta a svg', () => {
    const hits = CSS.filter((c) => /(^|[\s>,+~(])svg\b/m.test(c.text)).map((c) => c.file)
    expect(hits).toEqual([])
  })
  it('lo que pinta el 3D tampoco lleva colores escritos: salen de los tokens', () => {
    const painters = CODE.filter((f) => /\/plan\/(three\/|stage3d|HouseStage)/.test(`/${rel(f)}`))
    expect(painters.length).toBeGreaterThanOrEqual(4)
    expect(painters.flatMap((f) => readFileSync(f, 'utf8').split('\n').filter((l) => PAINT.test(l)).map((l) => `${rel(f)}: ${l.trim()}`))).toEqual([])
    for (const l of ["new Color('red')", 'new Color(0xff0000)', "'#fff'", 'color: 0x112233', "setStyle('red')", 'new Color(1, 0, 0)']) expect(PAINT.test(l), l).toBe(true)
  })
  it('se vigilan todas las hojas de estilo', () => {
    expect(CLEAN.length).toBeGreaterThanOrEqual(14)
  })
  it('el test caza un valor suelto', () => {
    expect(LOOSE.test('  padding: 12px;')).toBe(true)
    expect(LOOSE.test('  color: #fff;')).toBe(true)
    expect(LOOSE.test('  background: rgb(0 0 0 / 0.5);')).toBe(true)
    expect(LOOSE.test('  padding: var(--space-3);')).toBe(false)
  })
})

describe('las preferencias del sistema', () => {
  const css = tokensCss()
  it('existen «reducir movimiento», «reducir transparencia» y «más contraste»', () => {
    expect(css).toContain('@media (prefers-reduced-motion: reduce)')
    expect(css).toContain('@media (prefers-reduced-transparency: reduce)')
    expect(css).toContain('@media (prefers-contrast: more)')
  })

  for (const query of ['@media (prefers-reduced-transparency: reduce)', '@media (prefers-contrast: more)', '@supports not']) {
    it(`con ${query}, todo el cristal pasa a opaco y sin desenfoque`, () => {
      const v = vars(block(css.replace(/\/\*[\s\S]*?\*\//g, ''), query))
      expect(v['--glass-blur']).toBe('none')
      for (const k of ['--glass-bar-1', '--glass-bar-2']) expect(v[k]).toBe('var(--opaque)')
      for (const k of ['--glass-1', '--glass-2', '--glass-ctl']) expect(v[k]).toBe('var(--surface)')
    })
  }

  it('con «más contraste», el borde marcado', () => {
    const v = vars(block(css, '@media (prefers-contrast: more)'))
    expect(v['--glass-edge']).toBe('var(--ink-3)')
  })

  it('con «reducir movimiento», nada se hunde ni viaja y las hojas se funden', () => {
    const v = vars(block(css, '@media (prefers-reduced-motion: reduce)'))
    expect(v['--sink-scale']).toBe('1')
    expect(v['--shift-axis']).toBe('0px')
    expect(v['--dur-sheet-open']).toBe('var(--dur-reduced)')
  })
})

describe('los campos', () => {
  it('el tamaño de letra de los campos es de 16 o más', () => {
    const size = vars(block(tokensCss(), ':root {'))['--field-font-size']
    expect(size).toBe('1rem')
    const inputs = CSS.flatMap(({ file, text }) =>
      [...text.matchAll(/([^{}]*(?:input|textarea|select|field__input)[^{}]*)\{([^{}]*)\}/g)]
        .filter((m) => /font(-size)?\s*:/.test(m[2]))
        .filter((m) => !/font-size\s*:\s*var\(--field-font-size\)|font\s*:\s*(inherit|var\(--type-body-l\))/.test(m[2]))
        .map((m) => `${file}: ${m[1].trim()}`),
    )
    expect(inputs).toEqual([])
  })
})

describe('los tokens', () => {
  it('toda variable que se usa está definida (en tokens.css, en su hoja o desde el código)', () => {
    // Las zonas seguras las pone Capacitor en Android (y llevan valor de respaldo).
    const defined = new Set<string>(['--safe-area-inset-top', '--safe-area-inset-bottom'])
    for (const c of CSS) for (const m of c.text.matchAll(/(--[a-z0-9-]+)\s*:/gi)) defined.add(m[1])
    for (const f of CODE) for (const m of readFileSync(f, 'utf8').matchAll(/['"`](--[a-z0-9-]+)['"`]/gi)) defined.add(m[1])
    const missing = CSS.flatMap((c) => [...c.text.matchAll(/var\(\s*(--[a-z0-9-]+)/gi)].filter((m) => !defined.has(m[1])).map((m) => `${c.file}: ${m[1]}`))
    expect([...new Set(missing)]).toEqual([])
  })
})
