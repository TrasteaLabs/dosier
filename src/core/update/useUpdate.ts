import { useSyncExternalStore } from 'react'
import { createUpdater, type UpdateView, type Updater } from './updater'
import { RELEASES_API_URL } from './releases'
import { updaterAvailable, updaterNative } from './native'

/** El actualizador de la app, uno para toda ella. En el navegador no hace nada (`enabled: false`). */
let instance: Updater | null = null
export function appUpdater(): Updater {
  instance ??= createUpdater({
    fetch: (...a) => fetch(...a),
    native: updaterAvailable() ? updaterNative : null,
    storage: safeStorage(),
    now: () => Date.now(),
    apiUrl: RELEASES_API_URL,
  })
  return instance
}

function safeStorage() {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

/** La demo (solo en desarrollo) pinta Actualizaciones en cualquier estado, también en el navegador. */
let demoView: UpdateView | null = null
const demoListeners = new Set<() => void>()
export function forceUpdateView(v: UpdateView | null) {
  demoView = v
  demoListeners.forEach((cb) => cb())
}

const subscribe = (cb: () => void) => {
  demoListeners.add(cb)
  const off = appUpdater().subscribe(cb)
  return () => {
    demoListeners.delete(cb)
    off()
  }
}
const snapshot = () => demoView ?? appUpdater().get()

export function useUpdate(): UpdateView {
  return useSyncExternalStore(subscribe, snapshot, snapshot)
}
