import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { createBackup } from '../../core/backup'
import { backupFileName, listSafetyCopies, shareBackup } from '../../core/backupIo'
import { formatDate, relativeDays } from '../../core/format'
import { useDbQuery, useServices } from '../../core/services'
import { getSetting, setSetting } from '../../core/settings'
import { Button, Card, IconButton, ListGroup, ListItem, SectionHeader } from '../../core/ui/components'
import { useSnackbar } from '../../core/ui/Snackbar'
import { useScene } from '../../core/ui/scene'
import { Page, TopAppBar } from '../../core/ui/TopAppBar'
import { todayIso } from '../../core/util'
import { backupModules } from '../modules'
import { useBackupImport } from './useBackupImport'
import './settings.css'

export const LAST_BACKUP_KEY = 'backup.lastExport'

export function BackupScreen() {
  useScene({ work: true })
  const { db, files } = useServices()
  const client = useQueryClient()
  const snackbar = useSnackbar()
  const [exporting, setExporting] = useState(false)
  const importer = useBackupImport('replace')
  const busy = exporting || importer.busy
  const today = todayIso()

  const { data: lastBackup } = useDbQuery(['settings', LAST_BACKUP_KEY], ({ db }) => getSetting<string | null>(db, LAST_BACKUP_KEY, null))
  const { data: safety = [] } = useDbQuery(['backup', 'safety'], () => listSafetyCopies())

  async function doExport() {
    setExporting(true)
    try {
      const { bytes } = await createBackup(db, files, backupModules, __APP_VERSION__)
      await shareBackup(bytes, backupFileName())
      await setSetting(db, LAST_BACKUP_KEY, new Date().toISOString())
      await client.invalidateQueries()
      snackbar('Copia creada')
    } catch (e) {
      console.error(e)
      if (!String(e).toLowerCase().includes('cancel')) snackbar('No se pudo crear la copia')
    } finally {
      setExporting(false)
    }
  }

  return (
    <>
      <TopAppBar title="Copia de seguridad" back />
      <Page>
        <Card className="backup-intro">
          <p>
            Tus datos solo están en este móvil. Haz una copia de vez en cuando y guárdala fuera (por ejemplo, en Google
            Drive): si pierdes o cambias de móvil, la importas y está todo, documentos incluidos.
          </p>
          <p className={lastBackup ? 'muted' : 'text-warning'}>
            {lastBackup
              ? `Última copia: ${formatDate(lastBackup.slice(0, 10))} (${relativeDays(lastBackup.slice(0, 10), today)}).`
              : 'Todavía no has hecho ninguna copia.'}
          </p>
        </Card>

        <div className="stack-actions">
          <Button icon="share" onClick={doExport} disabled={busy}>
            {exporting ? 'Creando copia…' : 'Crear copia y guardarla'}
          </Button>
          <Button variant="tonal" icon="upload" onClick={importer.choose} disabled={busy}>
            Importar una copia
          </Button>
        </div>

        {safety.length > 0 && (
          <section aria-labelledby="safety-title">
            <SectionHeader id="safety-title">Copias automáticas</SectionHeader>
            <p className="section-note">Antes de cada importación se guarda aquí lo que había. Se conservan las tres últimas.</p>
            <ListGroup>
              {safety.map((s) => (
                <ListItem
                  key={s.name}
                  leading="history"
                  headline="Antes de importar"
                  supporting={s.date}
                  trailing={
                    <IconButton
                      icon="download"
                      label="Restaurar esta copia"
                      onClick={(e) => {
                        e.stopPropagation()
                        void importer.chooseSafety(s.name)
                      }}
                    />
                  }
                />
              ))}
            </ListGroup>
          </section>
        )}
      </Page>

      {importer.dialog}
    </>
  )
}
