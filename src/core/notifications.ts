import { Capacitor } from '@capacitor/core'
import { LocalNotifications } from '@capacitor/local-notifications'
import type { Notifier, PlannedReminder } from './reminders'

/**
 * Los avisos del móvil con `@capacitor/local-notifications`: se programan en el propio móvil
 * (sin internet) y sobreviven a un reinicio (el plugin los vuelve a poner al arrancar).
 * Alarmas no exactas: el permiso de alarmas exactas se quita del manifiesto y aquí no se pide.
 */

export const remindersSupported = () => Capacitor.isNativePlatform()

const CHANNEL = 'vencimientos'
let channelReady = false

/**
 * 'granted' · 'denied' (lo ha negado alguna vez) · 'prompt' (aún no se ha preguntado) · 'unsupported' (navegador).
 * Tras una primera negativa Android dice «prompt-with-rationale»: para el usuario ya es «no», y se explica.
 */
export type NotifyPermission = 'granted' | 'denied' | 'prompt' | 'unsupported'

export async function notifyPermission(): Promise<NotifyPermission> {
  if (!remindersSupported()) return 'unsupported'
  const { display } = await LocalNotifications.checkPermissions()
  return display === 'granted' ? 'granted' : display === 'prompt' ? 'prompt' : 'denied'
}

/** Pide el permiso de Android (solo al encender los avisos, nunca al abrir la app). */
export async function requestNotifyPermission(): Promise<NotifyPermission> {
  if (!remindersSupported()) return 'unsupported'
  const { display } = await LocalNotifications.requestPermissions()
  return display === 'granted' ? 'granted' : 'denied'
}

async function ensureChannel() {
  if (channelReady) return
  await LocalNotifications.createChannel({
    id: CHANNEL,
    name: 'Vencimientos',
    description: 'ITV, seguros, garantías, documentos y mantenimiento que van a vencer',
    importance: 3,
  })
  channelReady = true
}

export const nativeNotifier: Notifier = {
  async pendingIds() {
    if (!remindersSupported()) return []
    // Solo lo que aún no ha salido: getPending también devuelve lo ya entregado que sigue en la cortina.
    return (await LocalNotifications.getAll({ state: 'SCHEDULED' })).notifications.map((n) => n.id)
  },
  async cancel(ids) {
    if (!remindersSupported() || !ids.length) return
    await LocalNotifications.cancel({ notifications: ids.map((id) => ({ id })) })
  },
  async schedule(list: PlannedReminder[]) {
    if (!remindersSupported() || !list.length) return false
    // Sin permiso no se programa (Android los descartaría igual); Ajustes lo explica.
    if ((await notifyPermission()) !== 'granted') return false
    await ensureChannel()
    await LocalNotifications.schedule({
      notifications: list.map((r) => ({
        id: r.id,
        title: r.title,
        body: r.body,
        inboxList: r.lines.length > 1 ? r.lines : undefined,
        channelId: CHANNEL,
        autoCancel: true,
        isExactNotification: false,
        schedule: { at: r.at, allowWhileIdle: true },
        extra: { to: r.to },
      })),
    })
    return true
  },
}

/** El aviso de prueba, con un número que no es el de ningún día. */
const TEST_ID = 1

/**
 * Lanza un aviso ahora mismo por el mismo canal que los de verdad, para ver si el móvil los deja pasar.
 * Devuelve false si falta el permiso de Android.
 */
export async function sendTestReminder(): Promise<boolean> {
  if ((await notifyPermission()) !== 'granted') return false
  await ensureChannel()
  await LocalNotifications.schedule({
    notifications: [
      {
        id: TEST_ID,
        title: 'Aviso de prueba',
        body: 'Los avisos de Dosier llegan bien a este móvil',
        channelId: CHANNEL,
        autoCancel: true,
        // Sin esto Android abre «Alarmas y recordatorios» en vez de enseñarlo.
        isExactNotification: false,
        extra: { to: '/ajustes/avisos' },
      },
    ],
  })
  return true
}

/** Al tocar un aviso: la pantalla que abre. Devuelve cómo dejar de escuchar. */
export function onReminderTapped(open: (to: string) => void): () => void {
  if (!remindersSupported()) return () => undefined
  const sub = LocalNotifications.addListener('localNotificationActionPerformed', (a) => {
    const to = (a.notification.extra as { to?: unknown } | undefined)?.to
    if (typeof to === 'string' && to.startsWith('/')) open(to)
  })
  return () => void sub.then((s) => s.remove())
}
