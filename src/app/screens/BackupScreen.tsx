import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { formatBytes } from '../../core/attachments'
import { LAST_BACKUP_KEY, writeBackup } from '../../core/backup'
import { backupFileName, deleteSafetyCopy, exportBackup, listSafetyCopies, type SafetyCopy } from '../../core/backupIo'
import { formatDate, relativeDays } from '../../core/format'
import { useDbMutation, useDbQuery, useServices } from '../../core/services'
import { getSetting, setSetting } from '../../core/settings'
import { Button, Card, IconButton, ListGroup, ListItem, SectionHeader } from '../../core/ui/components'
import { useConfirm } from '../../core/ui/Dialog'
import { useSnackbar } from '../../core/ui/Snackbar'
import { useScene } from '../../core/ui/scene'
import { Page, TopAppBar } from '../../core/ui/TopAppBar'
import { useToday } from '../../core/ui/today'
import { localDay } from '../../core/util'
import { backupModules } from '../modules'
import { backupErrorText, percent } from './backupText'
import { useBackupImport } from './useBackupImport'
import './settings.css'

export function BackupScreen() {
  useScene({ work: true })
  const { db, files } = useServices()
  const client = useQueryClient()
  const snackbar = useSnackbar()
  const confirm = useConfirm()
  /** En qué está la copia que se está haciendo (lo dice el botón), o null. */
  const [exporting, setExporting] = useState<string | null>(null)
  const importer = useBackupImport('replace')
  const busy = exporting !== null || importer.busy
  const today = useToday()

  const { data: lastBackup } = useDbQuery(['settings', LAST_BACKUP_KEY], ({ db }) => getSetting<string | null>(db, LAST_BACKUP_KEY, null))
  const { data: safety = [] } = useDbQuery(['backup', 'safety'], () => listSafetyCopies())

  async function doExport() {
    const verb = 'Creando copia…'
    setExporting(verb)
    try {
      // La fecha de la copia es la de sus datos: lo que se cambie mientras se elige dónde guardarla no va dentro.
      const now = new Date()
      const saved = await exportBackup(backupFileName(now), async (sink) => {
        await writeBackup(db, files, backupModules, __APP_VERSION__, sink, now, (done, total) => setExporting(percent(verb, done, total)))
        setExporting('Guardando la copia…')
      })
      if (!saved) {
        snackbar('No se ha guardado ninguna copia')
        return
      }
      await setSetting(db, LAST_BACKUP_KEY, now.toISOString())
      await client.invalidateQueries()
      snackbar('Copia guardada')
    } catch (e) {
      console.error(e)
      snackbar(backupErrorText(e, 'No se pudo guardar la copia'))
    } finally {
      setExporting(null)
    }
  }

  const removeSafety = useDbMutation((_, name: string) => deleteSafetyCopy(name), 'No se pudo borrar la copia')
  async function dropSafety(s: SafetyCopy) {
    if (!(await confirm({ title: '¿Borrar esta copia?', message: `La del ${s.date}. No se puede recuperar; lo que tienes ahora en la app no cambia.`, confirmLabel: 'Borrar', destructive: true }))) return
    await removeSafety.mutateAsync(s.name)
    snackbar('Copia borrada')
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
              ? `Última copia: ${formatDate(localDay(lastBackup))} (${relativeDays(localDay(lastBackup), today)}).`
              : 'Todavía no has hecho ninguna copia.'}
          </p>
        </Card>

        <div className="stack-actions">
          <Button icon="backup" onClick={doExport} disabled={busy}>
            {exporting ?? 'Crear copia y guardarla'}
          </Button>
          <Button variant="tonal" icon="upload" onClick={importer.choose} disabled={busy}>
            {importer.reading ? 'Leyendo la copia…' : 'Importar una copia'}
          </Button>
        </div>

        {safety.length > 0 && (
          <section aria-labelledby="safety-title">
            <SectionHeader id="safety-title">Copias automáticas</SectionHeader>
            <p className="section-note">Antes de cada importación se guarda aquí lo que había. Se conservan las tres últimas y ocupan sitio en el móvil.</p>
            <ListGroup>
              {safety.map((s) => (
                <ListItem
                  key={s.name}
                  leading="history"
                  headline="Antes de importar"
                  supporting={`${s.date} · ${formatBytes(s.size)}`}
                  trailing={
                    <>
                      <IconButton icon="download" label={`Restaurar la copia del ${s.date}`} disabled={busy} onClick={() => void importer.chooseSafety(s.name)} />
                      <IconButton icon="delete" label={`Borrar la copia del ${s.date}`} disabled={busy} onClick={() => void dropSafety(s)} />
                    </>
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
