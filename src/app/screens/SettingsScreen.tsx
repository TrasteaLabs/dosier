import { useEffect } from 'react'
import { formatDate, relativeDays } from '../../core/format'
import { useDbQuery, useServices } from '../../core/services'
import { getSetting } from '../../core/settings'
import { ListGroup, ListItem, SectionHeader } from '../../core/ui/components'
import { useScene } from '../../core/ui/scene'
import { Page, TopAppBar } from '../../core/ui/TopAppBar'
import { useToday } from '../../core/ui/today'
import { localDay } from '../../core/util'
import { LAST_BACKUP_KEY } from '../../core/backup'
import { remindersSummary, usePermission } from './RemindersSettingsScreen'
import { getReminderSettings } from '../../core/reminders'
import { appUpdater, useUpdate } from '../../core/update/useUpdate'
import { updateSummary } from './UpdatesScreen'
import { REPO_URL } from '../../core/update/releases'

export function SettingsScreen() {
  useScene({ work: true })
  const update = useUpdate()
  // Al abrir Ajustes se mira si hay versión nueva (como mucho una vez por hora; en el navegador, nada).
  useEffect(() => {
    void appUpdater().checkIfDue()
  }, [])
  const { modules } = useServices()
  const { data: lastBackup } = useDbQuery(['settings', LAST_BACKUP_KEY], ({ db }) => getSetting<string | null>(db, LAST_BACKUP_KEY, null))
  const { data: reminders } = useDbQuery(['settings', 'reminders'], ({ db }) => getReminderSettings(db))
  const [permission] = usePermission()
  const remindersOn = reminders?.enabled === true && permission !== 'denied' && permission !== 'prompt'
  const moduleSettings = modules.flatMap((m) => (m.settings ?? []).map((s) => ({ ...s, module: m.name })))
  const today = useToday()

  return (
    <>
      <TopAppBar title="Ajustes" large />
      <Page withNav>
        <section aria-labelledby="set-modules">
          <SectionHeader id="set-modules">Organización</SectionHeader>
          <ListGroup>
            <ListItem to="/ajustes/personas" leading="group" headline="Personas" supporting="De quién es cada cosa, vehículo o papel" chevron />
            {moduleSettings.map((s) => (
              <ListItem key={s.path} to={s.path} leading={s.icon} headline={s.label} supporting={s.description} chevron />
            ))}
          </ListGroup>
        </section>

        <section aria-labelledby="set-reminders">
          <SectionHeader id="set-reminders">Avisos</SectionHeader>
          <ListGroup>
            <ListItem
              to="/ajustes/avisos"
              leading={remindersOn ? 'notifications' : 'notifications_off'}
              headline="Avisos de vencimientos"
              supporting={remindersSummary(reminders, permission)}
              chevron
            />
          </ListGroup>
        </section>

        <section aria-labelledby="set-data">
          <SectionHeader id="set-data">Tus datos</SectionHeader>
          <ListGroup>
            <ListItem
              to="/ajustes/copia"
              leading="backup"
              leadingTone={lastBackup ? 'secondary' : 'warning'}
              headline="Copia de seguridad"
              supporting={
                lastBackup
                  ? `Última: ${formatDate(localDay(lastBackup))} (${relativeDays(localDay(lastBackup), today)})`
                  : 'Aún no has hecho ninguna'
              }
              chevron
            />
          </ListGroup>
        </section>

        <section aria-labelledby="set-about">
          <SectionHeader id="set-about">Acerca de</SectionHeader>
          <ListGroup>
            {update.enabled && (
              <ListItem
                to="/ajustes/actualizaciones"
                leading="system_update"
                leadingTone={update.found ? 'primary' : 'secondary'}
                headline="Actualizaciones"
                supporting={updateSummary(update)}
                chevron
              />
            )}
            <ListItem
              leading="verified_user"
              headline="Privado"
              supporting="Todo se guarda solo en este móvil. Internet, solo para buscar versiones nuevas de la app."
            />
            <ListItem leading="code" headline="Código abierto" supporting="Todo el código de la app, en GitHub" href={REPO_URL} />
            <ListItem leading="gavel" headline="Licencia" supporting="GPL-3.0: puedes usarla, estudiarla, cambiarla y compartirla" href={`${REPO_URL}/blob/main/LICENSE`} />
            <ListItem
              leading="menu_book"
              headline="Créditos"
              supporting="Letra Google Sans Flex e iconos Material Symbols, de Google; y las librerías de las que está hecha"
              href={`${REPO_URL}/blob/main/TERCEROS.md`}
            />
            <ListItem leading="info" headline="Dosier" supporting={`Versión ${__APP_VERSION__} · Trastea Labs`} />
          </ListGroup>
        </section>
      </Page>
    </>
  )
}
