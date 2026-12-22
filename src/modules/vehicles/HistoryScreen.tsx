import { useState } from 'react'
import { useParams } from 'react-router'
import { displayName, formatDayMonth, formatInt, formatMoney } from '../../core/format'
import { useDbQuery } from '../../core/services'
import { Button, Chip, EmptyState, ListGroup, SectionHeader, Skeleton } from '../../core/ui/components'
import { useScene } from '../../core/ui/scene'
import { useSnackbar } from '../../core/ui/Snackbar'
import { Page, TopAppBar } from '../../core/ui/TopAppBar'
import { useToday } from '../../core/ui/today'
import { EVENT_TYPES, listEvents, listPlaces, odometerReadings, yearSummary, type EventType } from './events'
import { EventSheet } from './EventSheet'
import { EventRow } from './history'
import { OdometerTrend } from './OdometerTrend'
import { getVehicle } from './repo'

/**
 * El historial completo de un vehículo: un resumen del año arriba (kilómetros y gasto, con el
 * del año anterior de referencia), la evolución de los kilómetros, un filtro por tipo y los
 * apuntes por años, del más reciente al más antiguo.
 */
export function HistoryScreen() {
  const { id = '' } = useParams()
  useScene({ work: true })
  const today = useToday()
  const year = Number(today.slice(0, 4))
  const [type, setType] = useState<EventType | null>(null)
  const [adding, setAdding] = useState(false)
  const snackbar = useSnackbar()
  const { data, isLoading } = useDbQuery(['vehicle-history', id], async ({ db }) => {
    const vehicle = await getVehicle(db, id)
    if (!vehicle) return null
    return { vehicle, events: await listEvents(db, id), readings: await odometerReadings(db, id), places: await listPlaces(db) }
  })

  if (isLoading) return <Skeleton />
  if (!data) {
    return (
      <>
        <TopAppBar title="Historial" back />
        <Page>
          <EmptyState icon="history" title="Este vehículo ya no existe" />
        </Page>
      </>
    )
  }

  const { vehicle, events } = data
  const name = displayName(vehicle.item.name, vehicle.item.createdAt, 'm')
  const s = yearSummary(events, year)
  const typesPresent = EVENT_TYPES.filter((t) => events.some((e) => e.type === t.value))
  const shown = type ? events.filter((e) => e.type === type) : events
  const years = [...new Set(shown.map((e) => e.date.slice(0, 4)))]

  // Aquí no flota: las filas llevan el coste a la derecha y lo taparía.
  const addButton = (
    <Button variant="filled" icon="edit_note" onClick={() => setAdding(true)}>
      Apuntar
    </Button>
  )

  return (
    <>
      <TopAppBar title="Historial" subtitle={name} back large />
      <Page>
        {events.length === 0 ? (
          <EmptyState icon="history" title="Aún no hay nada apuntado" action={addButton}>
            Apunta revisiones, averías, la ITV, repostajes o una lectura de kilómetros. Con el tiempo, aquí verás lo que lleva hecho y lo que ha costado.
          </EmptyState>
        ) : (
          <>
            <section className="history-summary" aria-label={`Resumen de ${year}`}>
              <div className="history-summary__item">
                <span className="history-summary__label">Kilómetros en {year}</span>
                <span className="history-summary__value tnum">{s.km != null ? `${formatInt(s.km)} km` : 'Sin datos'}</span>
                {s.km == null && (
                  <span className="history-summary__note">{s.mismatch ? 'Las lecturas no cuadran: la última es menor' : 'Hacen falta dos lecturas'}</span>
                )}
                {s.kmSince && <span className="history-summary__note">Desde el {formatDayMonth(s.kmSince)}</span>}
              </div>
              <div className="history-summary__item">
                <span className="history-summary__label">Gasto en {year}</span>
                <span className="history-summary__value tnum">{formatMoney(s.spentCents)}</span>
                {s.previousSpentCents != null && (
                  <span className="history-summary__note tnum">
                    {year - 1}: {formatMoney(s.previousSpentCents)}
                  </span>
                )}
              </div>
              <OdometerTrend readings={data.readings} />
            </section>
            <div className="screen-actions">{addButton}</div>

            {typesPresent.length > 1 && (
              <div className="chip-row" role="group" aria-label="Filtrar por tipo">
                <Chip selected={!type} onClick={() => setType(null)}>
                  Todo
                </Chip>
                {typesPresent.map((t) => (
                  <Chip key={t.value} icon={t.icon} selected={type === t.value} onClick={() => setType(type === t.value ? null : t.value)}>
                    {t.label}
                  </Chip>
                ))}
              </div>
            )}

            {years.map((y) => {
              const list = shown.filter((e) => e.date.startsWith(y))
              const spent = list.reduce((n, e) => n + (e.costCents ?? 0), 0)
              return (
                <section key={y} aria-labelledby={`year-${y}`} className="block">
                  <SectionHeader id={`year-${y}`} action={spent ? <span className="history-year__total tnum">{formatMoney(spent)}</span> : undefined}>
                    {y}
                  </SectionHeader>
                  <ListGroup label={`Apuntes de ${y}`}>
                    {list.map((e) => (
                      <EventRow key={e.id} e={e} vehicleId={id} today={today} />
                    ))}
                  </ListGroup>
                </section>
              )
            })}
          </>
        )}
      </Page>
      <EventSheet open={adding} onClose={() => setAdding(false)} vehicle={vehicle} initialType={type ?? undefined} places={data.places} onSaved={() => snackbar('Apuntado')} />
    </>
  )
}
