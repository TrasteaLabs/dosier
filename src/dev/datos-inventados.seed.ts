// Genera entregas/personalos-datos-inventados.zip: una casa inventada desde cero, para hacer
// capturas de la app sin enseñar datos reales (encargo 008 de la web de Trastea Labs).
// Uso: SEED=1 npx vitest run src/dev/datos-inventados.seed.ts  y se importa la copia en la app.
//
// Marcas, modelos, números de serie, matrícula, tiendas y compañías son inventados. Las fechas
// que vencen caen en los 60 días siguientes a HOY, para que salgan en Inicio.
import { it } from 'vitest'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { createTestDb } from '../test/db'
import { backupModules } from '../app/modules'
import { createBackup } from '../core/backup'
import { memoryFileStore } from '../core/files/memoryStore'
import { createItem, createLocation, listCategories, listLocations } from '../modules/inventory/repo'
import { createVehicle, vehicleRef } from '../modules/vehicles/repo'
import { addEvent } from '../modules/vehicles/events'
import { saveDwelling } from '../modules/home/dwelling'
import { createDocument, createFolder, linkDocument, listTypes } from '../modules/documents/repo'
import { addWebLink } from '../core/webLinks'
import { createPerson } from '../core/people'

/** El día de las capturas: se cambia aquí si se repiten otro día. */
const HOY = '2026-12-04'
/** La fecha `dias` días después de HOY, en `AAAA-MM-DD`. */
const en = (dias: number) => {
  const d = new Date(`${HOY}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + dias)
  return d.toISOString().slice(0, 10)
}

it('genera la copia inventada', { timeout: 60_000 }, async () => {
  const db = await createTestDb()
  const files = memoryFileStore()

  await saveDwelling(db, { name: 'Mi casa', purchaseDate: '2021-09-15', notes: '' })
  // Dos personas inventadas: de quién es cada cosa y cada papel.
  const marta = await createPerson(db, 'Marta', 'teal')
  const leo = await createPerson(db, 'Leo', 'orange')

  const room = (name: string, icon: string) => createLocation(db, 'home', name, icon)
  const salon = await room('Salón', 'sofa')
  const cocina = await room('Cocina', 'cooking-pot')
  const dormitorio = await room('Dormitorio', 'bed-double')
  const despacho = await room('Despacho', 'monitor')
  const bano = await room('Baño', 'bath')
  const toda = (await listLocations(db, 'home')).find((l) => l.kind === 'whole_home')!.id
  const cat = Object.fromEntries((await listCategories(db, 'home')).map((c) => [c.name, c.id]))

  const cosas = [
    {
      name: 'Lavavajillas',
      brand: 'Hogarline',
      model: 'LV-450 Inox',
      serialNumber: 'HL-0000-1111',
      locationId: cocina,
      categoryId: cat['Electrodomésticos'],
      purchaseDate: '2024-01-12',
      purchasePriceCents: 49900,
      store: 'Electro del Centro',
      warrantyUntil: en(41),
      notes: 'Programa eco de 3 horas. La sal se pone abajo a la izquierda.',
    },
    {
      name: 'Frigorífico',
      brand: 'Hogarline',
      model: 'FR-185 NoFrost',
      locationId: cocina,
      categoryId: cat['Electrodomésticos'],
      purchaseDate: '2021-10-02',
      purchasePriceCents: 69900,
      store: 'Electro del Centro',
    },
    {
      name: 'Horno',
      brand: 'Cocinova',
      model: 'H-60 Multifunción',
      locationId: cocina,
      categoryId: cat['Electrodomésticos'],
      purchaseDate: '2021-10-02',
    },
    {
      name: 'Microondas',
      brand: 'Cocinova',
      model: 'M-20 Grill',
      locationId: cocina,
      categoryId: cat['Electrodomésticos'],
      purchaseDate: '2023-05-20',
      purchasePriceCents: 11900,
    },
    {
      name: 'Lavadora',
      brand: 'Hogarline',
      model: 'LD-8 kg A',
      locationId: bano,
      categoryId: cat['Electrodomésticos'],
      purchaseDate: '2022-02-14',
      purchasePriceCents: 42900,
    },
    {
      name: 'Televisión',
      brand: 'Vistatec',
      model: 'VT-55 4K',
      serialNumber: 'VT55-0000-2222',
      locationId: salon,
      categoryId: cat['Electrónica'],
      purchaseDate: '2023-11-24',
      purchasePriceCents: 54900,
      store: 'Tienda de ejemplo',
      warrantyUntil: '2026-11-24',
    },
    {
      name: 'Barra de sonido',
      brand: 'Sonora',
      model: 'SB-300',
      locationId: salon,
      categoryId: cat['Electrónica'],
      purchaseDate: '2024-03-08',
      purchasePriceCents: 19900,
    },
    {
      name: 'Aire acondicionado',
      brand: 'Climafresh',
      model: 'Split 3000 frigorías',
      locationId: salon,
      categoryId: cat['Climatización'],
      purchaseDate: '2022-06-30',
      notes: 'Limpiar los filtros antes del verano.',
    },
    {
      name: 'Portátil',
      brand: 'Teclia',
      model: 'Book 14',
      serialNumber: 'TB14-0000-3333',
      locationId: despacho,
      categoryId: cat['Electrónica'],
      purchaseDate: '2024-12-20',
      purchasePriceCents: 79900,
      store: 'Tienda de ejemplo',
      warrantyUntil: en(23),
      personId: leo,
    },
    {
      name: 'Impresora',
      brand: 'Teclia',
      model: 'Print 2',
      locationId: despacho,
      categoryId: cat['Electrónica'],
      purchaseDate: '2023-02-03',
    },
    {
      name: 'Colchón',
      brand: 'Descansa',
      model: 'Viscoelástico 150',
      locationId: dormitorio,
      categoryId: cat['Mobiliario'],
      purchaseDate: '2022-09-10',
      personId: marta,
    },
    {
      name: 'Caldera',
      brand: 'Termia',
      model: 'C-24 Condensación',
      locationId: toda,
      categoryId: cat['Instalaciones'],
      purchaseDate: '2021-09-15',
      notes: 'Revisión anual en octubre.',
    },
  ]
  const ids: Record<string, string> = {}
  for (const c of cosas) ids[c.name] = await createItem(db, 'home', c)
  const cosa = (name: string) => ({ module: 'inventory', type: 'item', id: ids[name] })
  await addWebLink(db, cosa('Lavavajillas'), { url: 'https://example.com/manuales/lv-450', title: 'Manual en la web' })

  // «Por completar»: una guardada solo con su foto (sin nombre) y otra con «Completar luego».
  await createItem(db, 'home', { name: '', locationId: salon }, 'item', { pending: true })
  await createItem(db, 'home', { name: 'Bicicleta estática', personId: marta }, 'item', { pending: true })

  const coche = await createVehicle(
    db,
    {
      name: 'Coche',
      personId: marta,
      brand: 'Rodia',
      model: 'Compacto 1.5',
      purchaseDate: '2019-04-06',
      purchasePriceCents: 1450000,
      extra: [
        { label: 'Combustible', value: 'Gasolina' },
        { label: 'Seguro: compañía', value: 'Aseguradora de ejemplo' },
        { label: 'Seguro: tipo', value: 'Todo riesgo con franquicia' },
      ],
    },
    {
      vehicleType: 'car',
      // Con vocales: las matrículas españolas no las usan, así que no puede ser de nadie.
      plate: '0000 AEI',
      vin: null,
      trim: null,
      year: 2019,
      registrationDate: '2019-04-06',
      ecoLabel: 'c',
      // Sus kilómetros salen del historial (abajo).
      odometerKm: null,
      odometerDate: null,
      nextItv: en(19),
      insuranceUntil: '2027-04-06',
    },
  )
  const moto = await createVehicle(
    db,
    {
      name: 'Moto',
      brand: 'Rodia',
      model: 'Scooter 125',
      purchaseDate: '2023-04-22',
      purchasePriceCents: 290000,
    },
    {
      vehicleType: 'motorcycle',
      plate: '0000 OUA',
      vin: null,
      trim: null,
      year: 2023,
      registrationDate: '2023-04-22',
      ecoLabel: 'c',
      odometerKm: 6200,
      odometerDate: '2026-09-01',
      nextItv: '2027-04-22',
      insuranceUntil: en(33),
    },
  )

  // Historial (encargo 003): el coche, con dos años de repostajes, revisiones, ITV, neumáticos,
  // una reparación y una avería abierta (unos cien apuntes); la moto, con pocos.
  const apunte = (vehiculo: string, input: Parameters<typeof addEvent>[2]) => addEvent(db, vehiculo, input)
  const repostajes: { fecha: string; km: number }[] = []
  let km = 41_000
  for (let mes = -26; mes <= 0; mes++) {
    for (const dia of [3, 17, 27]) {
      const fecha = en(mes * 30 + dia - 30)
      if (fecha > HOY) continue
      km += 330 + ((mes * 7 + dia) % 5) * 20
      repostajes.push({ fecha, km })
      await apunte(coche, { date: fecha, type: 'fuel', km, costCents: 5200 + ((dia * 13 + mes) % 9) * 190, place: dia === 17 ? 'Gasolinera del polígono' : 'Gasolinera de la avenida' })
    }
  }
  /** Kilómetros que llevaría el coche ese día, según los repostajes. */
  const kmEl = (fecha: string) => (repostajes.filter((r) => r.fecha <= fecha).pop()?.km ?? 41_000) + 40
  const taller = (fecha: string, input: Omit<Parameters<typeof addEvent>[2], 'date' | 'km'>) => apunte(coche, { date: fecha, km: kmEl(fecha), ...input })
  await taller('2025-04-03', { type: 'itv', costCents: 4_595, place: 'Estación ITV de ejemplo' })
  await taller('2025-05-12', { type: 'service', title: 'Revisión de los 50.000', costCents: 28_990, place: 'Taller de ejemplo', notes: 'Filtros de aire, aceite y habitáculo.', nextDate: '2026-05-12' })
  await taller('2025-10-20', { type: 'tyres', title: 'Cuatro neumáticos nuevos', costCents: 41_600, place: 'Neumáticos de ejemplo' })
  await taller('2026-02-09', { type: 'repair', title: 'Cambio de la bombilla de cruce', costCents: 2_450, place: 'Taller de ejemplo' })
  await taller('2026-05-14', { type: 'service', title: 'Revisión anual', costCents: 31_500, place: 'Taller de ejemplo', nextDate: en(40) })
  await taller('2026-06-02', { type: 'oil', costCents: 8_900, place: 'Taller de ejemplo', nextKm: km + 600 })
  await taller(en(-12), { type: 'fault', title: 'Ruido al frenar en frío', notes: 'Solo las primeras frenadas de la mañana.' })
  await apunte(moto, { date: '2025-04-22', type: 'service', title: 'Primera revisión', km: 1_000, costCents: 9_000, place: 'Concesionario de ejemplo' })
  await apunte(moto, { date: '2026-04-30', type: 'service', title: 'Revisión anual', km: 5_400, costCents: 14_500, place: 'Concesionario de ejemplo', nextDate: '2027-04-30' })
  await apunte(moto, { date: '2026-08-10', type: 'battery', costCents: 6_990, place: 'Concesionario de ejemplo' })

  const tipos = Object.fromEntries((await listTypes(db)).map((t) => [t.name.toLowerCase(), t.id]))
  const tipo = (palabra: string) =>
    Object.entries(tipos).find(([nombre]) => nombre.includes(palabra))?.[1] ?? null
  // Carpetas de la 0.3 (ya no se ven, pero las copias antiguas las traen) y unos pocos papeles.
  const carpeta = (name: string, icon: string, personId: string | null, color: 'teal' | 'orange' | 'blue' | 'green' | 'purple', tipoDe: string[]) =>
    createFolder(db, { name, icon, personId, color, typeIds: tipoDe.map(tipo).filter((t): t is string => !!t) })
  const saludMarta = await carpeta('Salud', 'heart-pulse', marta, 'teal', ['analítica', 'informe', 'receta'])
  const idMarta = await carpeta('Identificación y trámites', 'id-card', marta, 'teal', ['identificación', 'certificado'])
  const estudiosLeo = await carpeta('Estudios', 'graduation-cap', leo, 'orange', ['título'])
  await carpeta('Salud', 'heart-pulse', leo, 'orange', [])
  const seguros = await carpeta('Seguros', 'shield', null, 'blue', ['seguro'])
  const vivienda = await carpeta('Vivienda', 'house', null, 'green', ['escritura'])
  await carpeta('Suministros', 'zap', null, 'purple', ['factura'])

  const seguroCasa = await createDocument(db, {
    title: 'Seguro del hogar',
    folderId: seguros,
    typeId: tipo('seguro'),
    personId: null,
    issuer: 'Aseguradora de ejemplo',
    documentDate: '2026-01-15',
    expiresOn: en(47),
  })
  await createDocument(db, {
    title: 'Escritura de la casa',
    folderId: vivienda,
    typeId: tipo('escritura'),
    personId: null,
    issuer: 'Notaría de ejemplo',
    documentDate: '2021-09-15',
  })
  await createDocument(db, {
    title: 'Documento de identidad',
    folderId: idMarta,
    typeId: tipo('identificación'),
    personId: marta,
    expiresOn: en(19),
  })
  await createDocument(db, { title: 'Analítica de marzo', folderId: saludMarta, typeId: tipo('analítica'), personId: marta, documentDate: '2026-03-10' })
  await createDocument(db, { title: 'Receta de las gafas', folderId: saludMarta, typeId: tipo('receta'), personId: marta, documentDate: '2026-06-02' })
  await createDocument(db, { title: 'Notas del primer trimestre', folderId: estudiosLeo, typeId: tipo('título'), personId: leo, documentDate: '2026-11-27' })
  const facturaCaldera = await createDocument(db, { title: 'Factura de la caldera', typeId: tipo('factura'), personId: null, issuer: 'Instalaciones de ejemplo', documentDate: '2026-11-20' })
  const seguroCoche = await createDocument(db, { title: 'Seguro del coche', typeId: tipo('seguro'), personId: marta, issuer: 'Aseguradora de ejemplo', expiresOn: '2027-04-06' })
  // Vinculados: se ven desde el documento y desde la ficha.
  await linkDocument(db, facturaCaldera, cosa('Caldera'))
  await linkDocument(db, seguroCoche, vehicleRef(coche))
  await linkDocument(db, seguroCasa, { module: 'home', type: 'dwelling', id: 'main' })
  // Un papel guardado solo con su foto, por completar.
  await createDocument(db, { title: '' }, { pending: true })

  const { bytes } = await createBackup(db, files, backupModules, '0.5.0')
  // SEED_OUT: otra ruta (p. ej. una carpeta temporal para el emulador), sin pasar por entregas/.
  const out = process.env.SEED_OUT ?? 'entregas/personalos-datos-inventados.zip'
  mkdirSync(dirname(out), { recursive: true })
  writeFileSync(out, bytes)
})
