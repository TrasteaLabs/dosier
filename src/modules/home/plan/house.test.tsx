// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { HouseBody } from './HouseScreen'
import { PlanStage } from './PlanStage'
import { SAMPLE, shape } from './samples'
import type { CreateHouseView, HouseView, HouseViewOptions } from './stage3d'
import type { Plan } from './types'
import { handedToPlan, loadPlanPrefs, namer } from './view'

/** Quien pinta, de mentira: apunta lo que le piden. */
function fake() {
  const calls = { models: 0, disposed: 0, picked: [] as string[][], sides: [] as number[][], options: null as HouseViewOptions | null }
  const create: CreateHouseView = (_, options) => {
    calls.options = options
    const view: HouseView = {
      setModel: () => void calls.models++,
      setColors: () => {},
      setPicked: (ids) => void calls.picked.push(ids),
      setCamera: () => {},
      setSides: (sides, ms) => void calls.sides.push([sides, ms]),
      dispose: () => void calls.disposed++,
    }
    return view
  }
  return { calls, load: vi.fn(async () => create) }
}

function open(plan: Plan, load: () => Promise<CreateHouseView>) {
  const data = { plan, locations: [], counts: new Map<string | null, number>(), previous: null, nameOf: namer([]) }
  const router = createMemoryRouter(
    [
      { path: '/hogar/plano', element: <p>El plano</p> },
      { path: '/hogar/plano/3d', element: <HouseBody data={data} load={load} /> },
    ],
    { initialEntries: ['/', '/hogar/plano', { pathname: '/hogar/plano/3d', state: { fromPlan: true } }] },
  )
  return { router, ...render(<RouterProvider router={router} />) }
}

beforeEach(() => {
  localStorage.clear()
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(360)
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(420)
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
})
const ready = async () => {
  await waitFor(() => expect(screen.getByRole('button', { name: 'Centrar' })).toBeEnabled())
  // El botón se enciende al pintar; la casa y la cámara se ponen justo después, en los efectos.
  await act(async () => {})
}

describe('la maqueta en su pantalla', () => {
  it('dice qué se ve, lo lista y recuerda «Toda la casa»', async () => {
    const { calls, load } = fake()
    open(SAMPLE, load)
    await ready()
    expect(screen.getByRole('img', { name: /Planta baja, con 5 estancias/ })).toBeInTheDocument()
    expect(screen.queryByText('Primera planta', { selector: 'h2 *, h2' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Toda la casa/ }))
    expect(screen.getByRole('img', { name: /Primera planta, con 2 estancias; Planta baja, con 5/ })).toBeInTheDocument()
    expect(loadPlanPrefs()).toMatchObject({ level: 0, whole: true })
    // El mismo lienzo para todas las plantas.
    expect([load.mock.calls.length, calls.models, calls.disposed]).toEqual([1, 2, 0])
    expect(screen.getByRole('button', { name: /Falta una estancia por colocar/ })).toBeInTheDocument()
  })

  it('volver a tocar la planta que ya se ve no borra la leyenda de los números', async () => {
    const { load } = fake()
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(120)
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(120)
    const { container } = open(SAMPLE, load)
    await ready()
    const legend = () => container.querySelectorAll('.plan-row__name .plan-number').length
    await waitFor(() => expect(legend()).toBeGreaterThan(0))
    const before = legend()
    fireEvent.click(screen.getByRole('button', { name: 'Planta baja' }))
    expect(legend()).toBe(before)
  })

  it('al abrir, las paredes ya están en su sitio; no se ven bajar', async () => {
    const { calls, load } = fake()
    open(SAMPLE, load)
    await ready()
    expect(calls.sides[0][0]).not.toBe(0)
    expect(calls.sides[0][1]).toBe(0)
  })

  it('una estancia abre sus medidas con su origen, y de ahí al plano', async () => {
    const { calls, load } = fake()
    const { router } = open(SAMPLE, load)
    await ready()
    fireEvent.click(screen.getByRole('button', { name: /Comedor/ }))
    const sheet = await screen.findByRole('dialog', { name: 'Comedor' })
    for (const text of ['Ancho, tramo 1', 'Fondo, tramo 2', 'Altura, tramo 1', 'con metro', 'a ojo', 'de costumbre']) expect(sheet).toHaveTextContent(text)
    expect(calls.picked.at(-1)).toEqual(['Comedor', 'Comedor2'])
    fireEvent.click(screen.getByRole('button', { name: 'Ver en el plano' }))
    await screen.findByText('El plano')
    expect(handedToPlan()).toBe('Comedor')
    // Es el plano del que se vino, no otro encima.
    expect(router.state.historyAction).toBe('POP')
    expect(calls.disposed).toBe(1)
  })

  it('tocar la maqueta abre la hoja con el clic, no al levantar el dedo; arrastrar no la abre', async () => {
    const { load } = fake()
    open(SAMPLE, load)
    await ready()
    tapInTwo(screen.getByRole('img', { name: /Maqueta/ }), { clientX: 180, clientY: 210 }, () => screen.queryByRole('dialog') !== null)
  })

  it('salir a mitad de carga no deja nada encendido', async () => {
    const { calls, load } = fake()
    let arrive = () => {}
    const late = () => new Promise<CreateHouseView>((ok) => (arrive = () => void load().then(ok)))
    const { router } = open(SAMPLE, late)
    await act(() => router.navigate(-1))
    await act(async () => arrive())
    expect(calls.options).toBeNull()
  })

  it('si no hay 3D, lo dice, deja la lista y vuelve al plano', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    open(SAMPLE, async () => () => {
      throw new Error('sin WebGL')
    })
    await screen.findByText('Este móvil no puede enseñar el 3D')
    expect(screen.getByRole('button', { name: /Aseo/ })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Volver al plano' }))
    await screen.findByText('El plano')
  })

  it('si el sistema se lleva el dibujo, espera a que vuelva, y si no vuelve lo dice', async () => {
    const { calls, load } = fake()
    open(SAMPLE, load)
    await ready()
    vi.useFakeTimers()
    act(() => calls.options!.onContext(true))
    expect(screen.getByRole('status')).toHaveTextContent('Volviendo a dibujar')
    act(() => void vi.advanceTimersByTime(1000))
    act(() => calls.options!.onContext(false))
    act(() => void vi.advanceTimersByTime(20_000))
    expect(screen.queryByText('Este móvil no puede enseñar el 3D')).toBeNull()
    expect(calls.models).toBe(2)
    // Con la app detrás no se da por perdido: se espera a volver.
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
    act(() => calls.options!.onContext(true))
    act(() => void vi.advanceTimersByTime(20_000))
    expect(screen.queryByText('Este móvil no puede enseñar el 3D')).toBeNull()
    hidden.mockReturnValue(false)
    act(() => void document.dispatchEvent(new Event('visibilitychange')))
    act(() => void vi.advanceTimersByTime(20_000))
    expect(screen.getByText('Este móvil no puede enseñar el 3D')).toBeInTheDocument()
    expect(calls.disposed).toBe(1)
  })

  it('sin nada colocado, lleva al plano y ni se pide el 3D', () => {
    const { load } = fake()
    open({ ...SAMPLE, shapes: [shape('A', 'f0', [null, null, 1000, 1000])] }, load)
    expect(screen.getByText('Aquí se levantará tu casa')).toBeInTheDocument()
    expect(load).not.toHaveBeenCalled()
  })
})

it('en el plano, tocar una estancia elige con el clic, no al levantar el dedo; arrastrar no elige', () => {
  const onPick = vi.fn()
  render(<PlanStage plan={SAMPLE} floorId="f0" nameOf={namer([])} label="Dibujo" picked={null} zoomable onPick={onPick} />)
  tapInTwo(screen.getByRole('img', { name: 'Dibujo' }), { clientX: 0, clientY: 0 }, () => onPick.mock.calls.length > 0)
})

/** Un toque como llega en Android: primero se levanta el dedo y luego viene el clic, que caería en lo que se haya abierto. */
function tapInTwo(el: HTMLElement, at: { clientX: number; clientY: number }, picked: () => boolean) {
  const far = { clientX: at.clientX + 60, clientY: at.clientY }
  fireEvent.pointerDown(el, { pointerId: 1, ...at })
  fireEvent.pointerMove(el, { pointerId: 1, ...far })
  fireEvent.pointerUp(el, { pointerId: 1, ...far })
  fireEvent.click(el, far)
  expect(picked()).toBe(false)
  fireEvent.pointerDown(el, { pointerId: 2, ...at })
  fireEvent.pointerUp(el, { pointerId: 2, ...at })
  expect(picked()).toBe(false)
  fireEvent.click(el, at)
  expect(picked()).toBe(true)
}
