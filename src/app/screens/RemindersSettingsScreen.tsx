import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { App as CapApp } from '@capacitor/app'
import { nativeNotifier, notifyPermission, remindersSupported, requestNotifyPermission, sendTestReminder, type NotifyPermission } from '../../core/notifications'
import { getReminderSettings, isReminderSoon, nextReminder, nextReminderText, REMINDER_OFFSETS, setReminderSettings, turnOnReminders, type ReminderSettings } from '../../core/reminders'
import { useDbMutation, useDbQuery } from '../../core/services'
import { Button, Chip, ListGroup, ListItem, SectionHeader, SkeletonRows, SwitchRow } from '../../core/ui/components'
import { useScene } from '../../core/ui/scene'
import { useSnackbar } from '../../core/ui/Snackbar'
import { Icon } from '../../core/ui/symbols/Icon'
import { Page, TopAppBar } from '../../core/ui/TopAppBar'
import { todayIso } from '../../core/util'
import './settings.css'

/** Cada cuánto se mira si ya salió el aviso que está al llegar. */
const LOOK_AGAIN_MS = 20_000

const OFFSET_LABEL: Record<number, string> = { 30: '30 días antes', 7: '7 días antes', 0: 'El mismo día' }

/** «30 y 7 días antes y el mismo día» */
export function offsetsText(offsets: number[]): string {
  const days = offsets.filter((o) => o > 0)
  const parts = days.length ? [`${days.join(' y ')} días antes`] : []
  if (offsets.includes(0)) parts.push('el mismo día')
  const s = parts.join(' y ')
  return s.charAt(0).toUpperCase() + s.slice(1)
}

export const remindersSummary = (s: ReminderSettings | undefined, permission?: NotifyPermission | null) =>
  !s?.enabled ? 'Apagados' : permission === 'denied' || permission === 'prompt' ? 'Encendidos, pero falta el permiso de Android' : `Encendidos · ${offsetsText(s.offsets)}`

/** El permiso de avisos de Android, mirado otra vez al volver a la app (se pudo cambiar en los ajustes del móvil). */
export function usePermission() {
  const [permission, setPermission] = useState<NotifyPermission | null>(null)
  const refresh = useCallback(() => {
    notifyPermission()
      .then(setPermission)
      .catch(() => setPermission('denied'))
  }, [])
  useEffect(() => {
    refresh()
    if (!remindersSupported()) return
    const sub = CapApp.addListener('resume', refresh)
    return () => void sub.then((s) => s.remove())
  }, [refresh])
  return [permission, setPermission] as const
}

/**
 * Ajustes › Avisos (encargo 003): apagados por defecto. El permiso de Android se pide al
 * encenderlos; si se niega, aquí se explica cómo darlo. Dentro, con cuánta antelación.
 */
export function RemindersSettingsScreen() {
  useScene({ work: true })
  const snackbar = useSnackbar()
  const navigate = useNavigate()
  const supported = remindersSupported()
  const [permission, setPermission] = usePermission()
  const [busy, setBusy] = useState(false)
  const { data: settings } = useDbQuery(['settings', 'reminders'], ({ db }) => getReminderSettings(db))
  const save = useDbMutation(({ db }, s: ReminderSettings) => setReminderSettings(db, s))
  const { data: next, refetch: lookAgain } = useDbQuery(['next-reminder'], async ({ db, modules }) => {
    const now = new Date()
    const r = await nextReminder(db, modules, nativeNotifier, now)
    return { reminder: r && { ...nextReminderText(r, now), to: r.to, soon: isReminderSoon(r, now) } }
  })
  // Al volver a la app puede haber salido ya.
  useEffect(() => {
    if (!remindersSupported()) return
    const sub = CapApp.addListener('resume', () => void lookAgain())
    return () => void sub.then((s) => s.remove())
  }, [lookAgain])
  // «Llega en un momento»: se mira hasta que salga, sin tener que salir de la pantalla.
  const soon = permission === 'granted' && !!next?.reminder?.soon
  useEffect(() => {
    if (!soon) return
    const timer = setInterval(() => void lookAgain(), LOOK_AGAIN_MS)
    return () => clearInterval(timer)
  }, [soon, lookAgain])
  const turnOn = useDbMutation(({ db }, s: ReminderSettings) => turnOnReminders(db, s, todayIso()))

  if (!settings)
    return (
      <>
        <TopAppBar title="Avisos" back />
        <Page>
          <SkeletonRows />
        </Page>
      </>
    )

  async function toggle(next: boolean) {
    if (!settings) return
    if (!next) {
      await save.mutateAsync({ ...settings, enabled: false })
      snackbar('Avisos apagados')
      return
    }
    setBusy(true)
    try {
      // Se pide aunque lo negara antes: Android vuelve a preguntar una vez más y, si ya no, contesta «no» sin diálogo.
      let p = await notifyPermission()
      if (p !== 'granted') p = await requestNotifyPermission()
      setPermission(p)
      if (p !== 'granted') return
      await turnOn.mutateAsync(settings)
      snackbar('Avisos encendidos')
    } finally {
      setBusy(false)
    }
  }

  async function onTest() {
    setBusy(true)
    try {
      if (await sendTestReminder()) snackbar('Aviso enviado')
      else setPermission(await notifyPermission())
    } catch {
      snackbar('No se pudo enviar el aviso')
    } finally {
      setBusy(false)
    }
  }

  function toggleOffset(o: number) {
    if (!settings) return
    const has = settings.offsets.includes(o)
    // Al menos una: para no avisar nunca, se apaga el interruptor.
    if (has && settings.offsets.length === 1) return
    const offsets = has ? settings.offsets.filter((x) => x !== o) : [...settings.offsets, o]
    void save.mutateAsync({ ...settings, offsets })
  }

  const denied = supported && permission === 'denied'
  // Sin permiso no hay avisos aunque estén guardados como encendidos (p. ej., tras restaurar una copia en otro móvil).
  const missing = supported && (permission === 'denied' || permission === 'prompt')
  const on = settings.enabled && !missing
  const status = on ? 'Hacia las 10 de la mañana' : settings.enabled && missing && !denied ? 'Enciéndelos para dar permiso a Android' : 'Apagados'

  return (
    <>
      <TopAppBar title="Avisos" back />
      <Page>
        <p className="section-note">
          El móvil te avisa, sin abrir la app, de lo que va a vencer: la ITV, el seguro, garantías, documentos y lo que toque de mantenimiento. Se
          programan en el propio móvil; no hace falta internet.
        </p>

        <SwitchRow
          label="Avisos de vencimientos"
          supporting={!supported ? 'En el navegador no hay avisos: funcionan en la app del móvil.' : status}
          checked={on}
          disabled={!supported || busy}
          onChange={toggle}
        />

        {denied && (
          <div className="notice notice--warning" role="status">
            <Icon name="notifications_off" size="l" />
            <p>
              Android no deja a Dosier mostrar avisos. Para darle permiso, abre los ajustes del móvil › Aplicaciones › Dosier › Notificaciones y activa
              «Permitir notificaciones». Después vuelve aquí y enciéndelos.
            </p>
          </div>
        )}

        {on && (
          <>
            <section aria-labelledby="rem-next">
              <SectionHeader id="rem-next">El próximo aviso</SectionHeader>
              {next?.reminder ? (
                <ListGroup label="El próximo aviso">
                  <ListItem leading="notifications" headline={next.reminder.title} supporting={next.reminder.text} onClick={() => navigate(next.reminder!.to)} />
                </ListGroup>
              ) : (
                next && <p className="section-note">No hay ninguno programado. Saldrá aquí cuando algo tenga su fecha cerca.</p>
              )}
              <Button variant="tonal" icon="notifications" className="align-start reminder-test" disabled={busy} onClick={onTest}>
                Enviar un aviso de prueba
              </Button>
            </section>

            <section aria-labelledby="rem-when">
              <SectionHeader id="rem-when">Con cuánta antelación</SectionHeader>
              <div className="chip-row chip-row--wrap" role="group" aria-label="Con cuánta antelación">
                {REMINDER_OFFSETS.map((o) => (
                  <Chip key={o} selected={settings.offsets.includes(o)} onClick={() => toggleOffset(o)}>
                    {OFFSET_LABEL[o]}
                  </Chip>
                ))}
              </div>
              <p className="section-note">Si el mismo día toca avisar de varias cosas, llega un solo aviso que las cuenta. Lo que vence por kilómetros sale en Inicio, sin aviso.</p>
            </section>

            <section aria-labelledby="rem-help">
              <SectionHeader id="rem-help">Si no llegan</SectionHeader>
              <p className="section-note">
                Algunos móviles paran las apps en segundo plano para ahorrar batería. En los ajustes del móvil, busca Dosier y deja activado el inicio
                automático y la batería sin restricciones.
              </p>
            </section>
          </>
        )}
      </Page>
    </>
  )
}
