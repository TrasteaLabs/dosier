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

describe('la frontera del 3D', () => {
  const here = 'modules/home/plan/three/'
  const all = files('.').map((f) => ({ file: name(f), text: read(f) }))
  const usesThree = /(from|import)\s*\(?\s*['"]three(\/[^'"]*)?['"]/
  const usesFolder = /(from|import)\s+['"][^'"]*\/three\/[^'"]*['"]/
  const asksFolder = /import\(\s*['"][^'"]*\/three\/[^'"]*['"]\s*\)/
  it('solo la carpeta three/ importa three', () => {
    expect(all.filter((f) => usesThree.test(f.text) && !f.file.startsWith(here)).map((f) => f.file)).toEqual([])
    expect(all.some((f) => usesThree.test(f.text))).toBe(true)
  })
  it('y a ella solo se llega con import(), al abrir la maqueta', () => {
    expect(all.filter((f) => usesFolder.test(f.text)).map((f) => f.file)).toEqual([])
    expect(all.filter((f) => asksFolder.test(f.text)).map((f) => f.file)).toEqual(['modules/home/plan/HouseStage.tsx'])
  })
  it('caza lo que promete', () => {
    for (const line of ["import { Mesh } from 'three'", "import 'three'", "await import('three')", "import { x } from 'three/addons/x.js'"]) expect(usesThree.test(line), line).toBe(true)
    expect(usesFolder.test("import type { X } from './three/scene'")).toBe(true)
  })
})

describe('la frontera del plano', () => {
  it('no nombra las tablas del inventario: solo la referencia de su esquema', () => {
    const hits = files('modules/home/plan').flatMap((f) => read(f).split('\n').filter((l) => /\binv_/.test(l)).map((l) => `${name(f)}: ${l.trim()}`))
    expect(hits).toEqual(['location_id TEXT REFERENCES inv_locations (id),', 'item_id TEXT REFERENCES inv_items (id),'].map((l) => `modules/home/plan/schema.ts: ${l}`))
  })
  it('ni el núcleo ni el inventario importan nada de Casa', () => {
    const importsHome = /from\s+['"][^'"]*(modules\/home|\.\.\/home)[^'"]*['"]|import\(\s*['"][^'"]*(modules\/home|\.\.\/home)/
    expect([...files('core'), ...files('modules/inventory')].filter((f) => importsHome.test(read(f))).map(name)).toEqual([])
    expect(importsHome.test("import { x } from '../home/plan/repo'")).toBe(true)
  })
})
