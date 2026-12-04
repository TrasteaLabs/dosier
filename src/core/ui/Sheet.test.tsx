// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { Sheet } from './Sheet'
import { dragOffset, exitMs, sheetShouldClose } from './sheetDrag'

describe('las reglas de la hoja (cristal.md §3)', () => {
  it('se cierra pasado el 40 % de su alto o con un golpe de más de 0,11 px/ms', () => {
    expect(sheetShouldClose(150, 0, 400)).toBe(false)
    expect(sheetShouldClose(161, 0, 400)).toBe(true)
    expect(sheetShouldClose(20, 0.12, 400)).toBe(true)
    expect(sheetShouldClose(20, 0.1, 400)).toBe(false)
  })
  it('hacia abajo va 1:1 con el dedo; hacia arriba, una goma que nunca llega a su alto', () => {
    expect(dragOffset(80, 400)).toBe(80)
    expect(dragOffset(-100, 400)).toBeGreaterThan(-100)
    expect(dragOffset(-100000, 400)).toBeGreaterThan(-400)
  })
  it('sale a la velocidad del dedo, entre 150 ms y lo que tarda cerrarse', () => {
    expect(exitMs(300, 0, 350)).toBe(350)
    expect(exitMs(300, 10, 350)).toBe(150)
    expect(exitMs(300, 3, 350)).toBeCloseTo(225)
  })
})

afterEach(cleanup)

function Harness() {
  const [open, setOpen] = useState(false)
  return (
    <main>
      <button onClick={() => setOpen(true)}>Abrir</button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Elegir carpeta">
        <button>Salud</button>
      </Sheet>
    </main>
  )
}

describe('la hoja con teclado y lector de pantalla', () => {
  it('se abre con el foco dentro, se cierra con Esc y devuelve el foco', async () => {
    render(<Harness />)
    const opener = screen.getByText('Abrir')
    opener.focus()
    act(() => opener.click())
    const dialog = await screen.findByRole('dialog', { name: 'Elegir carpeta' })
    expect(dialog.contains(document.activeElement)).toBe(true)
    // Lo de detrás no se alcanza mientras está abierta.
    expect(opener.closest('[inert]')).not.toBeNull()
    fireEvent.keyDown(window, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(document.activeElement).toBe(opener))
  })

  it('tiene «Cerrar» con nombre y el asa no se anuncia dos veces', async () => {
    render(<Harness />)
    act(() => screen.getByText('Abrir').click())
    await screen.findByRole('dialog')
    expect(screen.getByRole('button', { name: 'Cerrar' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Bajar la hoja' })).toBeNull()
  })
})
