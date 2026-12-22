import { useEffect } from 'react'
import { Link } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { getCover, type Attachment, type Owner } from '../attachments'
import { formatDayMonth } from '../format'
import { parseRef, refKey } from '../links'
import type { PendingEntry, RecentEntry } from '../modules/types'
import { describeRef } from './links'
import { useDbQuery } from '../services'
import { todayIso } from '../util'
import { Button, EmptyState, ListGroup, ListItem, SkeletonRows } from './components'
import { useScene } from './scene'
import { useSnackbar } from './Snackbar'
import { Icon, type IconName } from './symbols/Icon'
import { useSeen, useThumbnailUrl, type ThumbFile } from './thumbnails'
import { Page, TopAppBar } from './TopAppBar'

/**
 * Listas de fichas de varios módulos («Por completar», «Lo último») con la miniatura de su
 * foto si la tienen. Cada módulo da sus filas por los ganchos `pending` y `recent`.
 */

type Entry = (PendingEntry | RecentEntry) & { cover: Attachment | null }

/** Miniatura cuadrada de una ficha, o el icono de su categoría si no tiene foto. */
export function EntryThumb({ cover, icon, className = 'entry-thumb' }: { cover: ThumbFile | null | undefined; icon: IconName; className?: string }) {
  const [ref, seen] = useSeen<HTMLSpanElement>()
  const url = useThumbnailUrl(cover, seen)
  return (
    <span ref={ref} className={`${className}${url ? ' has-image' : ''}`} aria-hidden>
      {url ? <img src={url} alt="" decoding="async" /> : <Icon name={icon} size="l" />}
    </span>
  )
}

export function EntryList({ entries, label, trailing }: { entries: Entry[]; label: string; trailing?: (e: Entry) => React.ReactNode }) {
  return (
    <ListGroup label={label}>
      {entries.map((e) => (
        <ListItem
          key={e.key}
          to={e.to}
          leading={<EntryThumb cover={e.cover ?? e.thumb} icon={e.icon} className={e.cover ? undefined : 'entry-thumb entry-thumb--paper'} />}
          headline={e.title}
          supporting={e.subtitle}
          trailing={trailing?.(e)}
        />
      ))}
    </ListGroup>
  )
}

/** Lo «por completar» de todos los módulos, lo más antiguo primero. */
export function usePendingEntries() {
  return useDbQuery(['pending'], async ({ db, modules }) => {
    const all = (await Promise.all(modules.map((m) => (m.pending ? m.pending(db) : [])))).flat()
    all.sort((a, b) => a.since.localeCompare(b.since))
    return Promise.all(all.map(async (e) => ({ ...e, cover: await getCover(db, e.owner) })))
  })
}

/* Lo último abierto: se apunta en este dispositivo (no en la base de datos ni en la copia). */
const OPENED = 'dosier.abiertos'
const OPENED_MAX = 30

function readOpened(): { ref: string; at: string }[] {
  try {
    const v = JSON.parse(localStorage.getItem(OPENED) ?? '[]')
    return Array.isArray(v) ? v.filter((x) => typeof x?.ref === 'string' && typeof x?.at === 'string') : []
  } catch {
    return []
  }
}

export function rememberOpened(owner: Owner) {
  const ref = refKey(owner)
  const next = [{ ref, at: new Date().toISOString() }, ...readOpened().filter((x) => x.ref !== ref)].slice(0, OPENED_MAX)
  try {
    localStorage.setItem(OPENED, JSON.stringify(next))
  } catch {
    // Sin espacio: no pasa nada, es solo una ayuda.
  }
}

/** Apunta que se ha abierto esta ficha, para «Lo último» de Inicio. */
export function useRememberOpened(owner: Owner | null | undefined) {
  const key = owner ? refKey(owner) : null
  const client = useQueryClient()
  useEffect(() => {
    const ref = key ? parseRef(key) : null
    if (!ref) return
    rememberOpened(ref)
    // Al volver a Inicio, «Lo último» ya la trae la primera.
    void client.invalidateQueries({ queryKey: ['recent'] })
  }, [key, client])
}

/** Lo último dado de alta o abierto en todos los módulos, lo más reciente primero. */
export function useRecentEntries(limit: number) {
  return useDbQuery(['recent', limit], async ({ db, modules }) => {
    const added = (await Promise.all(modules.map((m) => (m.recent ? m.recent(db, limit) : [])))).flat()
    const opened = (
      await Promise.all(
        readOpened().slice(0, limit).map(async ({ ref, at }) => {
          const owner = parseRef(ref)
          const card = owner ? await describeRef(modules, db, owner) : null
          return card && owner ? { key: ref, ...card, owner, createdAt: at } : null
        }),
      )
    ).filter((e) => e !== null)
    const byKey = new Map<string, RecentEntry>()
    for (const e of [...opened, ...added].sort((a, b) => b.createdAt.localeCompare(a.createdAt))) {
      const k = refKey(e.owner)
      if (!byKey.has(k)) byKey.set(k, e)
    }
    return Promise.all([...byKey.values()].slice(0, limit).map(async (e) => ({ ...e, cover: await getCover(db, e.owner) })))
  })
}

/** Tarjeta de una ficha con su foto (o el icono de su categoría): la cuadrícula de Casa y «Lo último». */
export function ThingCard({ cover, icon, title, subtitle, to, muted }: { cover: Attachment | null | undefined; icon: IconName; title: string; subtitle?: string; to: string; muted?: boolean }) {
  return (
    <li>
      <Link to={to} className={`thing-card${muted ? ' thing-card--muted' : ''}`}>
        <EntryThumb cover={cover} icon={icon} className="thing-card__photo" />
        <span className="thing-card__title">{title}</span>
        {subtitle && <span className="thing-card__subtitle">{subtitle}</span>}
      </Link>
    </li>
  )
}

const sinceDay = (iso: string) => formatDayMonth(todayIso(new Date(iso)))

/** Pantalla «Por completar»: todo lo que el usuario dejó para luego. Sin contador ni avisos. */
export function PendingScreen() {
  useScene({})
  const { data } = usePendingEntries()
  return (
    <>
      <TopAppBar title="Por completar" back large />
      <Page>
        {!data && <SkeletonRows />}
        {data && !data.length && (
          <EmptyState icon="check" title="Nada por completar">
            Lo que guardes con «Completar luego» o solo con una foto aparecerá aquí.
          </EmptyState>
        )}
        {data && data.length > 0 && (
          <EntryList entries={data} label="Por completar" trailing={(e) => <span className="tnum">{sinceDay((e as PendingEntry).since)}</span>} />
        )}
      </Page>
    </>
  )
}

/**
 * En la ficha de algo «por completar»: desde cuándo y «Listo», bien visible. «Listo» la saca
 * de la lista (con «Deshacer»); editar la ficha no la toca.
 */
export function PendingBanner({ since, onDone, onUndo }: { since: string | null; onDone: () => Promise<void>; onUndo: (since: string) => Promise<void> }) {
  const snackbar = useSnackbar()
  if (!since) return null
  return (
    <div className="pending-banner" role="region" aria-label="Por completar">
      <span className="pending-banner__text">
        <span className="pending-banner__title">Por completar</span>
        <span className="pending-banner__since">Desde el {sinceDay(since)}. Añade lo que quieras y pulsa «Listo».</span>
      </span>
      <Button
        variant="tonal"
        icon="check"
        onClick={async () => {
          await onDone()
          snackbar('Hecho: ya no está por completar', { label: 'Deshacer', onClick: () => void onUndo(since) })
        }}
      >
        Listo
      </Button>
    </div>
  )
}
