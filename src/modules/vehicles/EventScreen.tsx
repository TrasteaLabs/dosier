import { useMemo, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { displayName, formatDate, formatInt, formatMoney, shortDate } from '../../core/format'
import { useDbMutation, useDbQuery } from '../../core/services'
import { DEFAULT_KINDS, PapersSection } from '../../core/ui/AttachmentsSection'
import { Button, EmptyState, IconButton, ListItem, Skeleton } from '../../core/ui/components'
import { Dialog, useConfirm } from '../../core/ui/Dialog'
import { useSnackbar } from '../../core/ui/Snackbar'
import { Page, TopAppBar } from '../../core/ui/TopAppBar'
import { useToday } from '../../core/ui/today'
import { AddDataButton, AddDataSheet, Block, Plate } from '../inventory/ui/blocks'
import { deleteEvent, eventRef, eventTypeInfo, getEvent, listPlaces, restoreEvent, updateEvent, type VehicleEvent } from './events'
import { EventSheet, type EventPrefill } from './EventSheet'
import { eventHeadline, isOpenFault, nextText } from './eventText'
import { getVehicle } from './repo'

const inputOf = (e: VehicleEvent) => ({
  date: e.date,
  type: e.type,
  title: e.title,
  km: e.km,
  costCents: e.costCents,
  place: e.place,
  notes: e.notes,
  nextDate: e.nextDate,
  nextKm: e.nextKm,
  resolvedOn: e.resolvedOn,
})

/**
 * Un apunte del historial: sus datos en placa (se tocan para corregirlos), lo siguiente, sus
 * papeles (la factura del taller) y, si es una avería abierta, «Resuelta»; ya resuelta, apuntar
 * su reparación.
 */
export function EventScreen() {
  const { id = '', eventId = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const snackbar = useSnackbar()
  const confirm = useConfirm()
  const today = useToday()
  const [sheet, setSheet] = useState<'edit' | 'menu' | 'add' | 'repair' | null>(null)
  const addingPaper = params.get('papel') === '1'
  const setAddingPaper = (open: boolean) => setParams(open ? { papel: '1' } : {}, { replace: true })

  const { data, isLoading } = useDbQuery(['vehicle-event', eventId], async ({ db }) => {
    const [event, vehicle] = await Promise.all([getEvent(db, eventId), getVehicle(db, id)])
    return event && vehicle ? { event, vehicle, places: await listPlaces(db) } : null
  })
  const resolve = useDbMutation(({ db }, p: { e: VehicleEvent; on: string | null }) => updateEvent(db, p.e.id, { ...inputOf(p.e), resolvedOn: p.on }))
  const remove = useDbMutation(({ db }) => deleteEvent(db, eventId))
  const undo = useDbMutation(({ db }, deletedAt: string) => restoreEvent(db, eventId, deletedAt))

  // La reparación de una avería resuelta: qué era, el día en que se arregló y sus kilómetros. No queda relación entre los dos.
  const fault = data?.event
  const repair = useMemo<EventPrefill>(
    () => (fault?.resolvedOn ? { date: fault.resolvedOn, title: fault.title ?? '', km: fault.km != null ? String(fault.km) : '' } : {}),
    [fault],
  )

  if (isLoading) return <Skeleton />
  if (!data) {
    return (
      <>
        <TopAppBar title="Apunte" back />
        <Page>
          <EmptyState icon="history" title="Este apunte ya no existe" />
        </Page>
      </>
    )
  }

  const { event: e, vehicle } = data
  const info = eventTypeInfo(e.type)
  const title = eventHeadline(e)
  const vehicleName = displayName(vehicle.item.name, vehicle.item.createdAt, 'm')
  const next = nextText(e, today)
  const close = () => setSheet(null)

  async function onDelete() {
    close()
    const ok = await confirm({
      title: `Borrar «${title}»`,
      message: `Dejará de salir en el historial de ${vehicleName}. Sus papeles se conservan en la copia de seguridad.`,
      confirmLabel: 'Borrar',
      destructive: true,
    })
    if (!ok) return
    const deletedAt = await remove.mutateAsync(undefined)
    navigate(`/vehiculos/${id}`, { replace: true })
    snackbar('Apunte borrado', deletedAt ? { label: 'Deshacer', onClick: () => undo.mutate(deletedAt) } : undefined)
  }

  return (
    <>
      <TopAppBar title={title} titleOnScroll back actions={<IconButton icon="more_horiz" label="Más opciones" onClick={() => setSheet('menu')} />} />
      <Page>
        <h1 className="event-title">{title}</h1>
        <p className="data-line">
          {[e.title ? info.label : null, formatDate(e.date), vehicleName].filter(Boolean).join(' · ')}
        </p>

        {isOpenFault(e) && (
          <div className="pending-banner" role="region" aria-label="Avería abierta">
            <span className="pending-banner__text">
              <span className="pending-banner__title">Avería abierta</span>
              <span className="pending-banner__since">Desde el {shortDate(e.date, today)}. Cuando esté arreglada, pulsa «Resuelta».</span>
            </span>
            <Button
              variant="tonal"
              icon="check"
              onClick={async () => {
                await resolve.mutateAsync({ e, on: today })
                snackbar('Avería resuelta', { label: 'Deshacer', onClick: () => resolve.mutate({ e, on: null }) })
              }}
            >
              Resuelta
            </Button>
          </div>
        )}

        {e.type === 'fault' && e.resolvedOn && (
          <Button variant="tonal" icon="handyman" className="align-start" onClick={() => setSheet('repair')}>
            Apuntar la reparación
          </Button>
        )}

        <Plate
          label="Datos del apunte"
          rows={[
            { key: 'date', label: 'Fecha', value: formatDate(e.date), code: true },
            { key: 'km', label: 'Kilómetros', value: e.km != null ? `${formatInt(e.km)} km` : null, code: true },
            { key: 'cost', label: 'Coste', value: e.costCents != null ? formatMoney(e.costCents) : null, code: true },
            { key: 'place', label: e.type === 'fuel' ? 'Gasolinera' : 'Taller o sitio', value: e.place },
            { key: 'next', label: 'Lo siguiente', value: next },
            { key: 'resolved', label: 'Resuelta', value: e.type === 'fault' && e.resolvedOn ? formatDate(e.resolvedOn) : null, code: true },
          ]}
          onEdit={() => setSheet('edit')}
        />

        {e.notes && (
          <Block title="Notas" onEdit={() => setSheet('edit')}>
            <p className="notes">{e.notes}</p>
          </Block>
        )}

        <PapersSection owner={eventRef(e.id)} kinds={DEFAULT_KINDS} adding={addingPaper} onAddingChange={setAddingPaper} />

        <AddDataButton onClick={() => setSheet('add')} />
      </Page>

      <AddDataSheet
        open={sheet === 'add'}
        onClose={close}
        options={[
          { key: 'paper', label: 'Papel', supporting: 'La factura del taller, el ticket…', icon: 'attach_file' },
          { key: 'edit', label: 'Datos del apunte', supporting: 'Kilómetros, coste, taller, lo siguiente, notas', icon: 'edit' },
        ]}
        onPick={(k) => (k === 'paper' ? setAddingPaper(true) : setSheet('edit'))}
      />

      <EventSheet open={sheet === 'edit'} onClose={close} vehicle={vehicle} event={e} places={data.places} onSaved={() => snackbar('Apunte corregido')} />
      <EventSheet
        open={sheet === 'repair'}
        onClose={close}
        vehicle={vehicle}
        initialType="repair"
        prefill={repair}
        places={data.places}
        onSaved={(newId) =>
          snackbar('Reparación apuntada', { label: 'Añadir factura', onClick: () => navigate(`/vehiculos/${id}/apunte/${newId}?papel=1`) })
        }
      />

      <Dialog open={sheet === 'menu'} onClose={close} title={title} sheet>
        <ul className="sheet-list">
          <ListItem leading="edit" headline="Corregir" onClick={() => setSheet('edit')} />
          <ListItem leading="delete" leadingTone="error" headline="Borrar" supporting="Si lo apuntaste por error" onClick={onDelete} />
        </ul>
      </Dialog>
    </>
  )
}
