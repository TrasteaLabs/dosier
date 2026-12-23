/**
 * Primero se lee (cristal.md §2.3, §14): cada nivel de texto llega a 4,5:1 sobre el punto más claro de la escena, en
 * claro y en oscuro, y también sobre la hoja opaca y sobre las tarjetas translúcidas. Los colores de etiqueta, sobre su
 * pastilla; la acción principal, con su texto.
 */
import { describe, expect, it } from 'vitest'
import { TAG_COLORS } from '../colors'
import { contrast, mix, over, parseColor, themes, type Rgba } from '../../test/cssTokens'

const MIN = 4.5
const TEXT = ['--ink', '--ink-2', '--ink-3', '--accent-text', '--warm', '--danger']

for (const [name, t] of Object.entries(themes())) {
  describe(`contraste en ${name === 'light' ? 'claro' : 'oscuro'}`, () => {
    const c = (k: string) => parseColor(t[k], t)
    const lightest = c('--scene-lightest')
    const sheet = over(c('--sheet'), c('--paper'))
    // La tarjeta translúcida sobre el punto más claro de la escena: su relleno de abajo (el menos opaco).
    const card = over(c('--glass-2'), lightest)
    const backs: [string, Rgba][] = [
      ['el punto más claro de la escena', lightest],
      ['la hoja', sheet],
      ['la tarjeta', card],
    ]
    for (const k of TEXT) {
      for (const [where, bg] of backs) {
        it(`${k} sobre ${where}: 4,5:1 o más`, () => {
          expect(contrast(over(c(k), bg), bg)).toBeGreaterThanOrEqual(MIN)
        })
      }
    }

    it('la acción principal con su texto', () => {
      expect(contrast(c('--on-action'), c('--action'))).toBeGreaterThanOrEqual(MIN)
    })

    it('el aviso (snackbar) con su texto y su acción', () => {
      expect(contrast(c('--on-snackbar'), c('--snackbar'))).toBeGreaterThanOrEqual(MIN)
      expect(contrast(c('--snackbar-action'), c('--snackbar'))).toBeGreaterThanOrEqual(MIN)
    })

    it('el texto sobre la salvia (lo elegido)', () => {
      expect(contrast(c('--on-accent'), c('--accent'))).toBeGreaterThanOrEqual(MIN)
    })

    it('los nombres del plano sobre cada clase de estancia, y sus muros contra ella (3:1)', () => {
      for (const room of ['--plan-room', '--plan-stairs', '--plan-outdoor', '--plan-picked']) {
        for (const ink of ['--plan-ink', '--plan-ink-2']) expect(contrast(c(ink), c(room)), `${ink} en ${room}`).toBeGreaterThanOrEqual(MIN)
        expect(contrast(c('--plan-wall'), c(room)), room).toBeGreaterThanOrEqual(3)
      }
    })

    it('los muebles del plano: su trazo contra el relleno y contra el suelo (3:1), y su nombre encima', () => {
      for (const back of ['--plan-thing', '--plan-room', '--plan-stairs', '--plan-outdoor', '--plan-picked', '--plan-thing-picked']) expect(contrast(c('--plan-thing-line'), c(back)), back).toBeGreaterThanOrEqual(back === '--plan-thing-picked' ? 2.5 : 3)
      for (const back of ['--plan-thing', '--plan-thing-picked']) expect(contrast(c('--plan-ink'), c(back)), back).toBeGreaterThanOrEqual(MIN)
      expect(contrast(c('--action'), c('--plan-room')), 'el borde de lo elegido').toBeGreaterThanOrEqual(3)
    })

    it('en la maqueta, el corte de las paredes contra los suelos y contra la propia pared (3:1), y la pared distinta del suelo', () => {
      for (const back of ['--plan-room', '--plan-stairs', '--plan-outdoor', '--plan-picked']) expect(contrast(c('--plan3d-cut'), c(back)), back).toBeGreaterThanOrEqual(3)
      expect(contrast(c('--plan3d-cut'), c('--plan3d-wall')), 'pared').toBeGreaterThanOrEqual(name === 'light' ? 3 : 2)
      expect(contrast(c('--plan3d-wall'), c('--plan-room')), 'suelo').toBeGreaterThanOrEqual(1.15)
      expect(contrast(c('--plan3d-glass'), c('--plan3d-wall')), 'cristal').toBeGreaterThanOrEqual(1.4)
    })

    for (const tag of TAG_COLORS) {
      it(`la etiqueta ${tag}, sobre su pastilla y sobre la escena`, () => {
        const color = c(`--tag-${tag}`)
        const pct = parseFloat(t['--tag-soft-mix']) / 100
        const soft = mix(color, pct, c('--tag-soft-base'))
        expect(contrast(color, soft)).toBeGreaterThanOrEqual(MIN)
        expect(contrast(color, lightest)).toBeGreaterThanOrEqual(MIN)
      })
    }

    it('el aro de foco se ve contra la escena (3:1)', () => {
      expect(contrast(c('--focus'), lightest)).toBeGreaterThanOrEqual(3)
    })
  })
}
