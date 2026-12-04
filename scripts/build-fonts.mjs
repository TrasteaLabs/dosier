// Recorta Material Symbols Rounded a los iconos de la app y la deja en src/core/ui/fonts/ (encargo 001).
// Se lanza a mano con `npm run build:fonts` cuando cambie la lista de src/core/ui/symbols/names.ts: el resultado
// va al repo, así la app no necesita internet ni estas dependencias para compilar.
// Google Sans Flex ya llega recortada de la guía de Cristal (plugin Becario, estilo/guia/fuentes) y se copia tal cual.
// Los iconos se pintan por su codepoint (zona privada), no por ligadura: se guardan en codepoints.gen.ts.
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import subsetFont from 'subset-font'
import * as fontkit from 'fontkit'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const out = join(root, 'src/core/ui/fonts')
const namesSrc = readFileSync(join(root, 'src/core/ui/symbols/names.ts'), 'utf8')
const ICON_NAMES = [...namesSrc.matchAll(/^\s+'([a-z0-9_]+)',$/gm)].map((m) => m[1])
const msBuf = readFileSync(join(root, 'node_modules/material-symbols/material-symbols-rounded.woff2'))
const ms = fontkit.create(msBuf)
const pua = new Map()
for (const cp of ms.characterSet) {
  if (cp < 0xe000) continue
  const id = ms.glyphForCodePoint(cp).id
  if (!pua.has(id)) pua.set(id, cp)
}
const codepoints = {}
for (const name of ICON_NAMES) {
  const glyphs = ms.layout(name).glyphs
  const cp = glyphs.length === 1 ? pua.get(glyphs[0].id) : undefined
  if (!cp) throw new Error(`Material Symbols no tiene el icono «${name}»`)
  codepoints[name] = cp
}
const msOut = await subsetFont(msBuf, String.fromCodePoint(...Object.values(codepoints)), {
  targetFormat: 'woff2',
  variationAxes: { FILL: { min: 0, max: 1 }, wght: { min: 300, max: 400 }, GRAD: { min: -25, max: 0 }, opsz: { min: 20, max: 24 } },
})
writeFileSync(join(out, 'material-symbols-rounded.woff2'), msOut)
const lines = ICON_NAMES.map((n) => `  ${n}: 0x${codepoints[n].toString(16)},`)
writeFileSync(
  join(root, 'src/core/ui/symbols/codepoints.gen.ts'),
  `// Generado por scripts/build-fonts.mjs (npm run build:fonts). No se edita a mano.\nimport type { IconName } from './names'\n\nexport const ICON_CODEPOINTS: Record<IconName, number> = {\n${lines.join('\n')}\n}\n`,
)
console.log(`material-symbols-rounded.woff2 · ${(msOut.length / 1024).toFixed(1)} KB · ${ICON_NAMES.length} iconos`)
