import { normalizeText } from '../util'

/**
 * Iconos que se pueden elegir para habitaciones, categorías, carpetas y tipos. Se guardan por nombre en la base de
 * datos (los nombres de siempre); `iconFor` (storedIcons.ts) los traduce a su Material Symbol al dibujarlos.
 * Un nombre publicado no se cambia nunca (solo se añaden).
 */
export { iconFor } from './storedIcons'

/** Iconos sugeridos para habitaciones, en el orden en que se ofrecen. */
export const ROOM_ICONS = [
  'sofa', 'cooking-pot', 'bed-double', 'bed', 'baby', 'bath', 'monitor', 'shirt', 'washing-machine', 'utensils',
  'car', 'warehouse', 'trees', 'flower', 'dumbbell', 'gamepad', 'door',
]

export const CATEGORY_ICONS = [
  'washing-machine', 'refrigerator', 'tv', 'laptop', 'smartphone', 'speaker', 'router', 'air-vent', 'thermometer',
  'plug-zap', 'lightbulb', 'lamp', 'sofa', 'armchair', 'bed', 'gamepad', 'bike', 'hard-hat', 'shield', 'wrench',
  'hammer', 'package', 'box',
]

/** Iconos para las carpetas de Documentos. */
export const FOLDER_ICONS = [
  'folder', 'stethoscope', 'heart-pulse', 'house', 'car', 'landmark', 'piggy-bank', 'briefcase', 'shield', 'receipt',
  'zap', 'graduation-cap', 'baby', 'paw-print', 'plane', 'id-card',
]

/** Iconos para los tipos de documento propios. */
export const DOC_TYPE_ICONS = [
  'file', 'file-signature', 'receipt', 'shield', 'stethoscope', 'test-tube', 'pill', 'landmark', 'award', 'id-card',
  'briefcase', 'piggy-bank', 'zap', 'car', 'house', 'graduation-cap',
]

/** Habitaciones que se sugieren al empezar, con su icono. */
export const ROOM_SUGGESTIONS: { name: string; icon: string }[] = [
  { name: 'Salón', icon: 'sofa' },
  { name: 'Cocina', icon: 'cooking-pot' },
  { name: 'Dormitorio', icon: 'bed-double' },
  { name: 'Baño', icon: 'bath' },
  { name: 'Despacho', icon: 'monitor' },
  { name: 'Lavadero', icon: 'washing-machine' },
  { name: 'Terraza', icon: 'flower' },
  { name: 'Garaje', icon: 'car' },
]

/** El icono de una habitación nueva por su nombre («Baño de abajo»), o la puerta de siempre. */
export const roomIcon = (name: string) => ROOM_SUGGESTIONS.find((r) => normalizeText(name).startsWith(normalizeText(r.name)))?.icon ?? 'door'

/** Nombres de los iconos para lectores de pantalla. */
export const ICON_LABELS: Record<string, string> = {
  door: 'Puerta', house: 'Casa', archive: 'Archivador', sofa: 'Sofá', armchair: 'Sillón', 'cooking-pot': 'Cocina',
  utensils: 'Comedor', 'bed-double': 'Cama de matrimonio', bed: 'Cama', baby: 'Bebé', bath: 'Baño', monitor: 'Despacho',
  laptop: 'Portátil', shirt: 'Ropa', 'washing-machine': 'Lavadora', refrigerator: 'Frigorífico', car: 'Coche',
  bike: 'Bicicleta', warehouse: 'Trastero', trees: 'Jardín', flower: 'Terraza', dumbbell: 'Gimnasio', gamepad: 'Juegos',
  tv: 'Televisión', speaker: 'Altavoz', smartphone: 'Móvil', router: 'Router', 'air-vent': 'Climatización',
  thermometer: 'Termostato', 'plug-zap': 'Electricidad', lightbulb: 'Iluminación', lamp: 'Lámpara', box: 'Caja',
  package: 'Paquete', 'hard-hat': 'Casco', shield: 'Protección', wrench: 'Herramienta', hammer: 'Bricolaje',
  folder: 'Carpeta', file: 'Documento', stethoscope: 'Salud', 'heart-pulse': 'Médico', 'test-tube': 'Analítica',
  pill: 'Receta', 'file-signature': 'Contrato', receipt: 'Factura', landmark: 'Administración', award: 'Certificado',
  'id-card': 'Identificación', briefcase: 'Trabajo', 'piggy-bank': 'Banco', 'graduation-cap': 'Estudios',
  'paw-print': 'Mascotas', plane: 'Viajes', zap: 'Suministros',
}
