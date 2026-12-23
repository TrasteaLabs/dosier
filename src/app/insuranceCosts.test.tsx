// @vitest-environment jsdom
/** El seguro en el historial (encargo 007, arreglo 1): su fila, su filtro y el paso a su bloque de la ficha. */
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Db } from '../core/db/types'
import { memoryFileStore } from '../core/files/memoryStore'
import { ServicesProvider } from '../core/services'
import { SnackbarProvider } from '../core/ui/Snackbar'
import { ConfirmProvider } from '../core/ui/Dialog'
import { addEvent } from '../modules/vehicles/events'
import { HistoryScreen } from '../modules/vehicles/HistoryScreen'
import { addInsurance } from '../modules/vehicles/insurance'
import { createVehicle } from '../modules/vehicles/repo'
import { VehicleDetailScreen } from '../modules/vehicles/VehicleDetailScreen'
import { createTestDb } from '../test/db'
import { appModules } from './registry'

let db: Db
let car: string
const scrolled: Element[] = []
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-23T12:00:00'))
  scrolled.length = 0
  Element.prototype.scrollIntoView = function () {
    scrolled.push(this)
  }
  db = await createTestDb()
  car = await createVehicle(db, { name: 'Coche' })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  delete (Element.prototype as Partial<Element>).scrollIntoView
})

const click = (el: HTMLElement) => act(() => el.click())

function open(path: string) {
  const router = createMemoryRouter(
    [
      { path: '/vehiculos/:id', element: <VehicleDetailScreen /> },
      { path: '/vehiculos/:id/historial', element: <HistoryScreen /> },
    ],
    { initialEntries: [path] },
  )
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
  return router
}

it('sin apuntes, la ficha lleva al historial, que enseña el seguro, y su fila vuelve a su bloque', async () => {
  await addInsurance(db, car, { insurer: 'Aseguradora de ejemplo', premiumCents: 3_500, paymentFrequency: 'monthly', startsOn: '2026-03-15', endsOn: '2027-03-15' })
  const router = open(`/vehiculos/${car}`)
  click(await screen.findByRole('link', { name: 'Ver todo' }))
  const list = await screen.findByRole('list', { name: 'Historial de 2026' })
  expect(screen.queryByText('Aún no hay nada apuntado')).toBeNull()
  expect(within(list).getByText(/15 mar · Aseguradora de ejemplo/)).toBeInTheDocument()
  expect(screen.getByText(/^Incluye 420,00\s€ de seguro$/)).toBeInTheDocument()
  expect(scrolled).toEqual([])
  click(within(list).getByRole('link'))
  const block = (await screen.findByRole('heading', { name: 'Seguro' })).closest('section')
  expect(scrolled).toEqual([block])
  // Al volver a la ficha con «atrás», se queda donde estaba.
  await act(() => router.navigate(`/vehiculos/${car}/historial`))
  await screen.findByRole('list', { name: 'Historial de 2026' })
  await act(() => router.navigate(-1))
  await screen.findByRole('heading', { name: 'Seguro' })
  expect(scrolled).toHaveLength(1)
})

it('un seguro sin cuota no cuenta: la pantalla sigue vacía y la ficha no lleva a ella', async () => {
  await addInsurance(db, car, { insurer: 'Aseguradora de ejemplo', endsOn: '2027-03-15' })
  const router = open(`/vehiculos/${car}`)
  await screen.findByRole('heading', { name: 'Seguro' })
  expect(screen.queryByRole('link', { name: 'Ver todo' })).toBeNull()
  await act(() => router.navigate(`/vehiculos/${car}/historial`))
  expect(await screen.findByText('Aún no hay nada apuntado')).toBeInTheDocument()
})

it('el filtro «Seguro» deja solo el seguro, y otro lo quita', async () => {
  await addEvent(db, car, { date: '2026-05-01', type: 'service', costCents: 10_000 })
  await addInsurance(db, car, { premiumCents: 42_000, startsOn: '2026-03-15' })
  open(`/vehiculos/${car}/historial`)
  const rows = async () => within(await screen.findByRole('list', { name: 'Historial de 2026' })).getAllByRole('link').map((l) => l.textContent)
  expect(await rows()).toEqual([expect.stringContaining('Revisión'), expect.stringContaining('Seguro')])
  click(screen.getByRole('button', { name: 'Seguro' }))
  expect(await rows()).toEqual([expect.stringContaining('Seguro')])
  click(screen.getByRole('button', { name: 'Revisión' }))
  expect(await rows()).toEqual([expect.stringContaining('Revisión')])
  // Lo que se apunta con el filtro «Seguro» puesto se ve al guardarlo.
  click(screen.getByRole('button', { name: 'Seguro' }))
  click(screen.getByRole('button', { name: 'Apuntar' }))
  const sheet = within(await screen.findByRole('dialog'))
  click(await sheet.findByText('Batería'))
  click(await sheet.findByText('Guardar'))
  await screen.findByText('Apuntado')
  await waitFor(async () => expect(await rows()).toHaveLength(3))
})
