import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { describe, expect, it } from 'vitest'

/** La frontera entre módulos (decisiones 0007 y 0021), leyendo el código. */
const SRC = new URL('../../..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
const files = (dir: string): string[] =>
  readdirSync(join(SRC, dir)).flatMap((n) => {
    const p = join(dir, n)
    return statSync(join(SRC, p)).isDirectory() ? files(p) : /\.tsx?$/.test(n) && !/\.test\.tsx?$/.test(n) ? [p] : []
  })
const read = (f: string) => readFileSync(join(SRC, f), 'utf8')
const name = (f: string) => relative('.', f).split(sep).join('/')

describe('la frontera del plano', () => {
  it('no nombra las tablas del inventario: solo la referencia de su esquema', () => {
    const hits = files('modules/home/plan').flatMap((f) => read(f).split('\n').filter((l) => /\binv_/.test(l)).map((l) => `${name(f)}: ${l.trim()}`))
    expect(hits).toEqual(['modules/home/plan/schema.ts: location_id TEXT REFERENCES inv_locations (id),'])
  })
  it('ni el núcleo ni el inventario importan nada de Casa', () => {
    const importsHome = /from\s+['"][^'"]*(modules\/home|\.\.\/home)[^'"]*['"]|import\(\s*['"][^'"]*(modules\/home|\.\.\/home)/
    expect([...files('core'), ...files('modules/inventory')].filter((f) => importsHome.test(read(f))).map(name)).toEqual([])
    expect(importsHome.test("import { x } from '../home/plan/repo'")).toBe(true)
  })
})
