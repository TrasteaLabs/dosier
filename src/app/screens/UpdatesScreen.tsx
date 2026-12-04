import { useEffect, useRef } from 'react'
import { Button, ProgressBar, SectionHeader, SwitchRow } from '../../core/ui/components'
import { Icon, type IconName } from '../../core/ui/symbols/Icon'
import { useScene } from '../../core/ui/scene'
import { Page, TopAppBar } from '../../core/ui/TopAppBar'
import { appUpdater, useUpdate } from '../../core/update/useUpdate'
import { buildLabel, releaseLabel, REPO_URL } from '../../core/update/releases'
import type { UpdateView } from '../../core/update/updater'
import './settings.css'

/**
 * Ajustes › Actualizaciones (encargo 004, decisión 0017): solo en la app de Android. Qué versión hay, si hay una
 * nueva, bajarla e instalarla, y recibir betas. Se pregunta a GitHub al abrir Ajustes y con «Buscar ahora».
 */
export function UpdatesScreen() {
  useScene({ work: true })
  const v = useUpdate()
  const card = updateCard(v)
  const u = appUpdater()
  useEffect(() => {
    void u.checkIfDue()
  }, [u])
  // El botón pulsado desaparece al cambiar de estado: el foco pasa al título para que el lector no se pierda.
  const title = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    if (document.activeElement === document.body || document.activeElement === null) title.current?.focus()
  }, [v.phase.kind])
  const p = v.phase
  const downloading = p.kind === 'downloading'

  return (
    <>
      <TopAppBar title="Actualizaciones" back large />
      <Page>
        {/* Mientras baja, la barra ya cuenta los bytes: el lector no los repite a cada bloque. */}
        <div className={`update-card${card.alert ? ' update-card--alert' : ''}`} role={card.alert ? 'alert' : 'status'} aria-live={downloading ? 'off' : undefined}>
          <Icon name={card.icon} size="l" />
          <div>
            <p className="update-card__title" ref={title} tabIndex={-1}>
              {card.title}
            </p>
            {card.text && <p className="update-card__text">{card.text}</p>}
          </div>
        </div>
        {p.kind === 'downloading' && p.total > 0 && <ProgressBar value={p.done / p.total} label="Bajando" />}

        <div className="stack-actions">
          {card.action === 'download' && (
            <Button icon="download" onClick={() => void u.download()}>
              Bajar e instalar{v.found?.apkSize ? ` · ${formatMb(v.found.apkSize)}` : ''}
            </Button>
          )}
          {card.action === 'install' && <Button onClick={() => void u.install()}>Instalar</Button>}
          {card.action === 'retry' && <Button onClick={() => void u.download()}>Volver a intentarlo</Button>}
          {card.action === 'back' && (
            <Button variant="tonal" onClick={() => u.reset()}>
              Entendido
            </Button>
          )}
          {card.action === 'check' && (
            // Mientras busca no se deshabilita: un botón deshabilitado suelta el foco.
            <Button variant="tonal" icon="search" aria-disabled={v.checking || undefined} onClick={() => void (v.checking ? null : u.check())}>
              {v.checking ? 'Buscando…' : 'Buscar ahora'}
            </Button>
          )}
        </div>
        <p className="section-note">Instalada: {v.installedLabel ?? buildLabel(__APP_VERSION__)}</p>

        {v.found?.notes && p.kind !== 'installing' && (
          <section aria-labelledby="upd-notes">
            <SectionHeader id="upd-notes">Novedades de la {releaseLabel(v.found)}</SectionHeader>
            <p className="update-notes">{v.found.notes}</p>
          </section>
        )}

        {v.enabled && (
          <section aria-labelledby="upd-options">
            <SectionHeader id="upd-options">Opciones</SectionHeader>
            <SwitchRow label="Recibir versiones beta" supporting="Antes que nadie; pueden traer fallos." checked={v.beta} onChange={(on) => u.setBeta(on)} />
          </section>
        )}

        <p className="section-note">
          Para esto, y solo para esto, Dosier usa internet: pregunta a GitHub por la lista pública de versiones y baja la nueva cuando tú lo pides. No
          envía nada de lo que guardas.{' '}
          <a href={`${REPO_URL}/releases`} target="_blank" rel="noreferrer noopener">
            Ver todas las versiones
          </a>
        </p>
      </Page>
    </>
  )
}

const formatMb = (bytes: number) => `${(bytes / 1_000_000).toLocaleString('es-ES', { maximumFractionDigits: 1 })} MB`

/** «hace un momento», «hace 3 h», «hace 2 días». */
export function sinceText(ms: number, now: number): string {
  const min = Math.max(0, Math.round((now - ms) / 60_000))
  if (min < 2) return 'hace un momento'
  if (min < 60) return `hace ${min} min`
  const h = Math.round(min / 60)
  if (h < 24) return `hace ${h} h`
  const d = Math.round(h / 24)
  return d === 1 ? 'hace 1 día' : `hace ${d} días`
}

interface Card {
  icon: IconName
  title: string
  text?: string
  alert?: boolean
  /** `retry` vuelve a bajarla; `back`, tras un fichero que no era el bueno, vuelve a la versión encontrada. */
  action?: 'download' | 'install' | 'retry' | 'back' | 'check'
}

/** Lo que dice la tarjeta en cada estado, con la causa si algo no va; también da la línea de la fila de Ajustes. */
export function updateCard(v: UpdateView, now = Date.now()): Card {
  const found = v.found
  const name = found ? releaseLabel(found) : ''
  const p = v.phase
  if (!v.enabled) return { icon: 'system_update', title: 'Solo en la app del móvil', text: 'En el navegador no hay actualizaciones.' }
  if (p.kind === 'downloading')
    return { icon: 'system_update', title: `Bajando la ${name}`, text: p.total > 0 ? `${formatMb(p.done)} de ${formatMb(p.total)}` : formatMb(p.done) }
  if (p.kind === 'ready')
    return {
      icon: 'system_update',
      title: `Lista para instalar: ${name}`,
      text: v.canInstall ? 'Tus datos no se tocan.' : 'Android te pedirá permitir que Dosier se actualice. Tus datos no se tocan.',
      action: 'install',
    }
  if (p.kind === 'permission')
    return { icon: 'system_update', title: 'Falta el permiso de Android', text: 'Activa «Permitir de esta fuente», vuelve y toca «Instalar».', alert: true, action: 'install' }
  if (p.kind === 'installing') return { icon: 'system_update', title: 'Confírmalo en la ventana de Android', action: 'install' }
  if (p.kind === 'failed') {
    if (p.problem === 'download') return { icon: 'cloud_off', title: 'No se ha podido bajar entera', text: 'Comprueba la conexión.', alert: true, action: 'retry' }
    if (p.problem === 'install') return { icon: 'error', title: 'Android no ha podido instalarla', alert: true, action: 'retry' }
    if (p.problem === 'no-digest') return { icon: 'error', title: 'GitHub no da cómo comprobarla', text: 'No se instala.', alert: true, action: 'back' }
    if (p.problem === 'version') return { icon: 'error', title: 'No era la versión anunciada', text: 'Borrada, sin instalar.', alert: true, action: 'back' }
    if (p.problem === 'signature')
      return { icon: 'error', title: 'No está firmada por Dosier', text: 'Borrada, sin instalar: no es de quien hace la app.', alert: true, action: 'back' }
    return { icon: 'error', title: 'El fichero no era el bueno', text: 'Borrado, sin instalar.', alert: true, action: 'back' }
  }
  if (v.checking) return { icon: 'system_update', title: 'Buscando…', action: 'check' }
  if (found) return { icon: 'system_update', title: found.prerelease ? `Hay una beta nueva: ${name}` : `Hay una versión nueva: ${name}`, action: 'download' }
  const when = v.lastCheck ? sinceText(v.lastCheck, now) : ''
  switch (v.lastFailure) {
    case 'offline':
      return { icon: 'cloud_off', title: 'Sin conexión', text: `No se ha podido llegar a GitHub. Último intento ${when}.`, action: 'check' }
    case 'not-found':
      return { icon: 'cloud_off', title: 'No se ha podido comprobar', text: `GitHub no encuentra el repositorio de Dosier: aún no está publicado. Último intento ${when}.`, action: 'check' }
    case 'none-published':
      return {
        icon: 'cloud_off',
        title: 'Aún no hay versiones publicadas',
        text: `${v.beta ? 'GitHub no tiene ninguna versión de Dosier' : 'GitHub no tiene ninguna versión estable de Dosier'}. Último intento ${when}.`,
        action: 'check',
      }
    case 'rate':
      return { icon: 'cloud_off', title: 'GitHub pide esperar', text: `Demasiadas consultas desde esta conexión; prueba más tarde. Último intento ${when}.`, action: 'check' }
    case 'other':
      return { icon: 'cloud_off', title: 'No se ha podido comprobar', text: `GitHub ha contestado algo que no se entiende. Último intento ${when}.`, action: 'check' }
  }
  if (v.lastCheck) return { icon: 'check_circle', title: 'Al día', text: `Comprobado ${when}.`, action: 'check' }
  return { icon: 'system_update', title: 'Sin comprobar', action: 'check' }
}

/** La segunda línea de «Actualizaciones» en Ajustes. */
export function updateSummary(v: UpdateView): string {
  if (!v.enabled) return 'Solo en la app del móvil'
  if (v.found) return `Hay una versión nueva: ${releaseLabel(v.found)}`
  if (v.checking) return 'Buscando…'
  if (v.lastFailure) return 'No se ha podido comprobar'
  return v.lastCheck ? `Al día · ${v.installedLabel ?? __APP_VERSION__}` : `Versión ${v.installedLabel ?? __APP_VERSION__}`
}
