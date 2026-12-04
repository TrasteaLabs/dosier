/**
 * Ningún icono guardado se queda sin dibujo (encargo 001): todos los nombres que la app ha ofrecido alguna vez
 * (las listas de elegir, las sugerencias, los tipos de serie y las carpetas sugeridas) tienen su Material Symbol.
 */
import { describe, expect, it } from 'vitest'
import { CATEGORY_ICONS, DOC_TYPE_ICONS, FOLDER_ICONS, ICON_LABELS, ROOM_ICONS, ROOM_SUGGESTIONS } from './icons'
import { STORED_ICONS, iconFor } from './storedIcons'
import { ICON_NAMES } from './symbols/names'
import { ICON_CODEPOINTS } from './symbols/codepoints.gen'
import { builtinTypeRows } from '../../modules/documents/builtinTypes'
import { FOLDER_TEMPLATES } from '../../modules/documents/repo'

/** Los nombres que ofrecía la librería anterior (las claves de su tabla en la 0.2.1), copiados tal cual. */
const OFFERED_IN_021 = [
  'door', 'house', 'archive', 'sofa', 'armchair', 'cooking-pot', 'utensils', 'bed-double', 'bed', 'baby', 'bath',
  'monitor', 'laptop', 'shirt', 'washing-machine', 'refrigerator', 'car', 'bike', 'warehouse', 'trees', 'flower',
  'dumbbell', 'gamepad', 'tv', 'speaker', 'smartphone', 'router', 'air-vent', 'thermometer', 'plug-zap', 'lightbulb',
  'lamp', 'box', 'package', 'hard-hat', 'shield', 'wrench', 'hammer', 'folder', 'file', 'stethoscope', 'heart-pulse',
  'test-tube', 'pill', 'file-signature', 'receipt', 'landmark', 'award', 'id-card', 'briefcase', 'piggy-bank',
  'graduation-cap', 'paw-print', 'plane', 'zap',
]

const everOffered = [
  ...OFFERED_IN_021,
  ...ROOM_ICONS,
  ...CATEGORY_ICONS,
  ...FOLDER_ICONS,
  ...DOC_TYPE_ICONS,
  ...ROOM_SUGGESTIONS.map((r) => r.icon),
  ...builtinTypeRows().map((t) => String(t.icon)),
  ...FOLDER_TEMPLATES.map((t) => t.icon),
  ...Object.keys(ICON_LABELS),
]

describe('iconos guardados', () => {
  it('todo nombre que la app ha ofrecido tiene su Material Symbol', () => {
    const missing = [...new Set(everOffered)].filter((n) => !Object.hasOwn(STORED_ICONS, n))
    expect(missing).toEqual([])
  })

  it('cada traducción es un icono que la fuente recortada lleva', () => {
    for (const target of Object.values(STORED_ICONS)) {
      expect(ICON_NAMES).toContain(target)
      expect(ICON_CODEPOINTS[target]).toBeGreaterThan(0xe000)
    }
  })

  it('un nombre desconocido o vacío cae en el de por defecto, nunca en un hueco', () => {
    expect(iconFor('no-existe')).toBe('inventory_2')
    expect(iconFor(null, 'folder')).toBe('folder')
    expect(iconFor('')).toBe('inventory_2')
    expect(iconFor('toString')).toBe('inventory_2')
  })

  it('traduce los guardados a su dibujo', () => {
    expect(iconFor('heart-pulse')).toBe('cardiology')
    expect(iconFor('car')).toBe('directions_car')
  })
})
