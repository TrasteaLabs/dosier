import { useEffect } from 'react'
import { useNavigate } from 'react-router'
import { App as CapApp } from '@capacitor/app'
import { useQueryClient } from '@tanstack/react-query'
import { nativeNotifier, onReminderTapped, remindersSupported } from '../notifications'
import { syncReminders } from '../reminders'
import { useServices } from '../services'

/** Espera tras un cambio antes de reprogramar (varios cambios seguidos, una sola vez). */
const DEBOUNCE_MS = 1500

/**
 * Mantiene los avisos del móvil al día: al abrir la app, al volver a ella y tras cada cambio de
 * datos. Al tocar un aviso, abre su pantalla. No pinta nada; en el navegador no hace nada.
 */
export function RemindersSync() {
  const { db, modules } = useServices()
  const client = useQueryClient()
  const navigate = useNavigate()

  useEffect(() => onReminderTapped((to) => navigate(to)), [navigate])

  useEffect(() => {
    if (!remindersSupported()) return
    let timer: ReturnType<typeof setTimeout> | undefined
    const sync = () => {
      clearTimeout(timer)
      timer = setTimeout(() => {
        syncReminders(db, modules, nativeNotifier).catch((e: unknown) => console.warn('No se pudieron programar los avisos', e))
      }, DEBOUNCE_MS)
    }
    sync()
    const resume = CapApp.addListener('resume', sync)
    const unsubscribe = client.getMutationCache().subscribe((event) => {
      if (event.type === 'updated' && event.mutation.state.status === 'success') sync()
    })
    return () => {
      clearTimeout(timer)
      unsubscribe()
      void resume.then((s) => s.remove())
    }
  }, [db, modules, client])

  return null
}
