// @vitest-environment jsdom
/** Cerrar no es perder (encargo 005): lo escrito en una hoja cerrada sin querer se recupera tal como estaba. */
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, expect, it, vi } from 'vitest'
import { ExtraSheet } from '../modules/inventory/ui/blocks'
import type { ExtraField } from '../modules/inventory/repo'
import { FieldSheet, type FieldValues } from '../core/ui/editSheets'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { whileRestoring } from '../core/backup'
import { memoryFileStore } from '../core/files/memoryStore'
import { ServicesProvider, useDbMutation } from '../core/services'
import { WebLinksSection } from '../core/ui/WebLinksSection'
import { addWebLink, listWebLinks, type WebLink } from '../core/webLinks'
import { createTestDb } from '../test/db'
import { SnackbarProvider } from '../core/ui/Snackbar'

afterEach(cleanup)
const click = (el: HTMLElement) => act(() => el.click())
const close = () => click(screen.getByRole('button', { name: 'Cerrar' }))

function Fields({ onSave }: { onSave: (v: FieldValues) => Promise<void> }) {
  const [open, setOpen] = useState(false)
  return (
    <SnackbarProvider>
      <button onClick={() => setOpen(true)}>Abrir</button>
      <FieldSheet open={open} onClose={() => setOpen(false)} title="Compra" fields={[{ key: 'store', label: 'Tienda' }]} initial={{ store: 'Una' }} onSave={onSave} />
    </SnackbarProvider>
  )
}

it('una hoja cerrada con algo escrito se recupera, y se guarda lo recuperado', async () => {
  const onSave = vi.fn(async () => {})
  render(<Fields onSave={onSave} />)
  click(screen.getByText('Abrir'))
  fireEvent.change(await screen.findByLabelText('Tienda'), { target: { value: 'Otra' } })
  close()
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  click(screen.getByText('Recuperar'))
  expect(await screen.findByLabelText('Tienda')).toHaveValue('Otra')
  click(screen.getByText('Guardar'))
  await waitFor(() => expect(onSave).toHaveBeenCalledWith({ store: 'Otra' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  // Abierta de nuevo a propósito, empieza por lo guardado.
  click(screen.getByText('Abrir'))
  expect(await screen.findByLabelText('Tienda')).toHaveValue('Una')
})

it('sin cambios se cierra y ya está', async () => {
  render(<Fields onSave={async () => {}} />)
  click(screen.getByText('Abrir'))
  await screen.findByLabelText('Tienda')
  close()
  expect(screen.queryByText('Recuperar')).toBeNull()
})

it('un dato propio con valor y sin nombre se señala, y la hoja no se cierra', async () => {
  const onSave = vi.fn(async (_: ExtraField[]) => {})
  const onClose = vi.fn()
  render(
    <SnackbarProvider>
      <ExtraSheet open onClose={onClose} initial={[]} suggestions={[]} onSave={onSave} />
    </SnackbarProvider>,
  )
  fireEvent.change(await screen.findByLabelText('Valor'), { target: { value: '71 L' } })
  click(screen.getByText('Guardar'))
  expect(await screen.findByText('Ponle un nombre')).toBeInTheDocument()
  expect(onSave).not.toHaveBeenCalled()
  expect(onClose).not.toHaveBeenCalled()
  fireEvent.change(screen.getByLabelText('Dato'), { target: { value: 'Capacidad' } })
  click(screen.getByText('Guardar'))
  await waitFor(() => expect(onSave).toHaveBeenCalledWith([{ label: 'Capacidad', value: '71 L' }]))
  await waitFor(() => expect(onClose).toHaveBeenCalled())
})

it('cerrada y abierta otra vez antes de «Recuperar», vuelve lo escrito', async () => {
  render(<Fields onSave={async () => {}} />)
  click(screen.getByText('Abrir'))
  fireEvent.change(await screen.findByLabelText('Tienda'), { target: { value: 'Otra' } })
  close()
  click(screen.getByText('Abrir'))
  expect(await screen.findByLabelText('Tienda')).toHaveValue('Una')
  click(screen.getByText('Recuperar'))
  expect(await screen.findByLabelText('Tienda')).toHaveValue('Otra')
})

async function withServices(ui: (links: WebLink[]) => React.ReactNode) {
  const db = await createTestDb()
  const owner = { module: 'home', type: 'item', id: 'tele' }
  await addWebLink(db, owner, { url: 'https://tienda.example/tele', title: 'Pedido' })
  const links = await listWebLinks(db, owner)
  render(
    <ServicesProvider services={{ db, files: memoryFileStore(), modules: [] }}>
      <SnackbarProvider>
        <QueryClientProvider client={new QueryClient()}>{ui(links)}</QueryClientProvider>
      </SnackbarProvider>
    </ServicesProvider>,
  )
  return { db, owner }
}

it('un enlace editado y recuperado cambia el que era, no crea otro', async () => {
  const { db, owner } = await withServices((links) => <WebLinksSection owner={{ module: 'home', type: 'item', id: 'tele' }} links={links} />)
  click(screen.getByRole('button', { name: 'Opciones de Pedido' }))
  fireEvent.change(await screen.findByLabelText('Título (opcional)'), { target: { value: 'Pedido de la tele' } })
  close()
  click(screen.getByText('Recuperar'))
  click(await screen.findByText('Guardar'))
  await waitFor(async () => expect((await listWebLinks(db, owner)).map((l) => l.title)).toEqual(['Pedido de la tele']))
})

it('mientras se importa una copia no se guarda nada más', async () => {
  const write = vi.fn(async () => {})
  const Save = () => {
    const save = useDbMutation(write)
    return <button onClick={() => save.mutate(undefined)}>Guardar</button>
  }
  await withServices(() => <Save />)
  let end = () => {}
  const importing = whileRestoring(() => new Promise<void>((r) => (end = r)))
  click(screen.getByText('Guardar'))
  expect(await screen.findByText('No se pudo guardar')).toBeInTheDocument()
  expect(write).not.toHaveBeenCalled()
  end()
  await importing
  click(screen.getByText('Guardar'))
  await waitFor(() => expect(write).toHaveBeenCalledTimes(1))
})
