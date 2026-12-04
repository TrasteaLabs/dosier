import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core'

/**
 * El actualizador de Android (encargo 004): `UpdaterPlugin.java` baja el APK, lo comprueba (SHA-256 de GitHub, este
 * paquete, la compilación anunciada y la misma firma que la app instalada; en la de entrega, además, la de
 * `firma.sha256`) y se lo pasa al instalador del sistema. En el navegador no existe.
 */
interface UpdaterInfo {
  packageName: string
  versionName: string
  versionCode: number
  /** Android deja a esta app instalar otras («instalar apps desconocidas»). */
  canInstall: boolean
}

/** Por qué un APK bajado no se instala. */
export type ApkProblem = 'download' | 'digest' | 'unreadable' | 'package' | 'signature' | 'version'

export interface UpdaterNative {
  info(): Promise<UpdaterInfo>
  /** Lo baja y lo comprueba; si algo no cuadra lo borra y falla con el código del problema (`ApkProblem`). */
  download(o: { url: string; sha256: string; versionName: string; size: number }): Promise<{ path: string }>
  /** Sin permiso, abre su pantalla de Ajustes y devuelve `needsPermission`; con él, abre la confirmación de Android. */
  install(o: { path: string }): Promise<{ started: boolean; needsPermission: boolean }>
  addListener(event: 'progress', cb: (p: { done: number; total: number }) => void): Promise<PluginListenerHandle>
  /** El instalador de Android ha acabado sin instalar: cancelado (`aborted`) o fallo (`failed`). */
  addListener(event: 'installStatus', cb: (s: { status: 'aborted' | 'failed' }) => void): Promise<PluginListenerHandle>
}

export const updaterNative = registerPlugin<UpdaterNative>('Updater')

/** Solo en la app de Android. */
export const updaterAvailable = () => Capacitor.getPlatform() === 'android'

/** El código de problema de un fallo del plugin; `download` si no trae uno conocido. */
export function apkProblemOf(err: unknown): ApkProblem {
  const code = (err as { code?: unknown } | null)?.code
  const known: ApkProblem[] = ['download', 'digest', 'unreadable', 'package', 'signature', 'version']
  return known.includes(code as ApkProblem) ? (code as ApkProblem) : 'download'
}
