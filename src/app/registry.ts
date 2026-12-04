import type { AppModule } from '../core/modules/types'
import { documentsModule } from '../modules/documents/module'
import { homeModule } from '../modules/home/module'
import { inventoryModule } from '../modules/inventory/module'
import { vehiclesModule } from '../modules/vehicles/module'

/**
 * Módulos de la app (pantallas, navegación, buscador, próximamente). Para añadir uno nuevo:
 * crear su carpeta en src/modules, añadirlo aquí y, si tiene tablas, en ./modules.ts.
 */
export const appModules: AppModule[] = [inventoryModule, homeModule, vehiclesModule, documentsModule]
