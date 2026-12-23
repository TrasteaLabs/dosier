import type { ComponentType } from 'react'
import type { Db } from '../../core/db/types'
import type { AttachmentKind } from '../../core/ui/AttachmentsSection'

/**
 * Cómo usa un módulo de inventario la ficha base. Lo registra cada módulo (Hogar,
 * Vehículos…), así las pantallas de ficha no dependen de ninguno en concreto.
 */
export interface InventoryModuleConfig {
  module: string
  name: string
  /** Las cosas se colocan en ubicaciones (habitaciones). */
  useLocations?: boolean
  /** Ruta de la pantalla de una ubicación. */
  locationPath?(id: string): string
  /** Las cosas cuelgan de otra (p. ej. accesorios de un vehículo). */
  parent?: {
    label: string
    options(db: Db): Promise<{ id: string; name: string }[]>
    path(id: string): string
  }
  attachmentKinds?: AttachmentKind[]
  /** Lo que el módulo sabe de dónde está una cosa y la ficha no (Casa, su sitio en el plano). */
  Whereabouts?: ComponentType<{ itemId: string }>
  /** Pantalla a la que volver tras borrar una cosa. */
  homePath: string
}

const configs = new Map<string, InventoryModuleConfig>()

export function registerInventoryModule(config: InventoryModuleConfig) {
  configs.set(config.module, config)
}

export function inventoryConfig(module: string): InventoryModuleConfig {
  const c = configs.get(module)
  if (!c) throw new Error(`Módulo de inventario no registrado: ${module}`)
  return c
}
