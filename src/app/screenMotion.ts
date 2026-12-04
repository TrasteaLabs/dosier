export type ScreenMotion = 'tab' | 'forward' | 'back'

/**
 * Qué movimiento lleva la pantalla que llega (cristal.md §3, clases de superficie): entre dos pestañas de la barra,
 * *fade through*; hacia dentro de la jerarquía, el eje X de M3 (30 px y fundido); volver (atrás del sistema o del
 * navegador), el mismo camino al revés. Al abrir la app, nada: la escena y la pantalla ya están.
 * En el WebView, atrás llega hecho: la animación se lanza al llegar.
 */
export function screenMotion(from: string | null, to: string, type: 'POP' | 'PUSH' | 'REPLACE' | string, topLevel: string[]): ScreenMotion | null {
  if (from === null || from === to) return null
  if (topLevel.includes(from) && topLevel.includes(to)) return 'tab'
  return type === 'POP' ? 'back' : 'forward'
}
