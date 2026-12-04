import type { IconName } from './symbols/names'

/**
 * Los iconos que elige el usuario (habitaciones, categorías, carpetas y tipos de documento) se guardan en la base de
 * datos por su nombre de siempre, el de la librería anterior (Lucide). El nombre guardado no cambia nunca: aquí se
 * traduce a su Material Symbol al dibujarlo. Un nombre publicado no se quita; solo se añaden.
 * stored-icons.test.ts recorre todos los nombres que la app ha ofrecido alguna vez y falla si alguno no tiene dibujo.
 */
export const STORED_ICONS: Record<string, IconName> = {
  door: 'door_front',
  house: 'home',
  archive: 'archive',
  sofa: 'weekend',
  armchair: 'chair',
  'cooking-pot': 'cooking',
  utensils: 'restaurant',
  'bed-double': 'bed',
  bed: 'single_bed',
  baby: 'child_care',
  bath: 'bathtub',
  monitor: 'desktop_windows',
  laptop: 'laptop',
  shirt: 'apparel',
  'washing-machine': 'local_laundry_service',
  refrigerator: 'kitchen',
  car: 'directions_car',
  bike: 'pedal_bike',
  warehouse: 'warehouse',
  trees: 'park',
  flower: 'local_florist',
  dumbbell: 'fitness_center',
  gamepad: 'sports_esports',
  tv: 'tv',
  speaker: 'speaker',
  smartphone: 'smartphone',
  router: 'router',
  'air-vent': 'mode_fan',
  thermometer: 'thermostat',
  'plug-zap': 'electrical_services',
  lightbulb: 'lightbulb',
  lamp: 'floor_lamp',
  box: 'inventory_2',
  package: 'package_2',
  'hard-hat': 'engineering',
  shield: 'shield',
  wrench: 'build',
  hammer: 'handyman',
  folder: 'folder',
  file: 'description',
  stethoscope: 'stethoscope',
  'heart-pulse': 'cardiology',
  'test-tube': 'labs',
  pill: 'pill',
  'file-signature': 'contract',
  receipt: 'receipt_long',
  landmark: 'account_balance',
  award: 'workspace_premium',
  'id-card': 'id_card',
  briefcase: 'work',
  'piggy-bank': 'savings',
  'graduation-cap': 'school',
  'paw-print': 'pets',
  plane: 'flight',
  zap: 'bolt',
}

/** El icono que se dibuja para un nombre guardado; uno desconocido o vacío cae en `fallback`, nunca en un hueco. */
export function iconFor(name: string | null | undefined, fallback: IconName = 'inventory_2'): IconName {
  return (name && Object.hasOwn(STORED_ICONS, name) ? STORED_ICONS[name] : undefined) ?? fallback
}
