import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core'

/**
 * Mantiene los iconos de la barra de estado legibles: claros sobre fondo oscuro y al revés.
 * Hace falta porque Android no recrea la pantalla al cambiar de modo con la app abierta.
 */
export function syncSystemBars(): void {
  if (!Capacitor.isNativePlatform()) return
  const media = window.matchMedia('(prefers-color-scheme: dark)')
  const apply = () => void SystemBars.setStyle({ style: media.matches ? SystemBarsStyle.Dark : SystemBarsStyle.Light }).catch(() => {})
  apply()
  media.addEventListener('change', apply)
}
