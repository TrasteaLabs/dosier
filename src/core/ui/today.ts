import { useSyncExternalStore } from 'react'
import { App as CapApp } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import { todayIso } from '../util'

/**
 * El día de hoy, que cambia solo: a medianoche con la app abierta y al volver a ella al día siguiente (Android
 * la deja en segundo plano sin recargarla). Un solo reloj para toda la app.
 */
const listeners = new Set<() => void>()
let shown = ''
let timer: ReturnType<typeof setTimeout> | undefined
let started = false

function untilTomorrow(now = new Date()): number {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1).getTime() - now.getTime()
}

function check() {
  clearTimeout(timer)
  if (listeners.size) timer = setTimeout(check, untilTomorrow())
  const today = todayIso()
  if (today === shown) return
  shown = today
  for (const l of listeners) l()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  if (!started) {
    started = true
    // El reloj de la página se para en segundo plano: al volver se mira otra vez.
    document.addEventListener('visibilitychange', check)
    if (Capacitor.isNativePlatform()) void CapApp.addListener('resume', check)
  }
  if (listeners.size === 1) {
    shown = todayIso()
    timer = setTimeout(check, untilTomorrow())
  }
  return () => {
    listeners.delete(listener)
    if (!listeners.size) clearTimeout(timer)
  }
}

/** `YYYY-MM-DD` de hoy; la pantalla se vuelve a pintar cuando cambia. */
export const useToday = (): string => useSyncExternalStore(subscribe, () => todayIso())
