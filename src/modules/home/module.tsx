import { DWELLING_OWNER, getDwelling } from './dwelling'
import type { AppModule } from '../../core/modules/types'
import { iconFor } from '../../core/ui/icons'
import { registerInventoryModule } from '../inventory/config'
import { addFiles } from '../../core/attachments'
import type { Db } from '../../core/db/types'
import { displayName } from '../../core/format'
import { guessKind } from '../../core/share'
import { addWebLink } from '../../core/webLinks'
import {
  createItem,
  type Item,
  listCategories,
  listLocations,
  listPendingItems,
  listRecentItems,
  listItems,
  warrantiesEndingSoon,
} from '../inventory/repo'
import { itemFields } from '../inventory/search'
import { paperFields } from '../../core/search'
import { GoneScreen } from '../inventory/ui/GoneScreen'
import { HomeModuleScreen } from './HomeModuleScreen'
import { PlaceScreen } from './PlaceScreen'
import { RoomsSettingsScreen } from './RoomsSettingsScreen'
import { DwellingScreen } from './DwellingScreen'
import { HouseScreen } from './plan/HouseScreen'
import { ImportScreen } from './plan/ImportScreen'
import { ItemOnPlan } from './plan/ItemOnPlan'
import { PlanScreen } from './plan/PlanScreen'
import { loadPlan } from './plan/repo'
import './home.css'

registerInventoryModule({
  module: 'home',
  name: 'Casa',
  useLocations: true,
  locationPath: (id) => `/hogar/estancia/${id}`,
  homePath: '/hogar',
  Whereabouts: ItemOnPlan,
})

const WARRANTY_NOTICE_DAYS = 60

const itemRef = (id: string) => ({ module: 'inventory', type: 'item', id })

/** Cómo se enseña una cosa en las listas de Inicio: su nombre (o «Sin nombre…»), su sitio y su categoría. */
async function itemCards(db: Db, items: Item[]) {
  const [locations, categories] = await Promise.all([listLocations(db, 'home'), listCategories(db, 'home')])
  return items.map((i) => {
    const category = categories.find((c) => c.id === i.categoryId)
    return {
      key: `inventory:item:${i.id}`,
      title: displayName(i.name, i.createdAt),
      subtitle: [locations.find((l) => l.id === i.locationId)?.name, category?.name].filter(Boolean).join(' · ') || undefined,
      icon: iconFor(category?.icon, 'package_2'),
      to: `/cosa/${i.id}`,
      owner: itemRef(i.id),
      item: i,
    }
  })
}

export const homeModule: AppModule = {
  id: 'home',
  name: 'Casa',
  nav: { label: 'Casa', icon: 'weekend', path: '/hogar', order: 10 },
  routes: [
    { path: '/hogar', element: <HomeModuleScreen /> },
    { path: '/hogar/ya-no-estan', element: <GoneScreen module="home" /> },
    { path: '/hogar/vivienda', element: <DwellingScreen /> },
    { path: '/hogar/plano', element: <PlanScreen /> },
    { path: '/hogar/plano/3d', element: <HouseScreen /> },
    { path: '/hogar/plano/importar', element: <ImportScreen /> },
    { path: '/hogar/estancia/:id', element: <PlaceScreen by="location" /> },
    { path: '/hogar/categoria/:id', element: <PlaceScreen by="category" /> },
    { path: '/ajustes/estancias', element: <RoomsSettingsScreen /> },
  ],
  settings: [
    { label: 'Habitaciones', description: 'Las de tu casa, su icono y su orden', icon: 'door_open', path: '/ajustes/estancias' },
    { label: 'Categorías de casa', description: 'Electrodomésticos, electrónica…', icon: 'sell', path: '/ajustes/categorias/home' },
  ],
  async searchable(db) {
    const [items, locations, categories, fields, papers, homePapers, dwelling, plan] = await Promise.all([
      listItems(db, { module: 'home', includeArchived: true }),
      listLocations(db, 'home'),
      listCategories(db, 'home'),
      itemFields(db, 'home'),
      paperFields(db, 'inventory', 'item'),
      paperFields(db, DWELLING_OWNER.module, DWELLING_OWNER.type),
      getDwelling(db),
      loadPlan(db),
    ])
    // Las estancias que no son habitación: solo se pueden encontrar por el plano.
    const onlyInPlan = [...new Set(plan.shapes.flatMap((s) => (!s.locationId && s.label ? [s.label] : [])))]
    return [
      ...items.map((i) => ({
        key: `inventory:item:${i.id}`,
        title: displayName(i.name, i.createdAt),
        subtitle: [locations.find((l) => l.id === i.locationId)?.name, [i.brand, i.model].filter(Boolean).join(' ')].filter(Boolean).join(' · '),
        icon: iconFor(categories.find((c) => c.id === i.categoryId)?.icon),
        to: `/cosa/${i.id}`,
        archived: i.status !== 'active',
        owner: itemRef(i.id),
        fields: [...fields(i), ...(papers.get(i.id) ?? [])],
      })),
      {
        key: 'home:dwelling',
        title: dwelling.name,
        subtitle: 'La vivienda',
        icon: 'home',
        to: '/hogar/vivienda',
        owner: DWELLING_OWNER,
        fields: [...(homePapers.get(DWELLING_OWNER.id) ?? []), { label: 'Notas', value: dwelling.notes }],
      },
      ...(plan.shapes.length
        ? [
            {
              key: 'home:plan',
              title: 'Plano de la casa',
              subtitle: 'La vivienda',
              icon: 'square_foot' as const,
              to: '/hogar/plano',
              fields: onlyInPlan.map((value) => ({ label: 'Estancia', value })),
            },
          ]
        : []),
    ]
  },
  async describe(db, ref) {
    if (ref.type !== DWELLING_OWNER.type) return null
    return { title: (await getDwelling(db)).name, subtitle: 'La vivienda', icon: 'home', to: '/hogar/vivienda' }
  },
  async linkTargets(db) {
    return [{ ref: DWELLING_OWNER, title: (await getDwelling(db)).name, subtitle: 'La vivienda', icon: 'home', to: '/hogar/vivienda' }]
  },
  addKinds: [
    {
      id: 'home-item',
      label: 'Cosa de casa',
      icon: 'weekend',
      order: 10,
      paths: ['/hogar'],
      async quickSave({ db, files }, input) {
        const id = await createItem(
          db,
          'home',
          { name: input.name, locationId: input.preset?.locationId ?? null, categoryId: input.preset?.categoryId ?? null },
          'item',
          { pending: input.pending },
        )
        await addFiles(db, files, itemRef(id), input.files, { kind: (f) => guessKind(f.fileName, f.mimeType), coverFirstImage: true })
        if (input.url) await addWebLink(db, itemRef(id), { url: input.url })
        return `/cosa/${id}`
      },
    },
  ],
  async pending(db) {
    return (await itemCards(db, await listPendingItems(db, 'home'))).map(({ item, ...c }) => ({ ...c, since: item.pendingSince! }))
  },
  async recent(db, limit) {
    return (await itemCards(db, await listRecentItems(db, 'home', limit))).map(({ item, ...c }) => ({ ...c, createdAt: item.createdAt }))
  },
  async upcoming(db, today) {
    return (await warrantiesEndingSoon(db, 'home', today, WARRANTY_NOTICE_DAYS)).map((i) => ({
      key: `home:warranty:${i.id}`,
      date: i.warrantyUntil!,
      kind: 'Garantía',
      title: displayName(i.name, i.createdAt),
      icon: 'verified_user',
      to: `/cosa/${i.id}`,
      renew: { label: 'Poner la fecha nueva', to: `/cosa/${i.id}?dato=warranty` },
    }))
  },
}
