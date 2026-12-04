import { describe, expect, it, vi } from 'vitest'
import { CHECK_INTERVAL_MS, STORAGE_KEY, checkDue, createUpdater, fetchReleases, type UpdaterDeps } from './updater'
import type { GithubRelease } from './releases'
import type { UpdaterNative } from './native'

const SHA = 'b'.repeat(64)
const release = (tag: string, prerelease = tag.includes('beta')): GithubRelease => {
  const build = tag.replace(/^v/, '').includes('beta') ? tag.replace(/^v/, '') : `${tag.replace(/^v/, '')}-beta.1`
  return {
    tag_name: tag,
    prerelease,
    html_url: `https://github.com/TrasteaLabs/dosier/releases/tag/${tag}`,
    assets: [{ name: `dosier-${build}.apk`, browser_download_url: `https://github.com/x/${build}.apk`, size: 100, digest: `sha256:${SHA}` }],
  }
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })

function fakeNative(o: { versionName?: string; download?: UpdaterNative['download']; install?: UpdaterNative['install'] } = {}) {
  const handlers: Record<string, (x: never) => void> = {}
  const native = {
    info: vi.fn(async () => ({ packageName: 'com.trastealabs.dosier', versionName: o.versionName ?? '0.6.0', versionCode: 600, canInstall: true })),
    download: vi.fn(o.download ?? (async () => ({ path: '/cache/update/x.apk' }))),
    install: vi.fn(o.install ?? (async () => ({ started: true, needsPermission: false }))),
    addListener: vi.fn(async (event: string, cb: (x: never) => void) => {
      handlers[event] = cb
      return { remove: async () => {} }
    }),
  }
  return { native: native as unknown as UpdaterNative & typeof native, emit: (event: string, x: unknown) => handlers[event]?.(x as never) }
}

function memoryStorage(init: Record<string, string> = {}) {
  const m = new Map(Object.entries(init))
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m }
}

function make(o: Partial<UpdaterDeps> & { now?: () => number } = {}) {
  const fetchSpy = vi.fn(o.fetch ?? (async () => json([release('v0.7.0')])))
  const deps: UpdaterDeps = {
    fetch: fetchSpy as unknown as typeof fetch,
    native: o.native === undefined ? fakeNative().native : o.native,
    storage: o.storage ?? memoryStorage(),
    now: o.now ?? (() => 1_000_000_000_000),
    apiUrl: 'https://api.github.com/repos/TrasteaLabs/dosier/releases?per_page=100',
  }
  return { updater: createUpdater(deps), fetchSpy, deps }
}

describe('El actualizador', () => {
  it('no pregunta nada hasta que se abre Ajustes o se pulsa «Buscar ahora»', async () => {
    const { updater, fetchSpy } = make()
    await updater.init()
    expect(fetchSpy).not.toHaveBeenCalled()
    expect(updater.get().enabled).toBe(true)
    expect(updater.get().installedLabel).toBe('0.6.0')
  })

  it('al abrir Ajustes comprueba como mucho una vez por hora; «Buscar ahora», siempre', async () => {
    let now = 1_000_000_000_000
    const { updater, fetchSpy } = make({ now: () => now })
    await updater.checkIfDue()
    expect(fetchSpy).toHaveBeenCalledTimes(1)
    expect(updater.get().found?.tag).toBe('v0.7.0')
    now += CHECK_INTERVAL_MS - 1
    await updater.checkIfDue()
    expect(fetchSpy).toHaveBeenCalledTimes(1)
    await updater.check()
    expect(fetchSpy).toHaveBeenCalledTimes(2)
    now += CHECK_INTERVAL_MS
    await updater.checkIfDue()
    expect(fetchSpy).toHaveBeenCalledTimes(3)
    // El reloj hacia atrás: toca.
    expect(checkDue(5, 10)).toBe(true)
  })

  it('en el navegador no comprueba nunca', async () => {
    const web = make({ native: null })
    await web.updater.checkIfDue()
    await web.updater.check()
    expect(web.fetchSpy).not.toHaveBeenCalled()
    expect(web.updater.get().enabled).toBe(false)
  })

  it('ya al día: nada que ofrecer y sin fallo', async () => {
    const { updater } = make({ native: fakeNative({ versionName: '0.7.0-beta.1' }).native })
    await updater.check()
    expect(updater.get().found).toBeNull()
    expect(updater.get().lastFailure).toBeNull()
    expect(updater.get().lastCheck).toBeGreaterThan(0)
  })

  it('sin repositorio, sin versiones, sin conexión, con límite o con algo raro: no rompe y dice por qué', async () => {
    const cases: [() => Promise<Response>, string][] = [
      [async () => json({ message: 'Not Found' }, 404), 'not-found'],
      [async () => json([]), 'none-published'],
      [async () => json([{ tag_name: 'v1.0.0', prerelease: false, assets: [{ name: 'otra.apk', browser_download_url: 'https://x/otra.apk' }] }]), 'none-published'],
      [async () => Promise.reject(new TypeError('Failed to fetch')), 'offline'],
      [async () => json({}, 403), 'rate'],
      [async () => json({}, 429), 'rate'],
      [async () => json({}, 500), 'other'],
      [async () => json({ no: 'es una lista' }), 'other'],
      [async () => new Response('<html>', { status: 200 }), 'other'],
    ]
    for (const [f, failure] of cases) {
      const { updater } = make({ fetch: f as unknown as typeof fetch })
      await updater.check()
      expect(updater.get().lastFailure, failure).toBe(failure)
      expect(updater.get().checking).toBe(false)
      expect(updater.get().found).toBeNull()
    }
  })

  it('si la lista no trae ninguna estable, pregunta también por la última estable', async () => {
    const calls: string[] = []
    const r = await fetchReleases((async (url: string) => {
      calls.push(url)
      return url.endsWith('/latest') ? json(release('v0.6.0', false)) : json([release('v0.7.0-beta.1')])
    }) as unknown as typeof fetch, 'https://api.github.com/repos/o/r/releases?per_page=100')
    expect(calls).toEqual(['https://api.github.com/repos/o/r/releases?per_page=100', 'https://api.github.com/repos/o/r/releases/latest'])
    expect('ok' in r && r.ok.map((x) => x.tag_name)).toEqual(['v0.7.0-beta.1', 'v0.6.0'])
  })

  it('las betas, solo con «Recibir versiones beta»; al quitarlo, la beta encontrada deja de ofrecerse', async () => {
    const { updater } = make({
      fetch: (async () => json([release('v0.8.0-beta.2'), release('v0.7.0', false)])) as unknown as typeof fetch,
      native: fakeNative({ versionName: '0.6.0' }).native,
    })
    await updater.check()
    expect(updater.get().found?.tag).toBe('v0.7.0')
    updater.setBeta(true)
    await updater.check()
    expect(updater.get().found?.tag).toBe('v0.8.0-beta.2')
    updater.setBeta(false)
    expect(updater.get().found).toBeNull()
  })

  it('solo betas publicadas y el canal estable: «no hay versiones», no «al día»', async () => {
    const { updater } = make({ fetch: (async (url: string) => (url.endsWith('/latest') ? json({}, 404) : json([release('v0.7.0-beta.1')]))) as unknown as typeof fetch })
    await updater.check()
    expect(updater.get().lastFailure).toBe('none-published')
    updater.setBeta(true)
    await updater.check()
    expect(updater.get().lastFailure).toBeNull()
    expect(updater.get().found?.tag).toBe('v0.7.0-beta.1')
  })

  it('baja, comprueba e instala; sin permiso, lo pide y se vuelve a pulsar', async () => {
    const { native, emit } = fakeNative({
      install: vi
        .fn()
        .mockResolvedValueOnce({ started: false, needsPermission: true })
        .mockResolvedValue({ started: true, needsPermission: false }),
    })
    const { updater } = make({ native })
    await updater.check()
    await updater.download()
    expect(native.download).toHaveBeenCalledWith({ url: 'https://github.com/x/0.7.0-beta.1.apk', sha256: SHA, versionName: '0.7.0-beta.1', size: 100 })
    expect(updater.get().phase).toEqual({ kind: 'ready', path: '/cache/update/x.apk' })
    await updater.install()
    expect(updater.get().phase.kind).toBe('permission')
    await updater.install()
    expect(updater.get().phase.kind).toBe('installing')
    // Cancelada en la ventana de Android: otra vez «Instalar».
    emit('installStatus', { status: 'aborted' })
    expect(updater.get().phase.kind).toBe('ready')
  })

  it('un APK con otra firma, otro SHA-256, otro paquete u otra versión no se instala: el plugin lo rechaza y se dice', async () => {
    for (const code of ['signature', 'digest', 'package', 'version'] as const) {
      const { native } = fakeNative({ download: async () => Promise.reject(Object.assign(new Error('x'), { code })) })
      const { updater } = make({ native })
      await updater.check()
      await updater.download()
      expect(updater.get().phase).toEqual({ kind: 'failed', problem: code })
      await updater.install()
      expect(native.install).not.toHaveBeenCalled()
    }
  })

  it('sin red a mitad de la bajada: «download», y se puede reintentar', async () => {
    const download = vi.fn().mockRejectedValueOnce(new Error('sin red')).mockResolvedValue({ path: '/cache/update/x.apk' })
    const { native } = fakeNative({ download })
    const { updater } = make({ native })
    await updater.check()
    await updater.download()
    expect(updater.get().phase).toEqual({ kind: 'failed', problem: 'download' })
    await updater.download()
    expect(updater.get().phase.kind).toBe('ready')
  })

  it('sin el SHA-256 de GitHub no se baja', async () => {
    const noDigest = release('v0.7.0')
    noDigest.assets![0].digest = null
    const { native } = fakeNative()
    const { updater } = make({ native, fetch: (async () => json([noDigest])) as unknown as typeof fetch })
    await updater.check()
    await updater.download()
    expect(native.download).not.toHaveBeenCalled()
    expect(updater.get().phase).toEqual({ kind: 'failed', problem: 'no-digest' })
  })

  it('recuerda sus ajustes y lo encontrado; lo ya instalado deja de ofrecerse', async () => {
    const storage = memoryStorage()
    const first = make({ storage })
    first.updater.setBeta(true)
    await first.updater.check()
    expect(JSON.parse(storage.m.get(STORAGE_KEY)!)).toMatchObject({ beta: true, found: { tag: 'v0.7.0' } })
    const again = make({ storage, native: fakeNative({ versionName: '0.7.0-beta.1' }).native })
    await again.updater.init()
    expect(again.updater.get().beta).toBe(true)
    expect(again.updater.get().found).toBeNull()
    // Lo guardado roto: los de serie, sin romper.
    const broken = make({ storage: memoryStorage({ [STORAGE_KEY]: '{roto' }) })
    expect(broken.updater.get()).toMatchObject({ beta: false, found: null, lastFailure: null })
  })

  it('tras instalar una estable, la instalada se llama como la estable, no como la beta de su APK', async () => {
    const storage = memoryStorage()
    const first = make({ storage, fetch: (async () => json([release('v0.7.0', false)])) as unknown as typeof fetch })
    await first.updater.check()
    await first.updater.download()
    await first.updater.install()
    const after = make({ storage, native: fakeNative({ versionName: '0.7.0-beta.1' }).native })
    await after.updater.init()
    expect(after.updater.get().installedLabel).toBe('0.7.0')
    const other = make({ storage, native: fakeNative({ versionName: '0.7.0-beta.4' }).native })
    await other.updater.init()
    expect(other.updater.get().installedLabel).toBe('0.7.0 beta 4')
  })

  it('si la ventana de Android no sale, «Instalar» se puede volver a pulsar', async () => {
    const { native } = fakeNative()
    const { updater } = make({ native })
    await updater.check()
    await updater.download()
    await updater.install()
    expect(updater.get().phase.kind).toBe('installing')
    await updater.install()
    expect(native.install).toHaveBeenCalledTimes(2)
  })
})
