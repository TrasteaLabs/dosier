/**
 * El actualizador de Android (encargo 004, decisión 0017; copiado de Cuaderno y simplificado). Pregunta a GitHub por
 * la lista pública de versiones de Dosier al abrir Ajustes (como mucho una vez cada hora) o con «Buscar ahora»; nunca
 * en segundo plano. La consulta no lleva nada de lo guardado en la app. Baja el APK solo cuando se pide, lo comprueba
 * el plugin y se lo pasa al instalador de Android. Sin red, con límite o sin repositorio, no rompe nada: lo dice en
 * Ajustes con su causa. Lo que guarda (en este móvil, fuera de la base de datos y de la copia) son sus ajustes y la
 * última versión encontrada.
 */
import { buildLabel, newestEligible, pickUpdate, releaseLabel, type AppRelease, type GithubRelease } from './releases'
import { apkProblemOf, type ApkProblem, type UpdaterNative } from './native'

/**
 * Por qué no se ha podido comprobar: sin conexión, límite de GitHub, el repositorio no existe (aún), no hay ninguna
 * versión de Dosier publicada, u otra cosa.
 */
export type CheckFailure = 'offline' | 'rate' | 'not-found' | 'none-published' | 'other'
const FAILURES: readonly CheckFailure[] = ['offline', 'rate', 'not-found', 'none-published', 'other']

export type Phase =
  | { kind: 'idle' }
  | { kind: 'downloading'; done: number; total: number }
  | { kind: 'ready'; path: string }
  /** Android pide permitir «instalar apps desconocidas» para Dosier: se ha abierto esa pantalla. */
  | { kind: 'permission'; path: string }
  /** El APK está en el instalador de Android: falta que lo confirmen. */
  | { kind: 'installing'; path: string }
  /** `no-digest`: GitHub no da el SHA-256 del APK, así que ni se baja. */
  | { kind: 'failed'; problem: ApkProblem | 'install' | 'no-digest' }

export interface UpdatePrefs {
  /** «Recibir versiones beta». Apagado de serie. */
  beta: boolean
  /** Milisegundos de la última consulta, saliera bien o mal; 0 si nunca. */
  lastCheck: number
  lastFailure: CheckFailure | null
  /** La versión nueva que encontró la última consulta buena; null si estaba al día. */
  found: AppRelease | null
  /** La última que se mandó instalar, con su nombre: una estable se llama 0.6.0 aunque su APK diga 0.6.0-beta.2. */
  installedAs: { build: string; label: string } | null
}

export interface UpdateView extends UpdatePrefs {
  /** False en el navegador: no se comprueba nunca. */
  enabled: boolean
  /** La compilación instalada (`0.6.0-beta.3`); null mientras no se sabe. */
  installed: string | null
  /** Cómo se llama la instalada («0.6.0», «0.6.0 beta 3»); null mientras no se sabe. */
  installedLabel: string | null
  /** Android ya deja a Dosier instalar sus versiones («instalar apps desconocidas»). */
  canInstall: boolean
  checking: boolean
  phase: Phase
}

export const CHECK_INTERVAL_MS = 60 * 60 * 1000
export const STORAGE_KEY = 'dosier.update'
const TIMEOUT_MS = 20_000

export const DEFAULT_PREFS: UpdatePrefs = { beta: false, lastCheck: 0, lastFailure: null, found: null, installedAs: null }

/** ¿Toca preguntar al abrir Ajustes? Pasada una hora desde la última consulta, o si el reloj ha ido hacia atrás. */
export const checkDue = (now: number, last: number) => last <= 0 || now < last || now - last >= CHECK_INTERVAL_MS

export interface UpdaterDeps {
  fetch: typeof fetch
  /** null en el navegador. */
  native: UpdaterNative | null
  storage: Pick<Storage, 'getItem' | 'setItem'> | null
  now: () => number
  apiUrl: string
}

export interface Updater {
  get(): UpdateView
  subscribe(cb: () => void): () => void
  init(): Promise<void>
  /** Al abrir Ajustes: comprueba si hace más de una hora de la última vez. */
  checkIfDue(): Promise<void>
  /** «Buscar ahora». */
  check(): Promise<void>
  setBeta(on: boolean): void
  download(): Promise<void>
  install(): Promise<void>
  /** Volver a la versión encontrada tras un fallo («Entendido»). */
  reset(): void
}

function readPrefs(storage: UpdaterDeps['storage']): UpdatePrefs {
  try {
    const raw = storage?.getItem(STORAGE_KEY)
    if (!raw) return { ...DEFAULT_PREFS }
    const p = JSON.parse(raw) as Partial<UpdatePrefs>
    return {
      beta: p.beta === true,
      lastCheck: typeof p.lastCheck === 'number' ? p.lastCheck : 0,
      lastFailure: FAILURES.find((f) => f === p.lastFailure) ?? null,
      found: p.found && typeof p.found === 'object' && typeof p.found.build === 'string' ? p.found : null,
      installedAs:
        p.installedAs && typeof p.installedAs.build === 'string' && typeof p.installedAs.label === 'string'
          ? { build: p.installedAs.build, label: p.installedAs.label }
          : null,
    }
  } catch {
    // Algo que no se entiende: los de serie. Lo único que se pierde es la última consulta.
    return { ...DEFAULT_PREFS }
  }
}

/** La lista de versiones; nunca lanza. Sin ninguna estable en la lista, se añade la última estable (`/latest`). */
export async function fetchReleases(doFetch: typeof fetch, url: string): Promise<{ ok: GithubRelease[] } | { failed: CheckFailure }> {
  const get = async (target: string) => {
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS)
    try {
      return await doFetch(target, { headers: { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }, signal: ctrl.signal })
    } finally {
      clearTimeout(timer)
    }
  }
  let list: GithubRelease[]
  try {
    const res = await get(url)
    if (res.status === 403 || res.status === 429) return { failed: 'rate' }
    if (res.status === 404) return { failed: 'not-found' }
    if (!res.ok) return { failed: 'other' }
    const body: unknown = await res.json()
    if (!Array.isArray(body)) return { failed: 'other' }
    list = body as GithubRelease[]
  } catch (err) {
    return { failed: err instanceof SyntaxError ? 'other' : 'offline' }
  }
  if (list.some((r) => !r.draft && !r.prerelease)) return { ok: list }
  try {
    const latestUrl = url.replace(/\?.*$/, '').replace(/\/$/, '') + '/latest'
    const res = await get(latestUrl)
    if (!res.ok) return { ok: list }
    const latest = (await res.json()) as GithubRelease
    if (latest && !latest.draft && !latest.prerelease && !list.some((r) => r.tag_name === latest.tag_name)) return { ok: [...list, latest] }
  } catch {
    // Es solo un complemento: vale la lista.
  }
  return { ok: list }
}

export function createUpdater(deps: UpdaterDeps): Updater {
  let prefs = readPrefs(deps.storage)
  let enabled = false
  let installed: string | null = null
  let canInstall = false
  let checking = false
  let phase: Phase = { kind: 'idle' }
  let view: UpdateView
  let started: Promise<void> | null = null
  const listeners = new Set<() => void>()

  const refresh = () => {
    const installedLabel = installed ? (prefs.installedAs?.build === installed ? prefs.installedAs.label : buildLabel(installed)) : null
    view = { ...prefs, enabled, installed, installedLabel, canInstall, checking, phase }
    listeners.forEach((cb) => cb())
  }
  const save = (next: Partial<UpdatePrefs>) => {
    prefs = { ...prefs, ...next }
    try {
      deps.storage?.setItem(STORAGE_KEY, JSON.stringify(prefs))
    } catch {
      // Sin almacenamiento sigue igual; solo se olvida al cerrar.
    }
    refresh()
  }
  const setPhase = (p: Phase) => {
    phase = p
    refresh()
  }
  refresh()

  const updater: Updater = {
    get: () => view,
    subscribe(cb) {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    init() {
      started ??= (async () => {
        const native = deps.native
        if (!native) return
        try {
          const info = await native.info()
          installed = info.versionName
          canInstall = info.canInstall
          enabled = true
          // Lo encontrado antes que ya no es más nuevo (se ha instalado): fuera.
          if (prefs.found && !pickUpdate([asRelease(prefs.found)], true, info.versionName)) save({ found: null })
          await native.addListener('progress', ({ done, total }) => {
            if (phase.kind === 'downloading') setPhase({ kind: 'downloading', done, total })
          })
          await native.addListener('installStatus', ({ status }) => {
            if (phase.kind !== 'installing') return
            setPhase(status === 'aborted' ? { kind: 'ready', path: phase.path } : { kind: 'failed', problem: 'install' })
          })
        } catch {
          enabled = false
        }
        refresh()
      })()
      return started
    },
    async checkIfDue() {
      await updater.init()
      if (!enabled || !checkDue(deps.now(), prefs.lastCheck)) return
      await updater.check()
    },
    async check() {
      await updater.init()
      if (!enabled || checking || !installed) return
      checking = true
      refresh()
      const result = await fetchReleases(deps.fetch, deps.apiUrl)
      checking = false
      if ('failed' in result) save({ lastCheck: deps.now(), lastFailure: result.failed })
      // El repositorio responde, pero sin ninguna versión de Dosier que se pueda ofrecer en este canal (ni la instalada).
      else if (!newestEligible(result.ok, prefs.beta)) save({ lastCheck: deps.now(), lastFailure: 'none-published', found: null })
      else save({ lastCheck: deps.now(), lastFailure: null, found: pickUpdate(result.ok, prefs.beta, installed) })
    },
    setBeta(on) {
      // Sin betas, una beta encontrada deja de ofrecerse; con ellas, se mira otra vez a la próxima.
      save({ beta: on, found: !on && prefs.found?.prerelease ? null : prefs.found, lastCheck: on ? 0 : prefs.lastCheck })
    },
    async download() {
      const found = prefs.found
      const native = deps.native
      if (!found || !native || phase.kind === 'downloading') return
      // Sin el SHA-256 de GitHub no hay con qué comprobarlo: no se baja.
      if (!found.sha256) return setPhase({ kind: 'failed', problem: 'no-digest' })
      setPhase({ kind: 'downloading', done: 0, total: found.apkSize })
      try {
        const { path } = await native.download({ url: found.apkUrl, sha256: found.sha256, versionName: found.build, size: found.apkSize })
        setPhase({ kind: 'ready', path })
      } catch (err) {
        setPhase({ kind: 'failed', problem: apkProblemOf(err) })
      }
    },
    async install() {
      const native = deps.native
      // También desde «installing»: si la ventana de Android no llega a salir, se vuelve a pulsar.
      if (!native || (phase.kind !== 'ready' && phase.kind !== 'permission' && phase.kind !== 'installing')) return
      const path = phase.path
      if (prefs.found) save({ installedAs: { build: prefs.found.build, label: releaseLabel(prefs.found) } })
      try {
        const r = await native.install({ path })
        canInstall = !r.needsPermission
        setPhase(r.needsPermission ? { kind: 'permission', path } : r.started ? { kind: 'installing', path } : { kind: 'failed', problem: 'install' })
      } catch {
        setPhase({ kind: 'failed', problem: 'install' })
      }
    },
    reset() {
      setPhase({ kind: 'idle' })
    },
  }
  return updater
}

/** Lo guardado, otra vez como release de GitHub, para volver a compararlo con la instalada. */
const asRelease = (r: AppRelease): GithubRelease => ({
  tag_name: r.tag,
  prerelease: r.prerelease,
  assets: [{ name: r.apkName, browser_download_url: r.apkUrl, size: r.apkSize }],
})
