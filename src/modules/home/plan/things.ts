import type { IconName } from '../../../core/ui/symbols/names.ts'

/**
 * El catálogo de lo que se pone en el plano (decisión 0023). De cada tipo, lo que suele medir, para no pedirlo: el alto
 * no se ve en el plano, lo usa la maqueta. Sin girar, el fondo de cada cosa (el respaldo, lo que va a la pared) queda
 * arriba y el ancho es lo que mide de izquierda a derecha.
 */
export interface ThingKind {
  id: string
  name: string
  icon: IconName
  width: number
  depth: number
  height: number
}

/** Lo que no encaja en ningún tipo: una caja con su nombre. */
export const OTHER = 'other'

export const THING_KINDS: ThingKind[] = [
  { id: 'double-bed', name: 'Cama de dos', icon: 'bed', width: 1500, depth: 2000, height: 550 },
  { id: 'single-bed', name: 'Cama de una', icon: 'single_bed', width: 900, depth: 2000, height: 550 },
  { id: 'crib', name: 'Cuna', icon: 'crib', width: 1250, depth: 650, height: 950 },
  { id: 'nightstand', name: 'Mesilla', icon: 'table_lamp', width: 450, depth: 400, height: 550 },
  { id: 'wardrobe', name: 'Armario', icon: 'door_sliding', width: 1500, depth: 600, height: 2200 },
  { id: 'dresser', name: 'Cómoda', icon: 'dresser', width: 1000, depth: 450, height: 850 },
  { id: 'bookcase', name: 'Estantería', icon: 'shelves', width: 800, depth: 300, height: 1900 },
  { id: 'desk', name: 'Escritorio', icon: 'desk', width: 1200, depth: 600, height: 750 },
  { id: 'table', name: 'Mesa', icon: 'table_restaurant', width: 1400, depth: 800, height: 750 },
  { id: 'chair', name: 'Silla', icon: 'chair_alt', width: 450, depth: 500, height: 900 },
  { id: 'sofa', name: 'Sofá', icon: 'weekend', width: 2000, depth: 900, height: 850 },
  { id: 'armchair', name: 'Sillón', icon: 'chair', width: 850, depth: 850, height: 900 },
  { id: 'tv-stand', name: 'Mueble de tele', icon: 'tv_gen', width: 1600, depth: 400, height: 500 },
  { id: 'tv', name: 'Tele', icon: 'tv', width: 1200, depth: 100, height: 700 },
  { id: 'fridge', name: 'Nevera', icon: 'kitchen', width: 600, depth: 650, height: 1850 },
  { id: 'washer', name: 'Lavadora', icon: 'local_laundry_service', width: 600, depth: 600, height: 850 },
  { id: 'dishwasher', name: 'Lavavajillas', icon: 'dishwasher_gen', width: 600, depth: 600, height: 850 },
  { id: 'stove', name: 'Horno o placa', icon: 'oven_gen', width: 600, depth: 600, height: 900 },
  { id: 'sink', name: 'Fregadero', icon: 'countertops', width: 800, depth: 600, height: 900 },
  { id: 'toilet', name: 'Inodoro', icon: 'wc', width: 380, depth: 680, height: 780 },
  { id: 'washbasin', name: 'Lavabo', icon: 'faucet', width: 600, depth: 450, height: 850 },
  { id: 'shower', name: 'Ducha', icon: 'shower', width: 1200, depth: 800, height: 2000 },
  { id: 'bathtub', name: 'Bañera', icon: 'bathtub', width: 1600, depth: 700, height: 570 },
  { id: 'rug', name: 'Alfombra', icon: 'texture', width: 2000, depth: 1400, height: 10 },
  { id: OTHER, name: 'Otro', icon: 'package_2', width: 600, depth: 600, height: 800 },
]

const BY_ID = new Map(THING_KINDS.map((k) => [k.id, k]))

/** Un tipo que esta versión no conoce (lo trajo una copia o un fichero) es una caja. */
export const kindOf = (type: string): ThingKind => BY_ID.get(type) ?? BY_ID.get(OTHER)!
export const isKnownKind = (type: string) => BY_ID.has(type)
/** Encima de una alfombra se ponen cosas: ni estorba ni atrae. */
export const isFlat = (type: string) => type === 'rug'
