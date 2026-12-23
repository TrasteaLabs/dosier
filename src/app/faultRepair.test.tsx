// @vitest-environment jsdom
/** De avería a reparación (encargo 007): la hoja llega rellena y no guarda relación entre los dos apuntes. */
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, expect, it } from 'vitest'
import type { Db } from '../core/db/types'
import { memoryFileStore } from '../core/files/memoryStore'
import { ServicesProvider } from '../core/services'
import { ConfirmProvider } from '../core/ui/Dialog'
import { SnackbarProvider } from '../core/ui/Snackbar'
import { addEvent, getEvent, listEvents } from '../modules/vehicles/events'
import { EventScreen } from '../modules/vehicles/EventScreen'
import { createVehicle } from '../modules/vehicles/repo'
import { createTestDb } from '../test/db'
import { appModules } from './registry'

let db: Db
let car: string
beforeEach(async () => {
  db = await createTestDb()
  car = await createVehicle(db, { name: 'Coche' })
})
afterEach(cleanup)

const click = (el: HTMLElement) => act(() => el.click())

function open(eventId: string) {
  const router = createMemoryRouter([{ path: '/vehiculos/:id/apunte/:eventId', element: <EventScreen /> }], {
    initialEntries: [`/vehiculos/${car}/apunte/${eventId}`],
  })
  render(
    <SnackbarProvider>
      <QueryClientProvider client={new QueryClient()}>
        <ServicesProvider services={{ db, files: memoryFileStore(), modules: appModules }}>
          <ConfirmProvider>
            <RouterProvider router={router} />
          </ConfirmProvider>
        </ServicesProvider>
      </QueryClientProvider>
    </SnackbarProvider>,
  )
}

it('de una avería resuelta se apunta la reparación, con lo que ya se sabe puesto', async () => {
  const id = await addEvent(db, car, { type: 'fault', date: '2026-11-02', title: 'Pierde aceite', km: 81_200, notes: 'Mancha en el garaje', resolvedOn: '2026-11-20' })
  const before = await getEvent(db, id)
  open(id)
  click(await screen.findByRole('button', { name: 'Apuntar la reparación' }))
  const sheet = within(await screen.findByRole('dialog', { name: 'Reparación' }))
  expect(sheet.getByLabelText('Fecha')).toHaveValue('2026-11-20')
  expect(sheet.getByLabelText('Qué se ha arreglado')).toHaveValue('Pierde aceite')
  expect(sheet.getByLabelText('Kilómetros')).toHaveValue('81200')
  expect(sheet.getByLabelText('Coste')).toHaveValue('')
  click(sheet.getByText('Guardar'))
  await screen.findByText('Reparación apuntada')
  const events = await listEvents(db, car)
  expect(events).toHaveLength(2)
  expect(events[0]).toMatchObject({ type: 'repair', date: '2026-11-20', title: 'Pierde aceite', km: 81_200, notes: null, resolvedOn: null })
  // La avería se queda como estaba.
  expect(await getEvent(db, id)).toEqual(before)
})

it('abierta, primero se resuelve', async () => {
  open(await addEvent(db, car, { type: 'fault', date: '2026-11-02', title: 'Pierde aceite' }))
  const resolve = await screen.findByRole('button', { name: 'Resuelta' })
  expect(screen.queryByRole('button', { name: 'Apuntar la reparación' })).toBeNull()
  click(resolve)
  await waitFor(() => expect(screen.getByRole('button', { name: 'Apuntar la reparación' })).toBeInTheDocument())
})
