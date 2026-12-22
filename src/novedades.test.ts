import { existsSync, readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

const { version } = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string }

// La app enseña hasta 1500 caracteres de las notas de una versión (core/update/releases.ts), y la estable añade al
// final de qué beta sale.
const MAX = 1300

it('la versión de package.json tiene sus novedades, en texto plano y sin cortarse en la app', () => {
  const file = `docs/novedades/${version}.md`
  expect(existsSync(file), `falta ${file}`).toBe(true)
  const text = readFileSync(file, 'utf8').trim()
  expect(text.length).toBeGreaterThan(0)
  expect(text.length).toBeLessThanOrEqual(MAX)
  expect(text).not.toMatch(/^#|\*\*|`|\]\(/m)
})
