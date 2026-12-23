import type { AppModule } from '../../core/modules/types'
import { displayName } from '../../core/format'
import { iconFor } from '../../core/ui/icons'
import { getCategory, getItem } from './repo'
import { CategoriesSettingsScreen } from './ui/CategoriesSettingsScreen'
import { ItemDetailScreen } from './ui/ItemDetailScreen'
import './ui/inventory.css'

/**
 * Pantallas comunes de la ficha base. No tiene entrada propia en la navegación: la usan
 * los módulos de inventario (Hogar, Vehículos).
 */
export const inventoryModule: AppModule = {
  id: 'inventory',
  name: 'Inventario',
  routes: [
    { path: '/cosa/:id', element: <ItemDetailScreen /> },
    { path: '/ajustes/categorias/:module', element: <CategoriesSettingsScreen /> },
  ],
  async describe(db, ref) {
    const item = ref.type === 'item' ? await getItem(db, ref.id) : null
    if (!item) return null
    // Los vehículos son cosas por dentro, pero su ficha es la de Vehículos.
    const to = item.kind === 'vehicle' ? `/vehiculos/${item.id}` : `/cosa/${item.id}`
    const category = item.categoryId ? await getCategory(db, item.categoryId) : null
    return {
      title: displayName(item.name, item.createdAt),
      subtitle: [item.brand, item.model].filter(Boolean).join(' '),
      icon: iconFor(category?.icon, item.parentId ? 'build' : 'package_2'),
      to,
    }
  },
}
