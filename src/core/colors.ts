/**
 * Colores de etiqueta que puede elegir el usuario (personas, carpetas). Se guardan por
 * nombre y la interfaz los traduce a sus tokens, así que un nombre publicado no se cambia
 * nunca (solo se añaden).
 */
export const TAG_COLORS = ['blue', 'green', 'orange', 'pink', 'purple', 'teal', 'yellow', 'red'] as const
export type TagColor = (typeof TAG_COLORS)[number]
export const isTagColor = (v: unknown): v is TagColor => TAG_COLORS.includes(v as TagColor)
