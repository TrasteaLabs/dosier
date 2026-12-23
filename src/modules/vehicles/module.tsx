import type { AppModule } from '../../core/modules/types'
import { iconFor } from '../../core/ui/icons'
import { DEFAULT_KINDS } from '../../core/ui/AttachmentsSection'
import { registerInventoryModule } from '../inventory/config'
import { addFiles } from '../../core/attachments'
import type { Db } from '../../core/db/types'
import { displayName, formatDate } from '../../core/format'
import { guessKind } from '../../core/share'
import { addWebLink } from '../../core/webLinks'
import { createItem, type Item, listCategories, listPendingItems, listItems, listRecentItems, warrantiesEndingSoon } from '../inventory/repo'
import {
  createVehicle,
  EMPTY_VEHICLE_DETAILS,
  getVehicle,
  listVehicles,
  upcomingVehicleDates,
  VEHICLE_TYPES,
  vehicleRef,
  vehicleTitle,
  type Vehicle,
} from './repo'
import { eventTypeInfo, getEvent, listAllEvents, upcomingNext, type VehicleEvent } from './events'
import { eventHeadline } from './eventText'
import { getInsurance, listAllInsurance } from './insurance'
import { termHeadline } from './insurancePapers'
import { paperFields } from '../../core/search'
import { itemFields } from '../inventory/search'
import { GoneScreen } from '../inventory/ui/GoneScreen'
import { EventScreen } from './EventScreen'
import { HistoryScreen } from './HistoryScreen'
import { VehicleDetailScreen } from './VehicleDetailScreen'
import { vehicleIcon, VehiclesScreen } from './VehiclesScreen'
import './vehicles.css'

registerInventoryModule({
  module: 'vehicles',
  name: 'Vehículos',
  parent: {
    label: 'Vehículo',
    options: async (db) => (await listVehicles(db, true)).map((v) => ({ id: v.item.id, name: vehicleTitle(v.item) })),
    path: (id) => `/vehiculos/${id}`,
  },
  attachmentKinds: DEFAULT_KINDS,
  homePath: '/vehiculos',
})

/** Con cuánta antelación aparecen ITV y seguro en Inicio (para dar tiempo a pedir cita). */
const VEHICLE_NOTICE_DAYS = 90
const WARRANTY_NOTICE_DAYS = 60

const vehicleCard = (v: Vehicle) => ({
  title: displayName(v.item.name, v.item.createdAt, 'm'),
  subtitle: [v.item.brand, v.item.model, v.details.plate].filter(Boolean).join(' · '),
  icon: vehicleIcon(v.details),
  to: `/vehiculos/${v.item.id}`,
})

/** Vehículos y accesorios en las listas de Inicio: cada uno con su ficha. */
async function vehicleItemCards(db: Db, items: Item[]) {
  const [vehicles, categories] = await Promise.all([listVehicles(db, true), listCategories(db, 'vehicles')])
  const parentTitle = (id: string | null) => {
    const parent = vehicles.find((v) => v.item.id === id)
    return parent && vehicleTitle(parent.item)
  }
  return items.map((i) => {
    if (i.kind === 'vehicle') {
      const v = vehicles.find((x) => x.item.id === i.id)
      return {
        key: `vehicles:vehicle:${i.id}`,
        title: displayName(i.name, i.createdAt, 'm'),
        subtitle: [i.brand, i.model, v?.details.plate].filter(Boolean).join(' · ') || 'Vehículo',
        icon: v ? vehicleIcon(v.details) : ('directions_car' as const),
        to: `/vehiculos/${i.id}`,
        owner: vehicleRef(i.id),
        item: i,
      }
    }
    return {
      key: `inventory:item:${i.id}`,
      title: displayName(i.name, i.createdAt, 'm'),
      subtitle: parentTitle(i.parentId) ?? 'Accesorio',
      icon: iconFor(categories.find((c) => c.id === i.categoryId)?.icon, 'build'),
      to: `/cosa/${i.id}`,
      owner: { module: 'inventory', type: 'item', id: i.id },
      item: i,
    }
  })
}

export const vehiclesModule: AppModule = {
  id: 'vehicles',
  name: 'Vehículos',
  nav: { label: 'Vehículos', icon: 'directions_car', path: '/vehiculos', order: 20 },
  routes: [
    { path: '/vehiculos', element: <VehiclesScreen /> },
    { path: '/vehiculos/ya-no-estan', element: <GoneScreen module="vehicles" /> },
    { path: '/vehiculos/:id', element: <VehicleDetailScreen /> },
    { path: '/vehiculos/:id/historial', element: <HistoryScreen /> },
    { path: '/vehiculos/:id/apunte/:eventId', element: <EventScreen /> },
  ],
  settings: [
    { label: 'Categorías de accesorios', description: 'Equipamiento, accesorios…', icon: 'sell', path: '/ajustes/categorias/vehicles' },
  ],
  async searchable(db) {
    const [vehicles, accessories, categories, fields, events, insurance, papers, eventPapers, itemPapers] = await Promise.all([
      listVehicles(db, true),
      listItems(db, { module: 'vehicles', includeArchived: true }),
      listCategories(db, 'vehicles'),
      itemFields(db, 'vehicles'),
      listAllEvents(db),
      listAllInsurance(db),
      paperFields(db, 'vehicles', 'vehicle'),
      paperFields(db, 'vehicles', 'event'),
      paperFields(db, 'inventory', 'item'),
    ])
    const parentTitle = (id: string | null) => {
      const parent = vehicles.find((v) => v.item.id === id)
      return parent && vehicleTitle(parent.item)
    }
    // Un apunte se encuentra por lo que se hizo, dónde, sus notas y sus papeles, y se dice cuál es.
    const eventFields = (e: VehicleEvent) => {
      const what = `${eventHeadline(e)}, ${formatDate(e.date)}`
      return [
        { label: 'Historial', value: what },
        ...[e.place, e.notes].map((value) => ({ label: what, value })),
        ...(eventPapers.get(e.id) ?? []).map((p) => ({ label: what, value: p.value })),
      ]
    }
    // El seguro, por la compañía y la póliza de cualquier año: cada una, una vez.
    const insuranceFields = (vehicleId: string) => {
      const terms = insurance.filter((t) => t.vehicleId === vehicleId)
      return [
        ...[...new Set(terms.map((t) => t.insurer))].map((value) => ({ label: 'Aseguradora', value })),
        ...[...new Set(terms.map((t) => t.policyNumber))].map((value) => ({ label: 'Póliza', value })),
        ...terms.map((t) => ({ label: 'Notas del seguro', value: t.notes })),
      ]
    }
    return [
      ...vehicles.map((v) => ({
        key: `vehicles:vehicle:${v.item.id}`,
        ...vehicleCard(v),
        archived: v.item.status !== 'active',
        owner: vehicleRef(v.item.id),
        fields: [
          { label: 'Matrícula', value: v.details.plate },
          { label: 'Bastidor', value: v.details.vin },
          { label: 'Versión', value: v.details.trim },
          { label: 'Año', value: v.details.year ? String(v.details.year) : null },
          ...insuranceFields(v.item.id),
          ...fields(v.item),
          ...(papers.get(v.item.id) ?? []),
          ...events.filter((e) => e.vehicleId === v.item.id).flatMap(eventFields),
        ],
      })),
      ...accessories.map((a) => ({
        key: `inventory:item:${a.id}`,
        title: displayName(a.name, a.createdAt, 'm'),
        subtitle: [parentTitle(a.parentId), [a.brand, a.model].filter(Boolean).join(' ')].filter(Boolean).join(' · '),
        icon: iconFor(categories.find((c) => c.id === a.categoryId)?.icon),
        to: `/cosa/${a.id}`,
        archived: a.status !== 'active',
        owner: { module: 'inventory', type: 'item', id: a.id },
        fields: [...fields(a), ...(itemPapers.get(a.id) ?? [])],
      })),
    ]
  },
  async describe(db, ref) {
    // Un papel vinculado a un apunte del historial («Revisión · Coche · 3 dic 2026»).
    if (ref.type === 'event') {
      const e = await getEvent(db, ref.id)
      const v = e ? await getVehicle(db, e.vehicleId) : null
      if (!e || !v) return null
      return {
        title: eventHeadline(e),
        subtitle: [vehicleTitle(v.item), formatDate(e.date)].join(' · '),
        icon: eventTypeInfo(e.type).icon,
        to: `/vehiculos/${v.item.id}/apunte/${e.id}`,
      }
    }
    // Un papel del seguro dice también de qué periodo es («Seguro · Coche · Hasta el 15 mar 2027»).
    if (ref.type === 'insurance') {
      const term = await getInsurance(db, ref.id)
      const v = term ? await getVehicle(db, term.vehicleId) : null
      if (!term || !v) return null
      return { title: 'Seguro', subtitle: [vehicleTitle(v.item), termHeadline(term)].join(' · '), icon: 'verified_user', to: `/vehiculos/${v.item.id}` }
    }
    const v = ref.type === 'vehicle' ? await getVehicle(db, ref.id) : null
    return v ? vehicleCard(v) : null
  },
  async linkTargets(db) {
    return (await listVehicles(db)).map((v) => ({ ref: { module: 'vehicles', type: 'vehicle', id: v.item.id }, ...vehicleCard(v) }))
  },
  addKinds: [
    {
      id: 'vehicle',
      label: 'Vehículo',
      icon: 'directions_car',
      order: 20,
      paths: ['/vehiculos'],
      // Las motos tienen otra regla de ITV: se dice al añadir, con el coche ya elegido.
      variant: { key: 'vehicleType', label: 'Tipo de vehículo', options: VEHICLE_TYPES.map((t) => ({ ...t, icon: vehicleIcon({ vehicleType: t.value }) })) },
      async quickSave({ db, files }, input) {
        const vehicleType = VEHICLE_TYPES.find((t) => t.value === input.preset?.vehicleType)?.value ?? 'car'
        const id = await createVehicle(db, { name: input.name }, { ...EMPTY_VEHICLE_DETAILS, vehicleType }, { pending: input.pending })
        await addFiles(db, files, vehicleRef(id), input.files, { kind: (f) => guessKind(f.fileName, f.mimeType), coverFirstImage: true })
        if (input.url) await addWebLink(db, vehicleRef(id), { url: input.url })
        return `/vehiculos/${id}`
      },
    },
    {
      // Un accesorio cuelga de su vehículo: se añade desde la ficha del vehículo.
      id: 'vehicle-accessory',
      label: 'Accesorio',
      icon: 'build',
      order: 25,
      paths: [],
      onlyWhenAsked: true,
      async quickSave({ db, files }, input) {
        const id = await createItem(db, 'vehicles', { name: input.name, parentId: input.preset?.parentId ?? null }, 'item', { pending: input.pending })
        const ref = { module: 'inventory', type: 'item', id }
        await addFiles(db, files, ref, input.files, { kind: (f) => guessKind(f.fileName, f.mimeType), coverFirstImage: true })
        if (input.url) await addWebLink(db, ref, { url: input.url })
        return `/cosa/${id}`
      },
    },
  ],
  async pending(db) {
    return (await vehicleItemCards(db, await listPendingItems(db, 'vehicles'))).map(({ item, ...c }) => ({ ...c, since: item.pendingSince! }))
  },
  async recent(db, limit) {
    return (await vehicleItemCards(db, await listRecentItems(db, 'vehicles', limit))).map(({ item, ...c }) => ({ ...c, createdAt: item.createdAt }))
  },
  async upcoming(db, today) {
    const dates = await upcomingVehicleDates(db, today, VEHICLE_NOTICE_DAYS)
    const warranties = await warrantiesEndingSoon(db, 'vehicles', today, WARRANTY_NOTICE_DAYS)
    return [
      // Lo que toca otra vez según el historial (la revisión del año que viene, el aceite a los 15.000 km).
      ...(await upcomingNext(db, today, VEHICLE_NOTICE_DAYS)),
      ...dates.map((d) => ({
        key: `vehicles:${d.kind}:${d.vehicleId}`,
        date: d.date,
        kind: d.kind === 'itv' ? 'ITV' : 'Seguro',
        title: d.vehicleName,
        icon: d.kind === 'itv' ? ('directions_car' as const) : ('verified_user' as const),
        to: `/vehiculos/${d.vehicleId}`,
        // El seguro se renueva: queda el año nuevo con su cuota y su papel, y el anterior no se toca.
        renew:
          d.kind === 'itv'
            ? { label: 'Poner la fecha nueva', to: `/vehiculos/${d.vehicleId}?dato=itv` }
            : { label: 'Renovar', to: `/vehiculos/${d.vehicleId}?dato=renovar` },
      })),
      ...warranties.map((i) => ({
        key: `vehicles:warranty:${i.id}`,
        date: i.warrantyUntil!,
        kind: 'Garantía',
        title: i.kind === 'vehicle' ? vehicleTitle(i) : displayName(i.name, i.createdAt, 'm'),
        icon: 'verified_user' as const,
        to: i.kind === 'vehicle' ? `/vehiculos/${i.id}` : `/cosa/${i.id}`,
        renew: { label: 'Poner la fecha nueva', to: `${i.kind === 'vehicle' ? '/vehiculos' : '/cosa'}/${i.id}?dato=warranty` },
      })),
    ]
  },
}
