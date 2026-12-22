import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { formatToday, relativeDays, shortDate } from '../../core/format'
import type { UpcomingEntry } from '../../core/modules/types'
import { remindersSupported } from '../../core/notifications'
import { collectUpcoming, dismissDue, getReminderSettings, isOverdue, undismissDue } from '../../core/reminders'
import { useDbMutation, useDbQuery } from '../../core/services'
import { useAdd } from '../../core/ui/AddSheet'
import { Button, EmptyState, ListGroup, ListItem, SectionHeader, SkeletonRows } from '../../core/ui/components'
import { Dialog } from '../../core/ui/Dialog'
import { EntryList, ThingCard, usePendingEntries, useRecentEntries } from '../../core/ui/entries'
import { Icon } from '../../core/ui/symbols/Icon'
import { Page, TopAppBar, useTitleFocus } from '../../core/ui/TopAppBar'
import { useScene } from '../../core/ui/scene'
import { useSnackbar } from '../../core/ui/Snackbar'
import { useToday } from '../../core/ui/today'
import { ATTENTION_DAYS, daysBetween } from '../../core/util'
import { dueGroups, dueLine, dueNames, dueWhen } from '../home/hero'
import { backupReminder, backupState } from '../backupReminder'
import { isFreshInstall } from '../fresh'
import { usePermission } from './RemindersSettingsScreen'
import { useBackupImport } from './useBackupImport'
import './home.css'

/** Cuántas cosas por completar se enseñan en Inicio antes de «Ver todo». */
const PENDING_PREVIEW = 3
/** Cuántas cosas salen en «Lo último». */
const RECENT_MAX = 6

function useUpcoming() {
  const today = useToday()
  return useDbQuery(['upcoming', today], ({ db, modules }) => collectUpcoming(db, modules, today))
}

/**
 * Inicio = tus cosas (encargo 002): el buscador, «Añadir», «Por completar» si tiene algo, la
 * línea discreta de lo que vence y lo último añadido o abierto, con su foto.
 */
export function HomeScreen() {
  useScene({})
  useTitleFocus()
  const add = useAdd()
  const today = useToday()
  const { data: pending } = usePendingEntries()
  const { data: recent } = useRecentEntries(RECENT_MAX)
  const { data: upcoming } = useUpcoming()
  const due = upcoming ? dueLine(upcoming, today) : null
  const withPhoto = recent?.filter((e) => e.cover) ?? []
  const withoutPhoto = recent?.filter((e) => !e.cover) ?? []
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
            supporting={due.more}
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

      {!recent && <SkeletonRows />}

      {recent && recent.length > 0 && (
        <section aria-labelledby="recent-title">
          <SectionHeader id="recent-title">Lo último</SectionHeader>
          {withPhoto.length > 0 && (
            <ul className="thing-grid home-photos" aria-label="Lo último, con foto">
              {withPhoto.map((e) => (
                <ThingCard key={e.key} cover={e.cover} icon={e.icon} title={e.title} subtitle={e.subtitle} to={e.to} />
              ))}
            </ul>
          )}
          {/* Un papel o algo sin foto no ocupa un cuadrado vacío: va en una fila. */}
          {withoutPhoto.length > 0 && <EntryList entries={withoutPhoto} label="Lo último, sin foto" />}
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
          <h2 id="bring-title">¿Tienes una copia de Dosier?</h2>
          <p>Tráela aquí y vuelve todo, documentos y fotos incluidos. Se hace en Ajustes › Copia de seguridad, por ejemplo en tu móvil de antes.</p>
          <Button variant="tonal" icon="upload" onClick={importer.choose} disabled={importer.busy}>
            {importer.reading ? 'Leyendo la copia…' : 'Traer una copia'}
          </Button>
        </section>
      )}
      {importer.dialog}
    </Page>
  )
}

/** «Coche · faltan 600 km», «Coche · venció el 3 dic». */
const dueSupporting = (e: UpcomingEntry, today: string) => [dueNames(e).of, dueWhen(e, today)].filter(Boolean).join(' · ')

/** Si el móvil no va a avisar de lo que vence (apagados, o sin el permiso de Android), se dice al final de la lista. */
function useRemindersOff() {
  const [permission] = usePermission()
  const { data } = useDbQuery(['settings', 'reminders'], ({ db }) => getReminderSettings(db))
  return remindersSupported() && !!data && !!permission && (!data.enabled || permission !== 'granted')
}

/** Todo lo que vence, de lo ya vencido a lo más lejano (se llega desde la línea de Inicio). Lo ya vencido se resuelve
 * aquí mismo: se pone la fecha nueva, o ya no hace falta. */
export function DueScreen() {
  useScene({})
  const add = useAdd()
  const today = useToday()
  const navigate = useNavigate()
  const snackbar = useSnackbar()
  const { data } = useUpcoming()
  const [open, setOpen] = useState<UpcomingEntry | null>(null)
  /** Lo último abierto: la hoja no se queda en blanco mientras se cierra. */
  const [shown, setShown] = useState<UpcomingEntry | null>(null)
  const dismiss = useDbMutation(({ db }, e: UpcomingEntry) => dismissDue(db, e))
  const undismiss = useDbMutation(({ db }, e: UpcomingEntry) => undismissDue(db, e))
  const remindersOff = useRemindersOff()
  const close = () => setOpen(null)

  async function onDismiss(e: UpcomingEntry) {
    close()
    await dismiss.mutateAsync(e)
    snackbar(`«${dueNames(e).what}» ya no sale en lo que vence`, { label: 'Deshacer', onClick: () => undismiss.mutate(e) })
  }
  return (
    <>
      <TopAppBar title="Lo que vence" back large />
      <Page>
        {!data && <SkeletonRows />}
        {data && !data.length && (
          <EmptyState
            icon="event"
            title="Nada vence"
            action={
              <Button variant="filled" icon="add" onClick={() => add()}>
                Añadir
              </Button>
            }
          />
        )}
        {data &&
          dueGroups(data, today).map((g) => (
            <section key={g.key} aria-labelledby={`due-${g.key}`}>
              <SectionHeader id={`due-${g.key}`}>{g.title}</SectionHeader>
              <ListGroup label={g.title}>
                {g.entries.map((e) => (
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
                    leadingTone={daysBetween(today, e.date) <= ATTENTION_DAYS ? 'warning' : 'secondary'}
                    headline={dueNames(e).what}
                    supporting={[dueNames(e).of, e.dueText ?? relativeDays(e.date, today)].filter(Boolean).join(' · ')}
                    trailing={e.dueText ? undefined : <span className="tnum">{shortDate(e.date, today)}</span>}
                  />
                ))}
              </ListGroup>
            </section>
          ))}
        {data && data.length > 0 && remindersOff && (
          <div className="due-reminders">
            <ListGroup label="Avisos del móvil">
              <ListItem to="/ajustes/avisos" leading="notifications_off" leadingTone="neutral" headline="Avisos apagados" trailing="Encender" chevron />
            </ListGroup>
          </div>
        )}
      </Page>

      <Dialog open={!!open} onClose={close} title={shown ? dueNames(shown).what : ''} sheet>
        {shown && (
          <>
            <p className="section-note">{dueSupporting(shown, today)}</p>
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

