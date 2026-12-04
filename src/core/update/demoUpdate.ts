/**
 * Los estados de Ajustes › Actualizaciones para la demo, con una versión de mentira. Solo para pintar: los botones
 * llaman al actualizador de verdad, que en el navegador no hace nada.
 */
import type { AppRelease } from './releases'
import { DEFAULT_PREFS, type UpdateView } from './updater'

export const DEMO_UPDATES = [
  'sin-comprobar',
  'al-dia',
  'buscando',
  'hay-nueva',
  'beta',
  'bajando',
  'lista',
  'permiso',
  'instalando',
  'sin-conexion',
  'sin-repositorio',
  'sin-versiones',
  'limite',
  'fallo-bajada',
  'fallo-instalar',
  'fallo-fichero',
  'navegador',
] as const
export type DemoUpdate = (typeof DEMO_UPDATES)[number]

const RELEASE: AppRelease = {
  build: '0.7.0-beta.2',
  tag: 'v0.7.0',
  prerelease: false,
  notes: 'Ajustes › Actualizaciones: versiones nuevas desde GitHub, sin salir de la app.\nArreglado: la ficha del vehículo con la letra grande.',
  apkName: 'dosier-0.7.0-beta.2.apk',
  apkUrl: 'https://github.com/TrasteaLabs/dosier/releases/download/v0.7.0/dosier-0.7.0-beta.2.apk',
  apkSize: 9_600_000,
  sha256: 'a'.repeat(64),
  pageUrl: 'https://github.com/TrasteaLabs/dosier/releases/tag/v0.7.0',
}

export function demoUpdateView(state: DemoUpdate, now = Date.now()): UpdateView {
  const base: UpdateView = { ...DEFAULT_PREFS, enabled: true, installed: '0.6.0', installedLabel: '0.6.0', canInstall: false, checking: false, phase: { kind: 'idle' } }
  const hourAgo = now - 3 * 60 * 60 * 1000
  const found = { ...base, lastCheck: hourAgo, found: RELEASE }
  switch (state) {
    case 'sin-comprobar':
      return base
    case 'al-dia':
      return { ...base, lastCheck: hourAgo }
    case 'buscando':
      return { ...base, checking: true }
    case 'hay-nueva':
      return found
    case 'beta':
      return { ...found, beta: true, found: { ...RELEASE, build: '0.7.0-beta.2', tag: 'v0.7.0-beta.2', prerelease: true } }
    case 'bajando':
      return { ...found, phase: { kind: 'downloading', done: 3_400_000, total: RELEASE.apkSize } }
    case 'lista':
      return { ...found, phase: { kind: 'ready', path: '/demo.apk' } }
    case 'permiso':
      return { ...found, phase: { kind: 'permission', path: '/demo.apk' } }
    case 'instalando':
      return { ...found, canInstall: true, phase: { kind: 'installing', path: '/demo.apk' } }
    case 'sin-conexion':
      return { ...base, lastCheck: hourAgo, lastFailure: 'offline' }
    case 'sin-repositorio':
      return { ...base, lastCheck: hourAgo, lastFailure: 'not-found' }
    case 'sin-versiones':
      return { ...base, lastCheck: hourAgo, lastFailure: 'none-published' }
    case 'limite':
      return { ...base, lastCheck: hourAgo, lastFailure: 'rate' }
    case 'fallo-bajada':
      return { ...found, phase: { kind: 'failed', problem: 'download' } }
    case 'fallo-instalar':
      return { ...found, phase: { kind: 'failed', problem: 'install' } }
    case 'fallo-fichero':
      return { ...found, phase: { kind: 'failed', problem: 'signature' } }
    case 'navegador':
      return { ...base, enabled: false, installed: null, installedLabel: null }
  }
}
