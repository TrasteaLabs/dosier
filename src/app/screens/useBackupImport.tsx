import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { BackupError, createBackup, parseBackup, restoreBackup, summarizeBackup, type ParsedBackup } from '../../core/backup'
import { pickBackupFile, readSafetyCopy, saveSafetyCopy } from '../../core/backupIo'
import { countLabel, formatDate } from '../../core/format'
import { useServices } from '../../core/services'
import { Button } from '../../core/ui/components'
import { Dialog } from '../../core/ui/Dialog'
import { useSnackbar } from '../../core/ui/Snackbar'
import { Icon } from '../../core/ui/symbols/Icon'
import { backupModules } from '../modules'

/**
 * Importar una copia: elegirla, enseñar qué trae y, con el «sí», restaurarla. Lo usan Ajustes › Copia de seguridad
 * (`replace`: sustituye lo que haya) y la primera pantalla de la app sin datos (`bring`: la mudanza desde la app de
 * antes, encargo 004). Es el mismo código de restauración en los dos casos, y en los dos se guarda antes una copia
 * de lo que hay.
 */
export function useBackupImport(mode: 'replace' | 'bring', onDone?: () => void) {
  const { db, files } = useServices()
  const client = useQueryClient()
  const snackbar = useSnackbar()
  const [busy, setBusy] = useState(false)
  const [candidate, setCandidate] = useState<ParsedBackup | null>(null)

  async function choose() {
    try {
      const file = await pickBackupFile()
      if (file) setCandidate(parseBackup(file.bytes))
    } catch (e) {
      snackbar(e instanceof BackupError ? e.message : 'No se pudo leer el archivo')
    }
  }

  async function chooseSafety(name: string) {
    try {
      setCandidate(parseBackup(await readSafetyCopy(name)))
    } catch (e) {
      snackbar(e instanceof BackupError ? e.message : 'No se pudo leer la copia')
    }
  }

  async function doImport() {
    if (!candidate) return
    setBusy(true)
    try {
      // Antes de sustituir nada, se guarda lo que hay ahora.
      const { bytes } = await createBackup(db, files, backupModules, __APP_VERSION__)
      await saveSafetyCopy(bytes)
      await restoreBackup(db, files, backupModules, candidate)
      await client.invalidateQueries()
      snackbar(mode === 'bring' ? 'Copia traída. Ya está todo aquí.' : 'Copia importada. Lo anterior se ha guardado por si acaso.')
      onDone?.()
    } catch (e) {
      console.error(e)
      snackbar(e instanceof BackupError ? e.message : 'No se pudo importar. Tus datos no han cambiado.')
    } finally {
      setCandidate(null)
      setBusy(false)
    }
  }

  const summary = candidate ? summarizeBackup(candidate) : null
  const dialog = (
    <Dialog
      open={!!candidate}
      onClose={() => !busy && setCandidate(null)}
      title={mode === 'bring' ? '¿Traer esta copia?' : '¿Sustituir tus datos?'}
      actions={
        <>
          <Button variant="text" onClick={() => setCandidate(null)} disabled={busy}>
            Cancelar
          </Button>
          <Button className={mode === 'bring' ? undefined : 'btn--danger'} onClick={doImport} disabled={busy}>
            {busy ? (mode === 'bring' ? 'Trayendo…' : 'Importando…') : mode === 'bring' ? 'Traer' : 'Sustituir'}
          </Button>
        </>
      }
    >
      {summary && (
        <>
          <p>
            Copia del <strong>{formatDate(summary.createdAt.slice(0, 10))}</strong> con{' '}
            {[countLabel(summary.items, 'cosa', 'cosas'), countLabel(summary.documents, 'documento', 'documentos')].join(', ')} y{' '}
            {countLabel(summary.attachments, 'archivo adjunto', 'archivos adjuntos')}.
          </p>
          {mode === 'replace' && (
            <p className="warning-line">
              <Icon name="warning" size="s" /> Todo lo que hay ahora en la app se sustituirá por el contenido de la copia. Antes se guardará
              automáticamente una copia de lo actual.
            </p>
          )}
        </>
      )}
    </Dialog>
  )

  return { choose, chooseSafety, busy, dialog }
}
