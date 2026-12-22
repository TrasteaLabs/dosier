import type { Db } from '../../core/db/types'
import type { SearchField } from '../../core/modules/types'
import { listPeople } from '../../core/people'
import { listCategories, listLocations, type Item } from './repo'

/** Lo que se busca de una cosa (o de un vehículo) además de su nombre. */
export async function itemFields(db: Db, module: string): Promise<(i: Item) => SearchField[]> {
  const [locations, categories, people] = await Promise.all([listLocations(db, module), listCategories(db, module), listPeople(db)])
  const nameOf = (list: { id: string; name: string }[], id: string | null) => list.find((x) => x.id === id)?.name
  return (i) => [
    { label: 'Marca', value: i.brand },
    { label: 'Modelo', value: i.model },
    { label: 'Nº de serie', value: i.serialNumber },
    { label: 'Habitación', value: nameOf(locations, i.locationId) },
    { label: 'Categoría', value: nameOf(categories, i.categoryId) },
    { label: 'De quién es', value: nameOf(people, i.personId) },
    { label: 'Tienda', value: i.store },
    ...i.extra.map((f) => ({ ...f, own: true })),
    { label: 'Notas', value: i.notes },
  ]
}
