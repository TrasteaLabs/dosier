// @vitest-environment jsdom
/** Los muebles y las cosas en la pantalla del plano (encargo 010), contra una base de datos de verdad. */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Db } from '../../../core/db/types'
import { memoryFileStore } from '../../../core/files/memoryStore'
import { ServicesProvider } from '../../../core/services'
import { ConfirmProvider } from '../../../core/ui/Dialog'
import { SnackbarProvider } from '../../../core/ui/Snackbar'
import { fitted } from '../../../core/ui/zoom'
import { createTestDb } from '../../../test/db'
import { createItem, createLocation, getItem } from '../../inventory/repo'
import { sceneOf } from './drawing'
import { PlanScreen } from './PlanScreen'
import { addShape, addThing, changePlan, loadPlan } from './repo'
import { centerOf } from './thingGeometry'

let db: Db
let taller: { room: string; shape: string }
let trastero: { room: string; shape: string }
let sierra: string

beforeEach(async () => {
  localStorage.clear()
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(360)
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(420)
  HTMLElement.prototype.setPointerCapture = () => {}
  db = await createTestDb()
  const make = async (name: string, width: number) => {
    const room = await createLocation(db, 'home', name)
    const s = await addShape(db, { floorId: (await loadPlan(db)).floors[0]?.id ?? null, room: { locationId: room }, kind: 'room', source: 'measured', width, depth: 3000 })
    return { room, shape: s.id }
  }
  taller = await make('Taller', 4000)
  trastero = await make('Trastero', 2000)
  await changePlan(db, (p) => ({ ...p, shapes: p.shapes.map((s) => (s.id === trastero.shape ? { ...s, x: 4100, y: 0 } : s)) }))
  sierra = await createItem(db, 'home', { name: 'Sierra', locationId: taller.room })
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

function open(path = '/hogar/plano') {
  const router = createMemoryRouter(
    [
      { path: '/hogar/plano', element: <PlanScreen /> },
      { path: '/cosa/:id', element: <p>Su ficha</p> },
    ],
    { initialEntries: [path] },
  )
  return render(
    <ServicesProvider services={{ db, files: memoryFileStore(), modules: [] }}>
      <QueryClientProvider client={new QueryClient()}>
        <SnackbarProvider>
          <ConfirmProvider>
            <RouterProvider router={router} />
          </ConfirmProvider>
        </SnackbarProvider>
      </QueryClientProvider>
    </ServicesProvider>,
  )
}

const things = async () => (await loadPlan(db)).things
const drawing = () => screen.findByRole('img', { name: /^Dibujo de/ })
const button = (name: string | RegExp) => screen.findByRole('button', { name })
const press = async (name: string | RegExp) => fireEvent.click(await button(name))

/** Un punto de la planta en la pantalla: jsdom pone el dibujo con su centro en el 0. */
async function at(x: number, y: number) {
  const plan = await loadPlan(db)
  const { frame } = sceneOf(plan, plan.floors[0].id)!
  const fit = fitted({ width: frame.width, height: frame.depth }, { width: 360, height: 420 })
  const px = fit.width / frame.width
  return { clientX: (x - frame.x) * px - fit.width / 2, clientY: (y - frame.y) * px - fit.height / 2 }
}
async function tap(x: number, y: number) {
  const el = await drawing()
  const p = await at(x, y)
  fireEvent.pointerDown(el, { pointerId: 1, ...p })
  fireEvent.pointerUp(el, { pointerId: 1, ...p })
  fireEvent.click(el, p)
}
/** Como en Android: al soltar llega también el clic. */
async function drag(el: Element, from: [number, number], to: [number, number]) {
  const [a, b] = [await at(...from), await at(...to)]
  fireEvent.pointerDown(el, { pointerId: 1, ...a })
  fireEvent.pointerMove(el, { pointerId: 1, clientX: (a.clientX + b.clientX) / 2, clientY: (a.clientY + b.clientY) / 2 })
  fireEvent.pointerMove(el, { pointerId: 1, ...b })
  fireEvent.pointerUp(el, { pointerId: 1, ...b })
  fireEvent.click(el, b)
}
const grip = () => document.querySelector('.plan-grip')!

it('un mueble nuevo cae en la estancia ya elegido, y «Deshacer» lo quita', async () => {
  open()
  await tap(3000, 1500)
  await press(/^Añadir aquí/)
  // Lo de la habitación que no está en el plano sale primero.
  expect(await button(/^Sierra/)).toBeInTheDocument()
  fireEvent.click(screen.getByRole('radio', { name: 'Un mueble' }))
  await press(/^Sofá/)
  expect(await screen.findByRole('group', { name: 'Sofá' })).toHaveTextContent('¿2,00? × ¿0,90? m')
  expect(await things()).toMatchObject([{ type: 'sofa', shapeId: taller.shape, x: 2000, y: 1500, sizeSource: 'assumed' }])
  expect(screen.queryByRole('dialog')).toBeNull()
  await press('Deshacer')
  await waitFor(async () => expect(await things()).toEqual([]))
})

it('solo se arrastra lo elegido; al soltarlo no se abre nada y se queda guardado, pegado a la pared', async () => {
  await addThing(db, taller.shape, { type: 'table', width: 1000, depth: 600 })
  open()
  // Sin elegir, el mismo gesto no mueve nada.
  await drag(await drawing(), [2000, 1500], [1000, 1500])
  expect(await things()).toMatchObject([{ x: 2000, y: 1500 }])
  expect(grip()).toBeNull()

  await tap(2000, 1500)
  expect(await screen.findByRole('group', { name: 'Mesa' })).toBeInTheDocument()
  await drag(grip(), [2000, 1500], [550, 1500])
  await waitFor(async () => expect(await things()).toMatchObject([{ x: 500, y: 1500, positionSource: 'estimated' }]))
  expect(screen.queryByRole('dialog')).toBeNull()
  // Tocar fuera la suelta, sin abrir la estancia; otra vez, la abre.
  await tap(3000, 2500)
  await waitFor(() => expect(screen.queryByRole('group', { name: 'Mesa' })).toBeNull())
  expect(screen.queryByRole('dialog')).toBeNull()
  await tap(3000, 2500)
  expect(await screen.findByRole('dialog', { name: 'Taller' })).toBeInTheDocument()
})

it('un segundo dedo deja lo arrastrado donde estaba', async () => {
  await addThing(db, taller.shape, { type: 'table', width: 1000, depth: 600 })
  open()
  await tap(2000, 1500)
  await screen.findByRole('group', { name: 'Mesa' })
  const [a, b] = [await at(2000, 1500), await at(1000, 1500)]
  fireEvent.pointerDown(grip(), { pointerId: 1, ...a })
  fireEvent.pointerMove(grip(), { pointerId: 1, ...b })
  fireEvent.pointerDown(await drawing(), { pointerId: 2, ...a })
  fireEvent.pointerUp(await drawing(), { pointerId: 1, ...b })
  fireEvent.pointerUp(await drawing(), { pointerId: 2, ...a })
  expect(await things()).toMatchObject([{ x: 2000, y: 1500 }])
})

it('llevar una cosa a otra habitación pregunta por su ficha; que no, la deja; que sí, la cambia; y se deshace entero', async () => {
  await addThing(db, taller.shape, { itemId: sierra })
  open()
  await tap(2000, 1500)
  await screen.findByRole('group', { name: 'Sierra' })
  await drag(grip(), [2000, 1500], [5000, 1500])
  const ask = await screen.findByRole('dialog', { name: '¿«Sierra» está ahora en Trastero?' })
  expect(ask).toHaveTextContent('En su ficha pone Taller.')
  fireEvent.click(within(ask).getByRole('button', { name: 'Solo en el plano' }))
  await screen.findByText('Sierra, en Trastero')
  expect(await things()).toMatchObject([{ shapeId: trastero.shape }])
  expect((await getItem(db, sierra))!.locationId).toBe(taller.room)

  // Dentro de la misma estancia ya no se vuelve a preguntar.
  await drag(grip(), [5000, 1500], [5000, 2300])
  await screen.findByText('Sierra, en su sitio nuevo')
  expect(screen.queryByRole('dialog')).toBeNull()

  await drag(grip(), [5000, 2300], [2000, 1500])
  await waitFor(async () => expect(await things()).toMatchObject([{ shapeId: taller.shape }]))
  // De vuelta en la de su ficha, nada que preguntar.
  await screen.findByText('Sierra, en Taller')
  await drag(grip(), [2000, 1500], [5000, 1500])
  await press('Cambiar su ficha')
  await screen.findByText('Sierra, ahora en Trastero')
  expect((await getItem(db, sierra))!.locationId).toBe(trastero.room)
  await press('Deshacer')
  await waitFor(async () => expect((await getItem(db, sierra))!.locationId).toBe(taller.room))
  expect(await things()).toMatchObject([{ shapeId: taller.shape }])
})

it('girar, darle tamaño, moverla con las flechas, abrir su ficha y quitarla, desde su panel', async () => {
  await addThing(db, taller.shape, { itemId: sierra })
  open()
  await tap(2000, 1500)
  const panel = await screen.findByRole('group', { name: 'Sierra' })
  // Una marca no tiene lados que girar.
  expect(within(panel).queryByRole('button', { name: 'Girar' })).toBeNull()
  fireEvent.click(within(panel).getByRole('button', { name: 'Darle tamaño' }))
  await press(/^Mesa/)
  await waitFor(async () => expect(await things()).toMatchObject([{ type: 'table', width: 1400, depth: 800, sizeSource: 'assumed' }]))
  await press('Girar')
  await waitFor(async () => expect(await things()).toMatchObject([{ rotation: 90 }]))

  await press('Medidas')
  const sheet = await screen.findByRole('dialog', { name: 'Medidas de Sierra' })
  fireEvent.change(within(sheet).getByLabelText('Ancho'), { target: { value: '1,2' } })
  fireEvent.click(within(sheet).getByRole('button', { name: 'Guardar' }))
  await waitFor(async () => expect(await things()).toMatchObject([{ width: 1200, depth: 800, sizeSource: 'measured' }]))

  await press('Mover')
  await press('Derecha')
  await press('Derecha')
  await press('Abajo')
  expect(screen.getByText('10 cm a la derecha y 5 cm hacia abajo')).toBeInTheDocument()
  fireEvent.click(within(screen.getByRole('dialog', { name: 'Mover Sierra' })).getByRole('button', { name: 'Guardar' }))
  await waitFor(async () => expect(await things()).toMatchObject([{ x: 2100, y: 1550 }]))

  await press('Quitar del plano')
  await waitFor(async () => expect(await things()).toEqual([]))
  expect(await getItem(db, sierra)).toMatchObject({ status: 'active', locationId: taller.room })
  await press('Deshacer')
  await press('Abrir')
  await screen.findByText('Su ficha')
})

it('lo que está por colocar sale en la lista y se lleva a una estancia', async () => {
  await addThing(db, taller.shape, { type: 'sofa', width: 1800, depth: 900 })
  await changePlan(db, (p) => ({ ...p, things: p.things.map((t) => ({ ...t, shapeId: null, x: null, y: null })) }))
  open()
  await press(/^Sofá.*Colocar$/)
  await press('Trastero')
  await screen.findByRole('group', { name: 'Sofá' })
  const plan = await loadPlan(db)
  expect(centerOf(plan, plan.things[0])).toEqual({ x: 5100, y: 1500 })
})

it('con la capa apagada no se tocan los muebles; elegir uno en la lista la enciende', async () => {
  await addThing(db, taller.shape, { type: 'table', width: 1000, depth: 600 })
  open()
  await press('Muebles y cosas')
  await tap(2000, 1500)
  await press(/^Lo que hay en el plano/)
  await press(/^Mesa/)
  expect(await screen.findByRole('group', { name: 'Mesa' })).toBeInTheDocument()
  expect(await button('Muebles y cosas')).toHaveAttribute('aria-pressed', 'true')
})
