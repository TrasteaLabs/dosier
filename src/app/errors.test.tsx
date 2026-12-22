// @vitest-environment jsdom
/** Los errores se ven (encargo 005): una lectura que falla y una escritura que falla, también con una hoja abierta. */
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { queryOptions } from './queryClient'
import { ErrorScreen } from './screens/ErrorScreen'
import { ServicesProvider, useDbMutation, useDbQuery, type Services } from '../core/services'
import { Dialog } from '../core/ui/Dialog'
import { Sheet } from '../core/ui/Sheet'
import { SnackbarProvider } from '../core/ui/Snackbar'

const services = { db: {}, files: {}, modules: [] } as unknown as Services

function mount(element: React.ReactNode) {
  const client = new QueryClient({ defaultOptions: queryOptions })
  const router = createMemoryRouter([{ path: '/', element, errorElement: <ErrorScreen /> }])
  return render(
    <ServicesProvider services={services}>
      <QueryClientProvider client={client}>
        <SnackbarProvider>
          <RouterProvider router={router} />
        </SnackbarProvider>
      </QueryClientProvider>
    </ServicesProvider>,
  )
}

beforeEach(() => void vi.spyOn(console, 'error').mockImplementation(() => {}))
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('una lectura que falla', () => {
  it('enseña la pantalla de error, no la de «ya no existe»', async () => {
    const Card = () => {
      const { data, isLoading } = useDbQuery(['roto'], () => Promise.reject(new Error('disco')))
      return isLoading ? null : <p>{data ? 'Ficha' : 'Ya no existe'}</p>
    }
    mount(<Card />)
    expect(await screen.findByText('Esta pantalla no ha podido abrirse')).toBeInTheDocument()
    expect(screen.queryByText('Ya no existe')).toBeNull()
  })
})

describe('una escritura que falla', () => {
  const Save = ({ failed }: { failed?: null }) => {
    const save = useDbMutation(() => Promise.reject(new Error('disco')), failed)
    return <button onClick={() => save.mutate(undefined)}>Guardar</button>
  }

  it('avisa, y el aviso queda al alcance con la hoja abierta', async () => {
    mount(
      <Sheet open onClose={() => {}} title="Hoja">
        <Save />
      </Sheet>,
    )
    act(() => screen.getByText('Guardar').click())
    const notice = await screen.findByText('No se pudo guardar')
    expect(notice.closest('[inert]')).toBeNull()
    expect(screen.getByRole('dialog', { name: 'Hoja' })).toBeInTheDocument()
  })

  it('y con un diálogo', async () => {
    mount(
      <Dialog open onClose={() => {}} title="Diálogo">
        <Save />
      </Dialog>,
    )
    act(() => screen.getByText('Guardar').click())
    expect((await screen.findByText('No se pudo guardar')).closest('[inert]')).toBeNull()
  })

  it('calla si quien la llama da su propio aviso', async () => {
    mount(<Save failed={null} />)
    act(() => screen.getByText('Guardar').click())
    await waitFor(() => expect(console.error).toHaveBeenCalled())
    expect(screen.queryByText('No se pudo guardar')).toBeNull()
  })
})
