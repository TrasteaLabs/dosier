// Comprueba en el PC un fichero de plano antes de pasarlo al móvil: `npm run plano -- mi-plano.json`.
// Usa el mismo validador que la app (src/modules/home/plan/planFile.ts).
import { readFileSync, statSync } from 'node:fs'
import { innerArea, placedOn } from '../src/modules/home/plan/geometry.ts'
import { issuesOf, thingLabel } from '../src/modules/home/plan/issues.ts'
import { countSources, FILE_LIMITS, readPlanFile } from '../src/modules/home/plan/planFile.ts'
import { area } from '../src/modules/home/plan/units.ts'

const path = process.argv[2]
if (!path) {
  console.error('Di qué fichero: npm run plano -- mi-plano.json')
  process.exit(2)
}
let text
try {
  if (statSync(path).size > FILE_LIMITS.bytes) throw new Error('pasa de 1 MB')
  text = readFileSync(path, 'utf8')
} catch (e) {
  console.error(`No se puede leer ${path}: ${e.message}`)
  process.exit(2)
}

const r = readPlanFile(text)
if (!r.ok) {
  console.error(`No vale. ${r.errors.length === 1 ? 'Un fallo' : `${r.errors.length} fallos`}:`)
  for (const e of r.errors) console.error(`- ${e}`)
  process.exit(1)
}

const { plan, rooms, notes } = r
console.log('Vale.\n')
for (const f of plan.floors) {
  const shapes = plan.shapes.filter((s) => s.floorId === f.id)
  const loose = shapes.length - placedOn(shapes, f.id).length
  console.log(`${f.name} (nivel ${f.level}): ${rooms.filter((x) => x.floorId === f.id).map((x) => x.name).join(', ') || 'sin estancias'}`)
  console.log(`  Superficie interior ${area(innerArea(shapes))}${loose ? `, ${loose} sin colocar` : ''}`)
  const things = plan.things.filter((t) => shapes.some((s) => s.id === t.shapeId))
  if (things.length) console.log(`  Muebles y cosas: ${things.map(thingLabel).join(', ')}`)
}
const n = countSources(plan)
console.log(`\nMedidas: ${n.measured} con metro, ${n.estimated} estimadas, ${n.assumed} supuestas.`)
const issues = issuesOf(plan, (s) => s.label ?? 'Sin nombre')
if (issues.length) console.log(`\nPara mirar (no impide traerlo):\n${issues.map((i) => `- ${i.text}`).join('\n')}`)
if (notes.length) console.log(`\nNotas:\n${notes.map((x) => `- ${x}`).join('\n')}`)
