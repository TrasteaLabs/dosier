import { beforeEach, expect, it, vi } from 'vitest'

const plugin = vi.hoisted(() => ({
  checkPermissions: vi.fn(async () => ({ display: 'granted' })),
  createChannel: vi.fn(async () => undefined),
  schedule: vi.fn(async (_: { notifications: { id: number; channelId?: string; isExactNotification?: boolean }[] }) => ({ notifications: [] })),
}))
vi.mock('@capacitor/local-notifications', () => ({ LocalNotifications: plugin }))
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => true } }))

import { nativeNotifier, sendTestReminder } from './notifications'

beforeEach(() => {
  plugin.schedule.mockClear()
})

it('ningún aviso pide alarmas exactas (Android abriría sus ajustes), y el de prueba va por el mismo canal', async () => {
  expect(await nativeNotifier.schedule([{ id: 20270101, at: new Date(2027, 0, 1, 10), title: 'ITV · Coche', body: '', lines: [], items: [], to: '/' }])).toBe(true)
  expect(await sendTestReminder()).toBe(true)
  const [real, test] = plugin.schedule.mock.calls.map(([c]) => c.notifications[0])
  expect([real.isExactNotification, test.isExactNotification]).toEqual([false, false])
  expect(test.channelId).toBe(real.channelId)
})

it('sin permiso, el de prueba no se envía', async () => {
  plugin.checkPermissions.mockResolvedValueOnce({ display: 'denied' })
  expect(await sendTestReminder()).toBe(false)
  expect(plugin.schedule).not.toHaveBeenCalled()
})
