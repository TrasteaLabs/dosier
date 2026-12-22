import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { formatDayMonth, formatToday, relativeDays } from '../../core/format'
import type { UpcomingEntry } from '../../core/modules/types'
import { collectUpcoming, dismissDue, isOverdue, undismissDue } from '../../core/reminders'
import { useDbMutation, useDbQuery } from '../../core/services'
import { useAdd } from '../../core/ui/AddSheet'
import { Button, EmptyState, ListGroup, ListItem, SectionHeader } from '../../core/ui/components'
import { Dialog } from '../../core/ui/Dialog'
import { EntryList, ThingCard, usePendingEntries, useRecentEntries } from '../../core/ui/entries'
import { Icon } from '../../core/ui/symbols/Icon'
import { Page, TopAppBar } from '../../core/ui/TopAppBar'
import { useScene } from '../../core/ui/scene'
import { useSnackbar } from '../../core/ui/Snackbar'
import { useToday } from '../../core/ui/today'
import { daysBetween } from '../../core/util'
import { ATTENTION_DAYS, dueLine, sortUpcoming } from '../home/hero'
import { backupReminder, backupState } from '../backupReminder'
import { isFreshInstall } from '../fresh'
import { useBackupImport } from './useBackupImport'
import './home.css'

/** Cuántas cosas por completar se enseñan en Inicio antes de «Ver todo». */
const PENDING_PREVIEW = 3
/** Cuántas cosas salen en «Lo último». */
const RECENT_MAX = 6

function useUpcoming() {
  const today = useToday()
  return useDbQuery(['upcoming', today], async ({ db, modules }) => sortUpcoming(await collectUpcoming(db, modules, today)))
}

/**
 * Inicio = tus cosas (encargo 002): el buscador, «Añadir», «Por completar» si tiene algo, la
 * línea discreta de lo que vence y lo último añadido o abierto, con su foto.
 */
export function HomeScreen() {
  useScene({})
  const add = useAdd()
  const today = useToday()
  const { data: pending } = usePendingEntries()
  const { data: recent } = useRecentEntries(RECENT_MAX)
  const { data: upcoming } = useUpcoming()
  const due = upcoming ? dueLine(upcoming, today) : null
  const empty = recent && !recent.length && pending && !pending.length
  const { data: fresh } = useDbQuery(['fresh-install'], ({ db }) => isFreshInstall(db))
  const { data: backup } = useDbQuery(['backup', 'state'], ({ db }) => backupState(db))
  const backupText = backup ? backupReminder(backup, today) : null
  const importer = useBackupImport('bring')

  return (
    <Page withNav>
      <div className="home-header">
        <Link to="/buscar" className="search-bar" aria-label="Buscar">
          <Icon name="search" size="l" />
          <span>Buscar cosas y papeles</span>
        </Link>
        <p className="home-date">{formatToday()}</p>
      </div>
      <h1 className="sr-only">Inicio</h1>

      <div className="home-add">
        <Button variant="filled" icon="add" onClick={() => add()}>
          Añadir
        </Button>
      </div>

      {due && (
        <ListGroup label="Lo que vence">
          <ListItem
            to="/vencimientos"
            leading="event"
            leadingTone={due.attention ? 'warning' : 'neutral'}
            headline={due.text}
            chevron
          />
        </ListGroup>
      )}

      {backupText && (
        <ListGroup label="Copia de seguridad">
          <ListItem to="/ajustes/copia" leading="backup" leadingTone="neutral" headline={backupText} supporting="Guarda una fuera del móvil" chevron />
        </ListGroup>
      )}

      {pending && pending.length > 0 && (
        <section aria-labelledby="pending-title">
          <SectionHeader
            id="pending-title"
            action={
              pending.length > PENDING_PREVIEW ? (
                <Link to="/por-completar" className="section-link">
                  Ver las {pending.length}
                </Link>
              ) : undefined
            }
          >
            Por completar
          </SectionHeader>
          <EntryList entries={pending.slice(0, PENDING_PREVIEW)} label="Por completar" />
        </section>
      )}

      {recent && recent.length > 0 && (
        <section aria-labelledby="recent-title">
          <SectionHeader id="recent-title">Lo último</SectionHeader>
          <ul className="thing-grid" aria-label="Lo último">
            {recent.map((e) => (
              <ThingCard key={e.key} cover={e.cover} icon={e.icon} title={e.title} subtitle={e.subtitle} to={e.to} />
            ))}
          </ul>
        </section>
      )}

      {empty && (
        <EmptyState icon="weekend" title="Aquí estarán tus cosas">
          Pulsa «Añadir» y haz una foto: la tele, la caldera, el coche o un papel. Los datos, cuando quieras.
        </EmptyState>
      )}

      {fresh && (
        // La mudanza (encargo 004): la app recién instalada ofrece traer la copia de la de antes.
        <section className="home-bring" aria-labelledby="bring-title">
          <h2 id="bring-title">¿Vienes de una versión anterior?</h2>
          <p>Haz una copia en la app de antes (Ajustes › Copia de seguridad) y tráela aquí: vuelve todo, documentos y fotos incluidos.</p>
          <Button variant="tonal" icon="upload" onClick={importer.choose} disabled={importer.busy}>
            {importer.reading ? 'Leyendo la copia…' : 'Traer una copia'}
          </Button>
        </section>
      )}
      {importer.dialog}
    </Page>
  )
}

/** «venció hace 3 días», «vence mañana», o a cuántos kilómetros. */
const dueText = (e: UpcomingEntry, today: string) => e.dueText ?? `${e.date < today ? 'venció' : 'vence'} ${relativeDays(e.date, today)}`

/** Todo lo que vence, de lo ya vencido a lo más lejano (se llega desde la línea de Inicio). Lo ya vencido se resuelve
 * aquí mismo: se pone la fecha nueva, o ya no hace falta. */
export function DueScreen() {
  useScene({})
  const today = useToday()
  const navigate = useNavigate()
  const snackbar = useSnackbar()
  const { data } = useUpcoming()
  const [open, setOpen] = useState<UpcomingEntry | null>(null)
  /** Lo último abierto: la hoja no se queda en blanco mientras se cierra. */
  const [shown, setShown] = useState<UpcomingEntry | null>(null)
  const dismiss = useDbMutation(({ db }, e: UpcomingEntry) => dismissDue(db, e))
  const undismiss = useDbMutation(({ db }, e: UpcomingEntry) => undismissDue(db, e))
  const close = () => setOpen(null)

  async function onDismiss(e: UpcomingEntry) {
    close()
    await dismiss.mutateAsync(e)
    snackbar(`«${e.title}» ya no sale en lo que vence`, { label: 'Deshacer', onClick: () => undismiss.mutate(e) })
  }
  return (
    <>
      <TopAppBar title="Lo que vence" back large />
      <Page>
        {data && !data.length && <EmptyState icon="event" title="Nada vence" />}
        {data && data.length > 0 && (
          <ListGroup label="Lo que vence">
            {data.map((e) => {
              const d = daysBetween(today, e.date)
              return (
                <ListItem
                  key={e.key}
                  {...(isOverdue(e, today)
                    ? {
                        onClick: () => {
                          setShown(e)
                          setOpen(e)
                        },
                      }
                    : { to: e.to })}
                  leading={e.icon}
                  leadingTone={d <= ATTENTION_DAYS ? 'warning' : 'secondary'}
                  headline={e.title}
                  supporting={`${e.kind} · ${dueText(e, today)}`}
                  trailing={e.dueText ? undefined : <span className="tnum">{formatDayMonth(e.date)}</span>}
                />
              )
            })}
          </ListGroup>
        )}
      </Page>

      <Dialog open={!!open} onClose={close} title={shown?.title ?? ''} sheet>
        {shown && (
          <>
            <p className="section-note">
              {shown.kind} · {dueText(shown, today)}
            </p>
            <ul className="sheet-list">
              {shown.renew && (
                <ListItem
                  leading="event_available"
                  leadingTone="primary"
                  headline={shown.renew.label}
                  onClick={() => {
                    close()
                    navigate(shown.renew!.to)
                  }}
                />
              )}
              <ListItem
                leading="check"
                headline="Ya no hace falta"
                supporting="Deja de salir aquí y en los avisos. Con una fecha nueva, vuelve."
                onClick={() => onDismiss(shown)}
              />
              <ListItem
                leading={shown.icon}
                headline="Abrir su ficha"
                onClick={() => {
                  close()
                  navigate(shown.to)
                }}
              />
            </ul>
          </>
        )}
      </Dialog>
    </>
  )
}

