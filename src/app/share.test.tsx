// @vitest-environment jsdom
/** Lo que entra en la app (encargo 005): lo compartido no se duplica, y la hoja «Añadir» no pierde nombres. */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useState } from 'react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, expect, it, vi } from 'vitest'
import { listAttachments } from '../core/attachments'
import type { Db } from '../core/db/types'
import { memoryFileStore } from '../core/files/memoryStore'
import type { FileStore } from '../core/files/types'
import { ServicesProvider } from '../core/services'
import { attachShared, clearPendingShare, failedText, getPendingShare, hasPendingShare, listenForShares, markShare, setPendingShare, type SharedPayload } from '../core/share'
import { AddProvider, useAdd } from '../core/ui/AddSheet'
import { SnackbarProvider } from '../core/ui/Snackbar'
import { listWebLinks } from '../core/webLinks'
import { vehiclesModule } from '../modules/vehicles/module'
import { createVehicle, listVehicles } from '../modules/vehicles/repo'
import { ShareScreen } from './screens/ShareScreen'
import { createTestDb } from '../test/db'

afterEach(cleanup)

const shared = (names: string[], over: Partial<SharedPayload> = {}): SharedPayload => ({
  files: names.map((name) => ({ path: `/cache/${name}`, name, mimeType: 'image/jpeg', size: 1 })),
  url: null,
  title: null,
  failed: 0,
  ...over,
})
const owner = { module: 'vehicles', type: 'vehicle', id: 'coche' }

it('si un archivo falla no entra ninguno, y reintentar no duplica', async () => {
  const db = await createTestDb()
  const files = memoryFileStore()
  let calls = 0
  const flaky: FileStore = { ...files, save: async (s, n) => (++calls === 2 ? Promise.reject(new Error('sin espacio')) : files.save(s, n)) }
  const payload = shared(['a.jpg', 'b.jpg', 'c.jpg'], { url: 'https://taller.example/f' })
  await expect(attachShared(db, flaky, owner, payload, null)).rejects.toThrow()
  expect(await listAttachments(db, owner)).toHaveLength(0)
  await attachShared(db, flaky, owner, payload, null)
  expect((await listAttachments(db, owner)).map((a) => a.fileName).sort()).toEqual(['a.jpg', 'b.jpg', 'c.jpg'])
  expect(await listWebLinks(db, owner)).toHaveLength(1)
})

it('dice cuántos no llegaron', () => {
  expect(failedText(shared(['a.jpg']))).toBeNull()
  expect(failedText(shared(['a.jpg'], { failed: 1 }))).toBe('No llegó 1 de los 2 archivos')
  expect(failedText(shared(['a.jpg'], { failed: 3 }))).toBe('No llegaron 3 de los 4 archivos')
  expect(failedText(shared([], { failed: 1 }))).toBe('El archivo no llegó')
  expect(failedText(shared([], { failed: 2 }))).toBe('No llegó ninguno de los 2 archivos')
})

it('desde la hoja se llega a «algo que ya tienes», y allí se le añade lo recibido', async () => {
  const db = await createTestDb()
  const id = await createVehicle(db, { name: 'Coche' })
  setPendingShare(shared(['factura.jpg']))
  const router = createMemoryRouter(
    [
      { path: '/compartido', element: <AddProvider><ShareScreen /></AddProvider> },
      { path: '*', element: <p>Ficha</p> },
    ],
    { initialEntries: ['/compartido'] },
  )
  render(
    <ServicesProvider services={{ db, files: memoryFileStore(), modules: [vehiclesModule] }}>
      <QueryClientProvider client={new QueryClient()}>
        <SnackbarProvider>
          <RouterProvider router={router} />
        </SnackbarProvider>
      </QueryClientProvider>
    </ServicesProvider>,
  )
  const sheet = await screen.findByRole('dialog')
  act(() => within(sheet).getByRole('button', { name: 'Añadirlo a algo que ya tienes' }).click())
  const search = screen.getByLabelText('Buscar la cosa, el vehículo o el documento')
  await waitFor(() => expect(search).toHaveFocus())
  fireEvent.change(search, { target: { value: 'coche' } })

  // Con prisa, dos toques: entra una sola vez.
  const coche = await screen.findByRole('button', { name: /Coche/ })
  fireEvent.click(coche)
  fireEvent.click(coche)
  await screen.findByText('Ficha')
  expect((await listAttachments(db, { module: 'vehicles', type: 'vehicle', id })).map((a) => a.fileName)).toEqual(['factura.jpg'])
  expect(hasPendingShare()).toBe(false)
})

function mount(db: Db, payload?: SharedPayload) {
  const Open = () => {
    const add = useAdd()
    const [p] = useState(payload)
    return <button onClick={() => add({ kind: 'vehicle', shared: p })}>Abrir</button>
  }
  const router = createMemoryRouter([
    { path: '/', element: <AddProvider><Open /></AddProvider> },
    { path: '*', element: <p>Ficha</p> },
  ])
  render(
    <ServicesProvider services={{ db, files: memoryFileStore(), modules: [vehiclesModule] }}>
      <QueryClientProvider client={new QueryClient()}>
        <SnackbarProvider>
          <RouterProvider router={router} />
        </SnackbarProvider>
      </QueryClientProvider>
    </ServicesProvider>,
  )
  act(() => screen.getByText('Abrir').click())
}

it('lo compartido propone el nombre de su archivo; cerrar sin tocar nada no ofrece «Recuperar»', async () => {
  const db = await createTestDb()
  mount(db, shared(['moto_de_marta.jpg']))
  expect(await screen.findByLabelText('Nombre')).toHaveValue('Moto de marta')
  act(() => screen.getByRole('button', { name: 'Cerrar' }).click())
  expect(screen.queryByText('Recuperar')).toBeNull()
  act(() => screen.getByText('Abrir').click())
  act(() => screen.getByRole('radio', { name: 'Moto' }).click())
  act(() => screen.getByRole('button', { name: 'Guardar' }).click())
  await waitFor(async () => expect(await listVehicles(db)).toHaveLength(1))
  const [v] = await listVehicles(db)
  expect(v.item.name).toBe('Moto de marta')
  expect(v.details.vehicleType).toBe('motorcycle')
})

it('el coche viene ya elegido', async () => {
  mount(await createTestDb())
  expect(await screen.findByRole('radio', { name: 'Coche' })).toHaveAttribute('aria-checked', 'true')
  expect(screen.getByLabelText('Nombre')).toHaveValue('')
})

it('un envío nuevo no pisa al anterior: guardado uno, le toca al otro, salvo que se dejara a propósito', async () => {
  const announce = vi.fn()
  listenForShares(announce, () => {})
  setPendingShare(shared(['a.jpg']))
  const a = getPendingShare()
  setPendingShare(shared(['b.jpg']))
  const b = getPendingShare()
  expect(b.files[0].name).toBe('b.jpg')
  clearPendingShare(b)
  expect(getPendingShare()).toBe(a)
  await waitFor(() => expect(announce).toHaveBeenCalledTimes(1))
  // Se ve y se sale sin guardarlo: ya no vuelve a salir solo.
  markShare(a, true)
  markShare(a, false)
  setPendingShare(shared(['c.jpg']))
  clearPendingShare(getPendingShare())
  await new Promise((r) => setTimeout(r, 200))
  expect(announce).toHaveBeenCalledTimes(1)
  clearPendingShare(a)
  expect(hasPendingShare()).toBe(false)
  await new Promise((r) => setTimeout(r, 150))
})

it('salir de uno sin guardarlo, o de uno que no traía nada, enseña el que esperaba', async () => {
  const announce = vi.fn()
  listenForShares(announce, () => {})
  setPendingShare(shared(['a.jpg']))
  setPendingShare(shared(['b.jpg']))
  const b = getPendingShare()
  markShare(b, true)
  markShare(b, false)
  await waitFor(() => expect(announce).toHaveBeenCalledTimes(1))
  const a = getPendingShare()
  expect(a.files[0].name).toBe('a.jpg')
  // Con el primero a la vista llega un texto sin enlace: se dice, y al salir vuelve el que esperaba.
  markShare(a, true)
  setPendingShare({ onlyText: true })
  const text = getPendingShare()
  expect(text.onlyText).toBe(true)
  markShare(a, false)
  markShare(text, true)
  markShare(text, false)
  await waitFor(() => expect(announce).toHaveBeenCalledTimes(2))
  expect(getPendingShare()).toBe(a)
  // Vistos y dejados los dos, no sale ninguno más.
  markShare(a, true)
  markShare(a, false)
  await new Promise((r) => setTimeout(r, 200))
  expect(announce).toHaveBeenCalledTimes(2)
  clearPendingShare(a)
  clearPendingShare(b)
})

it('lo escrito se recupera aunque antes se haya abierto otra vez «Añadir»', async () => {
  mount(await createTestDb())
  fireEvent.change(await screen.findByLabelText('Nombre'), { target: { value: 'Moto roja' } })
  act(() => screen.getByRole('button', { name: 'Cerrar' }).click())
  act(() => screen.getByText('Abrir').click())
  expect(screen.getByLabelText('Nombre')).toHaveValue('')
  act(() => screen.getByText('Recuperar').click())
  expect(screen.getByLabelText('Nombre')).toHaveValue('Moto roja')
})
