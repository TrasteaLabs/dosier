// Genera src/core/fixtures/copia-0.5.0.zip: la copia de ejemplo de la mudanza (encargo 004), hecha con el código de
// datos de la 0.5.0 (el de la etiqueta `antes-004`: el encargo 004 no cambia tablas ni copia) y con datos inventados.
// Lleva al menos una fila en cada tabla que viaja en la copia, filas borradas lógicamente y archivos con sus bytes.
// Uso: SEED=1 SEED_OUT=src/core/fixtures/copia-0.5.0.zip npx vitest run src/dev/copia-0.5.0.seed.ts
// No se vuelve a generar: es la foto de cómo exportaba la 0.5.0, y `mudanza.test.ts` la trae entera.
import { it } from 'vitest'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { createTestDb } from '../test/db'
import { backupModules } from '../app/modules'
import { addAttachment, removeAttachment } from '../core/attachments'
import { createBackup } from '../core/backup'
import { memoryFileStore } from '../core/files/memoryStore'
import { createPerson } from '../core/people'
import { setReminderSettings } from '../core/reminders'
import { addWebLink } from '../core/webLinks'
import { saveDwelling } from '../modules/home/dwelling'
import { createItem, createLocation, deleteItem, listCategories } from '../modules/inventory/repo'
import { addEvent, deleteEvent } from '../modules/vehicles/events'
import { createVehicle, vehicleRef } from '../modules/vehicles/repo'
import { createDocument, createFolder, documentRef, linkDocument, listTypes } from '../modules/documents/repo'

/** Bytes inventados que no son texto (para comprobar que viajan tal cual). */
const bytes = (seed: number, n: number) => btoa(String.fromCharCode(...Array.from({ length: n }, (_, i) => (seed * 31 + i * 7) % 256)))

it('genera la copia de ejemplo de la 0.5.0', { timeout: 60_000 }, async () => {
  const db = await createTestDb()
  const files = memoryFileStore()

  await saveDwelling(db, { name: 'Casa de ejemplo', purchaseDate: '2020-03-01', notes: 'Contador del agua en el portal.' })
  const persona = await createPerson(db, 'Persona de ejemplo', 'teal')
  await createPerson(db, 'Otra persona', 'orange')

  const cocina = await createLocation(db, 'home', 'Cocina', 'cooking-pot')
  const cat = Object.fromEntries((await listCategories(db, 'home')).map((c) => [c.name, c.id]))
  const nevera = await createItem(db, 'home', {
    name: 'Frigorífico',
    brand: 'Marca de ejemplo',
    model: 'FR-100',
    serialNumber: 'EJ-0000-0001',
    locationId: cocina,
    categoryId: cat['Electrodomésticos'],
    purchaseDate: '2022-05-10',
    purchasePriceCents: 59900,
    store: 'Tienda de ejemplo',
    warrantyUntil: '2027-05-10',
    notes: 'Con tildes y eñes: año, camión, pingüino.',
    extra: [{ label: 'Capacidad', value: '300 L' }],
  })
  const vieja = await createItem(db, 'home', { name: 'Tostadora vieja', locationId: cocina })
  await deleteItem(db, vieja)

  const coche = await createVehicle(
    db,
    { name: 'Coche de ejemplo', brand: 'Marca', model: 'Modelo', purchaseDate: '2019-04-06', purchasePriceCents: 1_500_000 },
    {
      vehicleType: 'car',
      plate: '0000 XXX',
      vin: null,
      trim: null,
      year: 2019,
      registrationDate: '2019-04-06',
      ecoLabel: 'c',
      odometerKm: null,
      odometerDate: null,
      nextItv: '2027-04-06',
      insuranceUntil: '2027-01-15',
    },
  )
  await createItem(db, 'vehicles', { name: 'Cadenas de nieve', parentId: coche })
  await addEvent(db, coche, { date: '2026-09-01', type: 'fuel', km: 61_000, costCents: 5400, place: 'Gasolinera de ejemplo' })
  await addEvent(db, coche, { date: '2026-10-12', type: 'service', title: 'Revisión anual', km: 62_300, costCents: 21_000, place: 'Taller de ejemplo', nextDate: '2027-10-12' })
  const mal = await addEvent(db, coche, { date: '2026-10-13', type: 'fuel', km: 62_400, costCents: 100 })
  await deleteEvent(db, mal)

  const tipos = await listTypes(db)
  const tipo = (palabra: string) => tipos.find((t) => t.name.toLowerCase().includes(palabra))?.id ?? null
  const carpeta = await createFolder(db, { name: 'Seguros', icon: 'shield', personId: null, color: 'blue', typeIds: [tipo('seguro')].filter((t): t is string => !!t) })
  const seguro = await createDocument(db, {
    title: 'Seguro del coche',
    folderId: carpeta,
    typeId: tipo('seguro'),
    personId: persona,
    issuer: 'Aseguradora de ejemplo',
    expiresOn: '2027-01-15',
    keyData: [{ label: 'Póliza', value: 'POL-0000' }],
  })
  await linkDocument(db, seguro, vehicleRef(coche))
  await createDocument(db, { title: '' }, { pending: true })

  // Archivos: una foto de portada, una factura en PDF, una página de un documento y uno borrado (viaja igual).
  await addAttachment(db, files, {
    owner: { module: 'inventory', type: 'item', id: nevera },
    kind: 'photo',
    fileName: 'nevera.jpg',
    mimeType: 'image/jpeg',
    source: { kind: 'base64', data: bytes(1, 600) },
    cover: true,
  })
  await addAttachment(db, files, {
    owner: { module: 'inventory', type: 'item', id: nevera },
    kind: 'invoice',
    fileName: 'factura.pdf',
    mimeType: 'application/pdf',
    source: { kind: 'base64', data: bytes(2, 900) },
  })
  await addAttachment(db, files, {
    owner: documentRef(seguro),
    kind: 'page',
    title: 'Página 1',
    fileName: 'poliza.pdf',
    mimeType: 'application/pdf',
    source: { kind: 'base64', data: bytes(3, 1200) },
  })
  const borrado = await addAttachment(db, files, {
    owner: vehicleRef(coche),
    kind: 'photo',
    fileName: 'coche.jpg',
    mimeType: 'image/jpeg',
    source: { kind: 'base64', data: bytes(4, 300) },
  })
  await removeAttachment(db, borrado.id)

  await addWebLink(db, { module: 'inventory', type: 'item', id: nevera }, { url: 'https://example.com/manual-fr-100', title: 'Manual' })
  await setReminderSettings(db, { enabled: true, offsets: [30, 0] })

  const { bytes: zip } = await createBackup(db, files, backupModules, '0.5.0', new Date('2026-12-04T09:00:00.000Z'))
  const out = process.env.SEED_OUT ?? 'src/core/fixtures/copia-0.5.0.zip'
  mkdirSync(dirname(out), { recursive: true })
  writeFileSync(out, zip)
})
