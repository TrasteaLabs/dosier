import { useEffect, useRef, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { openBackup, restoreBackup, summarizeBackup, whileRestoring, writeBackup, type ParsedBackup } from '../../core/backup'
import { pickBackupFile, readSafetyCopy, saveSafetyCopy, trimSafetyCopies } from '../../core/backupIo'
import { countLabel, formatDate } from '../../core/format'
import { useServices } from '../../core/services'
import { Button } from '../../core/ui/components'
import { Dialog } from '../../core/ui/Dialog'
import { useSnackbar } from '../../core/ui/Snackbar'
import { Icon } from '../../core/ui/symbols/Icon'
import { localDay } from '../../core/util'
import { backupModules } from '../modules'
import { backupErrorText, percent } from './backupText'

interface Candidate {
  backup: ParsedBackup
  /** Viene de fuera de la app (no es una de las copias internas). */
  external: boolean
  /** Suelta el archivo que se estaba leyendo. */
  done: () => Promise<void>
}

/**
 * Importar una copia: elegirla, enseñar qué trae y, con el «sí», restaurarla. Lo usan Ajustes › Copia de seguridad
 * (`replace`: sustituye lo que haya) y la primera pantalla de la app sin datos (`bring`: la mudanza desde la app de
 * antes, encargo 004). Es el mismo código de restauración en los dos casos, y en los dos se guarda antes una copia
 * de lo que hay. `reading` es mientras se lee la elegida, para que la pantalla lo diga.
 */
export function useBackupImport(mode: 'replace' | 'bring', onDone?: () => void) {
  const { db, files } = useServices()
  const client = useQueryClient()
  const snackbar = useSnackbar()
  const [reading, setReading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [step, setStep] = useState('')
  const [candidate, setCandidate] = useState<Candidate | null>(null)

  // Si se sale de la pantalla con una copia abierta, su archivo no se queda ocupando sitio.
  const current = useRef<Candidate | null>(null)
  const running = useRef(false)
  useEffect(
    () => () => {
      if (!running.current) void current.current?.done()
    },
    [],
  )
  const show = (c: Candidate | null) => {
    current.current = c
    setCandidate(c)
  }
  const discard = () => {
    if (busy) return
    void candidate?.done()
    show(null)
  }

  async function read(open: () => Promise<Omit<Candidate, 'backup'> & { source: Parameters<typeof openBackup>[0] } | null>, failed: string) {
    let picked: Awaited<ReturnType<typeof open>> = null
    try {
      picked = await open()
      if (picked) show({ external: picked.external, done: picked.done, backup: await openBackup(picked.source) })
    } catch (e) {
      console.error(e)
      void picked?.done()
      snackbar(backupErrorText(e, failed))
    } finally {
      setReading(false)
    }
  }

  const choose = () =>
    read(async () => {
      const f = await pickBackupFile(() => setReading(true))
      return f && { ...f, external: true }
    }, 'No se pudo leer el archivo')

  const chooseSafety = (name: string) =>
    read(async () => {
      setReading(true)
      return { source: await readSafetyCopy(name), external: false, done: async () => {} }
    }, 'No se pudo leer la copia')

  // Una mutación, como cualquier cambio de datos: así los avisos se reprograman con los de la copia (RemindersSync).
  const restore = useMutation({
    mutationFn: (c: Candidate) =>
      whileRestoring(async () => {
        // Antes de sustituir nada, se guarda lo que hay ahora.
        setStep('Guardando lo de ahora…')
        await saveSafetyCopy((sink) => writeBackup(db, files, backupModules, __APP_VERSION__, sink))
        const verb = mode === 'bring' ? 'Trayendo…' : 'Importando…'
        setStep(verb)
        await restoreBackup(db, files, backupModules, c.backup, {
          external: c.external,
          onProgress: (done, total) => setStep(percent(verb, done, total)),
        })
      }),
  })

  async function doImport() {
    if (!candidate) return
    setBusy(true)
    running.current = true
    try {
      await restore.mutateAsync(candidate)
      snackbar(mode === 'bring' ? 'Copia traída. Ya está todo aquí.' : 'Copia importada. Lo anterior se ha guardado por si acaso.')
      onDone?.()
    } catch (e) {
      console.error(e)
      snackbar(backupErrorText(e, 'No se pudo importar. Tus datos no han cambiado.'))
    } finally {
      await candidate.done()
      await trimSafetyCopies()
      running.current = false
      show(null)
      setBusy(false)
      await client.invalidateQueries()
    }
  }

  const summary = candidate ? summarizeBackup(candidate.backup) : null
  const dialog = (
    <Dialog
      open={!!candidate}
      onClose={discard}
      title={mode === 'bring' ? '¿Traer esta copia?' : '¿Sustituir tus datos?'}
      actions={
        <>
          <Button variant="text" onClick={discard} disabled={busy}>
            Cancelar
          </Button>
          <Button className={mode === 'bring' ? undefined : 'btn--danger'} onClick={doImport} disabled={busy}>
            {busy ? step : mode === 'bring' ? 'Traer' : 'Sustituir'}
          </Button>
        </>
      }
    >
      {summary && (
        <>
          <p>
            Copia del <strong>{formatDate(localDay(summary.createdAt))}</strong> con{' '}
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

  return { choose, chooseSafety, busy: busy || reading, reading, dialog }
}
