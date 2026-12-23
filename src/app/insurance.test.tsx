// @vitest-environment jsdom
/** El seguro en la ficha (encargo 007): renovar guarda otro periodo con su papel, y borrar se puede deshacer. */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Db } from '../core/db/types'
import { memoryFileStore } from '../core/files/memoryStore'
import type { FileStore } from '../core/files/types'
import { listAttachments } from '../core/attachments'
import { ServicesProvider } from '../core/services'
import { SnackbarProvider } from '../core/ui/Snackbar'
import { ConfirmProvider } from '../core/ui/Dialog'
import { builtinTypeId } from '../modules/documents/builtinTypes'
import { createDocument, documentRef, documentsLinkedTo, listDocuments, removeDocument } from '../modules/documents/repo'
import { addInsurance, deleteInsurance, insuranceRef, listInsurance } from '../modules/vehicles/insurance'
import { papersByTerm, phoneToCall, saveTerm } from '../modules/vehicles/insurancePapers'
import { createVehicle, EMPTY_VEHICLE_DETAILS, getVehicle, vehicleRef } from '../modules/vehicles/repo'
import { VehicleDetailScreen } from '../modules/vehicles/VehicleDetailScreen'
import { todayIso } from '../core/util'
import { createTestDb } from '../test/db'
import { searchIn } from '../test/search'
import { vehiclesModule } from '../modules/vehicles/module'
import { describeRef } from '../core/ui/links'
import { appModules } from './registry'

const { pickPapers } = vi.hoisted(() => ({ pickPapers: vi.fn() }))
vi.mock('../core/ui/pickers', async (original) => ({ ...(await original<object>()), pickPapers }))

let db: Db
let files: FileStore
let car: string
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-23T12:00:00'))
  db = await createTestDb()
  files = memoryFileStore()
  car = await createVehicle(db, { name: 'Coche' })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

const click = (el: HTMLElement) => act(() => el.click())
const pdf = { fileName: 'renovacion.pdf', mimeType: 'application/pdf', source: { kind: 'base64' as const, data: btoa('%PDF') } }

function open(search = '') {
  const router = createMemoryRouter([{ path: '/vehiculos/:id', element: <VehicleDetailScreen /> }], { initialEntries: [`/vehiculos/${car}${search}`] })
  render(
    <SnackbarProvider>
      <QueryClientProvider client={new QueryClient()}>
        <ServicesProvider services={{ db, files, modules: appModules }}>
          <ConfirmProvider>
            <RouterProvider router={router} />
          </ConfirmProvider>
        </ServicesProvider>
      </QueryClientProvider>
    </SnackbarProvider>,
  )
}

it('el papel queda en Documentos como «Seguro», enlazado al vehículo y a su periodo', async () => {
  const vehicle = (await getVehicle(db, car))!
  const old = await addInsurance(db, car, { endsOn: '2026-03-15' })
  const id = await saveTerm({ db, files, modules: appModules }, { vehicle, id: null, input: { endsOn: '2027-03-15', insurer: 'Aseguradora de ejemplo' }, files: [pdf], existing: [] })

  const [doc] = await listDocuments(db)
  expect(doc).toMatchObject({ title: 'Seguro · Coche · 2027', typeId: builtinTypeId('insurance'), issuer: 'Aseguradora de ejemplo', expiresOn: null, pendingSince: null })
  expect(await listAttachments(db, documentRef(doc.id))).toHaveLength(1)
  expect((await documentsLinkedTo(db, vehicleRef(car))).map((d) => d.id)).toEqual([doc.id])
  const terms = await listInsurance(db, car)
  const papers = await papersByTerm(db, appModules, terms)
  expect(papers[id].map((p) => p.ref.id)).toEqual([doc.id])
  expect(papers[old]).toEqual([])
  // En el documento, «Vinculado a» dice de qué periodo es; borrado el periodo, solo queda el vehículo y el papel sigue.
  expect(await describeRef(appModules, db, insuranceRef(id))).toMatchObject({ title: 'Seguro', subtitle: 'Coche · Hasta el 15 mar 2027' })
  await deleteInsurance(db, id)
  expect(await describeRef(appModules, db, insuranceRef(id))).toBeNull()
  expect(await listDocuments(db)).toHaveLength(1)
  // Un documento borrado deja de salir en su periodo.
  await removeDocument(db, doc.id)
  expect((await papersByTerm(db, appModules, terms))[id]).toEqual([])
})

it('un papel que ya estaba se enlaza sin duplicarlo, aunque ya fuera del vehículo', async () => {
  const vehicle = (await getVehicle(db, car))!
  const doc = await createDocument(db, { title: 'Seguro del coche' })
  const paper = { module: 'documents', ref: documentRef(doc), title: 'Seguro del coche', icon: 'shield' as const, to: `/documentos/${doc}` }
  const id = await saveTerm({ db, files, modules: appModules }, { vehicle, id: null, input: { endsOn: '2027-03-15' }, files: [], existing: [paper] })
  await saveTerm({ db, files, modules: appModules }, { vehicle, id, input: { endsOn: '2027-03-15' }, files: [], existing: [paper] })
  expect(await documentsLinkedTo(db, vehicleRef(car))).toHaveLength(1)
  expect(await documentsLinkedTo(db, insuranceRef(id))).toHaveLength(1)
})

it('si el papel no se puede guardar, tampoco queda el periodo', async () => {
  const vehicle = (await getVehicle(db, car))!
  const broken: FileStore = { ...files, save: () => Promise.reject(new Error('sin sitio')) }
  await expect(
    saveTerm({ db, files: broken, modules: appModules }, { vehicle, id: null, input: { endsOn: '2027-03-15' }, files: [pdf], existing: [] }),
  ).rejects.toThrow('sin sitio')
  expect(await listInsurance(db, car)).toEqual([])
  expect(await listDocuments(db)).toEqual([])
  expect((await getVehicle(db, car))!.details.insuranceUntil).toBeNull()
})

it('«Renovar» trae lo del vigente, un año más y la cuota vacía, y no toca el anterior', async () => {
  await addInsurance(db, car, { insurer: 'Aseguradora de ejemplo', policyNumber: 'EJ-0001', coverage: 'third_party', premiumCents: 3_500, paymentFrequency: 'monthly', endsOn: '2027-01-10', notes: 'De este año' })
  const [before] = await listInsurance(db, car)
  // Como llega desde «Lo que vence».
  open('?dato=renovar')
  const sheet = within(await screen.findByRole('dialog', { name: 'Renovar el seguro' }))
  expect(sheet.getByLabelText('Hasta')).toHaveValue('2028-01-10')
  expect(sheet.getByLabelText('Aseguradora')).toHaveValue('Aseguradora de ejemplo')
  expect(sheet.getByLabelText('Número de póliza')).toHaveValue('EJ-0001')
  expect(sheet.getByLabelText('Cuota')).toHaveValue('')
  expect(sheet.getByText('La anterior, 35,00 € al mes')).toBeInTheDocument()
  fireEvent.change(sheet.getByLabelText('Cuota'), { target: { value: '36,50' } })
  click(sheet.getByText('Guardar'))
  await screen.findByText('Seguro renovado')
  const terms = await listInsurance(db, car)
  expect(terms).toHaveLength(2)
  expect(terms[1]).toEqual(before)
  expect(terms[0]).toMatchObject({ endsOn: '2028-01-10', premiumCents: 3_650, paymentFrequency: 'monthly', coverage: 'third_party', notes: null })
  // La ficha enseña lo del año y lo que ha subido; el anterior espera en «Años anteriores».
  expect(await screen.findByText('438,00 € al año')).toBeInTheDocument()
  expect(screen.getByText('18,00 € más que el anterior')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Años anteriores' })).toHaveAttribute('aria-expanded', 'false')
})

it('un seguro que acabó hace más de un año se renueva desde hoy', async () => {
  await addInsurance(db, car, { endsOn: '2024-01-10' })
  open('?dato=renovar')
  expect(await screen.findByLabelText('Hasta')).toHaveValue(`${Number(todayIso().slice(0, 4)) + 1}-12-23`)
})

it('borrar un periodo se puede deshacer, y una hoja vacía no se guarda', async () => {
  await addInsurance(db, car, { insurer: 'Aseguradora de ejemplo', endsOn: '2027-03-15' })
  open()
  click(await screen.findByRole('button', { name: 'Corregir el seguro' }))
  fireEvent.change(await screen.findByLabelText('Hasta'), { target: { value: '' } })
  fireEvent.change(screen.getByLabelText('Aseguradora'), { target: { value: ' ' } })
  click(screen.getByText('Guardar'))
  expect(await screen.findByText('Pon al menos un dato: con la fecha basta')).toBeInTheDocument()
  click(screen.getByText('Borrar'))
  await screen.findByText('Seguro borrado')
  expect(await listInsurance(db, car)).toEqual([])
  await waitFor(() => expect(screen.queryByRole('heading', { name: 'Seguro' })).toBeNull())
  click(screen.getByText('Deshacer'))
  await waitFor(async () => expect((await listInsurance(db, car)).map((t) => t.insurer)).toEqual(['Aseguradora de ejemplo']))
})

it('mientras llega el papel elegido no se guarda ni se borra; si se cancela, se puede seguir', async () => {
  await addInsurance(db, car, { insurer: 'Aseguradora de ejemplo', endsOn: '2027-03-15' })
  open()
  click(await screen.findByRole('button', { name: 'Corregir el seguro' }))
  const button = (name: string) => screen.getByText(name).closest('button')!
  let arrive: (files: unknown[]) => void = () => {}
  const pick = async () => {
    pickPapers.mockImplementationOnce(() => new Promise((r) => (arrive = r)))
    click(await screen.findByText('Galería'))
    expect(button('Guardar')).toBeDisabled()
    expect(button('Borrar')).toBeDisabled()
  }
  await pick()
  await act(async () => arrive([]))
  expect(button('Guardar')).toBeEnabled()
  expect(button('Borrar')).toBeEnabled()
  await pick()
  await act(async () => arrive([pdf]))
  click(button('Guardar'))
  await screen.findByText('Seguro corregido')
  expect(await listDocuments(db)).toHaveLength(1)
})

it('el número al que se llama es uno solo, y sin número no hay a quién llamar', () => {
  for (const [text, number] of [
    ['900 000 000', '900000000'],
    ['+34 900-000-000', '+34900000000'],
    ['900 000 000 / 600 000 000', '900000000'],
    ['900 000 000 - 600 000 000', '900000000'],
    ['24 h, 365 días: 900 000 000', '900000000'],
    ['900 123 456 600 111 222', '900123456'],
    ['91/123 45 67', '911234567'],
    ['91 - 123 45 67', '911234567'],
    ['900 - 12 34 56', '900123456'],
    ['900 123 456 (24 h)', '900123456'],
    ['900 123 456 24 horas', '900123456'],
    ['900 123 456 (365 días)', '900123456'],
    ['900 123 456 (8 a 22 h)', '900123456'],
    ['24/7 900 123 456', '900123456'],
    ['(+34) 91 123 45 67 (24/7)', '+34911234567'],
    ['0034 900 123 456, ext. 3', '0034900123456'],
    ['+351 21 123 4567', '+351211234567'],
    ['112', '112'],
    ['900 / 123', null],
    ['en la tarjeta', null],
    ['24 h', null],
    [null, null],
  ] as const)
    expect(phoneToCall(text)).toBe(number)
})

it('desde Inicio y «Lo que vence» se renueva; la ITV sigue pidiendo su fecha', async () => {
  await createVehicle(db, { name: 'Moto' }, { ...EMPTY_VEHICLE_DETAILS, nextItv: '2027-01-20' })
  await addInsurance(db, car, { endsOn: '2027-01-10' })
  const due = await vehiclesModule.upcoming!(db, todayIso())
  expect(due.map((d) => [d.kind, d.date, d.renew?.label])).toEqual([
    ['Seguro', '2027-01-10', 'Renovar'],
    ['ITV', '2027-01-20', 'Poner la fecha nueva'],
  ])
  expect(due[0].renew?.to).toBe(`/vehiculos/${car}?dato=renovar`)
  // Renovado, deja de vencer; y sus avisos con él.
  await addInsurance(db, car, { endsOn: '2028-01-10' })
  expect((await vehiclesModule.upcoming!(db, todayIso())).map((d) => d.kind)).toEqual(['ITV'])
})

it('el buscador encuentra el vehículo por la aseguradora y la póliza de cualquier año, con y sin signos', async () => {
  await createVehicle(db, { name: 'Moto' })
  await addInsurance(db, car, { insurer: 'Seguros Peñón', policyNumber: 'EJ-0042/77', endsOn: '2026-03-15' })
  const last = await addInsurance(db, car, { insurer: 'Aseguradora de ejemplo', policyNumber: 'ZX 900.100', endsOn: '2027-03-15' })
  const where = async (q: string) => (await searchIn(db, vehiclesModule, q)).map((h) => [h.title, h.where])
  expect(await where('aseguradora')).toEqual([['Coche', 'Aseguradora: Aseguradora de ejemplo']])
  expect(await where('penon')).toEqual([['Coche', 'Aseguradora: Seguros Peñón']])
  for (const q of ['EJ-0042/77', 'ej004277', '0042 77']) expect(await where(q)).toEqual([['Coche', 'Póliza: EJ-0042/77']])
  for (const q of ['ZX 900.100', 'zx900100', '900100']) expect(await where(q)).toEqual([['Coche', 'Póliza: ZX 900.100']])
  // Borrado el periodo, ya no se encuentra por él.
  await deleteInsurance(db, last)
  expect(await where('zx900100')).toEqual([])
})
