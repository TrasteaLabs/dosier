// @vitest-environment jsdom
/** Cerrar no es perder (encargo 005): lo escrito en una hoja cerrada sin querer se recupera tal como estaba. */
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, expect, it, vi } from 'vitest'
import { ExtraSheet } from '../modules/inventory/ui/blocks'
import type { ExtraField } from '../modules/inventory/repo'
import { FieldSheet, type FieldValues } from '../core/ui/editSheets'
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
