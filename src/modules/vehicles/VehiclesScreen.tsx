import { Link } from 'react-router'
import { displayName, formatDate, relativeDays } from '../../core/format'
import { useAdd } from '../../core/ui/AddSheet'
import { useDbQuery } from '../../core/services'
import { listCovers } from '../../core/attachments'
import { CoverImage } from '../../core/ui/CoverImage'
import { EcoBadge } from './EcoBadge'
import { Button, EmptyState, Fab, SkeletonRows } from '../../core/ui/components'
import { Icon } from '../../core/ui/symbols/Icon'
import type { IconName } from '../../core/ui/symbols/names'
import { Page, TopAppBar } from '../../core/ui/TopAppBar'
import { useToday } from '../../core/ui/today'
import { ATTENTION_DAYS, daysBetween } from '../../core/util'
import { GoneLink } from '../inventory/ui/GoneScreen'
import { listVehicles, type Vehicle } from './repo'

export const vehicleIcon = (v: Pick<Vehicle['details'], 'vehicleType'>) : IconName => (v.vehicleType === 'motorcycle' ? 'two_wheeler' : 'directions_car')

/** Tono de una fecha clave: vencida (error), en 30 días o menos (aviso) o tranquila. */
export function dateTone(date: string | null, today: string): 'error' | 'warning' | 'ok' | 'none' {
  if (!date) return 'none'
  const d = daysBetween(today, date)
  return d < 0 ? 'error' : d <= ATTENTION_DAYS ? 'warning' : 'ok'
}

export function KeyDate({ label, date, today, onClick }: { label: string; date: string | null; today: string; onClick?: () => void }) {
  const tone = dateTone(date, today)
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag type={onClick ? 'button' : undefined} onClick={onClick} className={`key-date key-date--${tone}${onClick ? ' key-date--button' : ''}`}>
      <span className="key-date__label">{label}</span>
      {date ? (
        <>
          <span className="key-date__value">{formatDate(date)}</span>
          <span className="key-date__rel">{date < today ? `venció ${relativeDays(date, today)}` : relativeDays(date, today)}</span>
        </>
      ) : (
        <span className="key-date__value key-date__value--empty">Sin fecha</span>
      )}
    </Tag>
  )
}

export function VehiclesScreen() {
  const add = useAdd()
  const today = useToday()
  const { data } = useDbQuery(['vehicles'], async ({ db }) => ({
    vehicles: await listVehicles(db),
    covers: await listCovers(db, 'vehicles', 'vehicle'),
  }))
  const vehicles = data?.vehicles

  return (
    <>
      <TopAppBar title="Vehículos" large />
      <Page withNav withFab>
        {!vehicles ? (
          <SkeletonRows />
        ) : vehicles.length === 0 ? (
          <EmptyState
            icon="directions_car"
            title="Añade tu coche y tu moto"
            action={
              <Button variant="filled" icon="add" onClick={() => add({ kind: 'vehicle' })}>
                Añadir el primero
              </Button>
            }
          >
            Guarda su ficha, la documentación y las fechas de ITV y seguro para tenerlas siempre a mano.
          </EmptyState>
        ) : (
          <div className="vehicle-list">
            {vehicles.map((v) => {
              const vIcon = vehicleIcon(v.details)
              const cover = data?.covers.get(v.item.id)
              return (
                <Link key={v.item.id} to={`/vehiculos/${v.item.id}`} className="vehicle-card">
                  {cover && <CoverImage attachment={cover} icon={vIcon} className="vehicle-card__image" iconSize="xl" />}
                  <div className="vehicle-card__head">
                    {!cover && (
                      <span className="vehicle-card__icon" aria-hidden>
                        <Icon name={vIcon} size="xl" />
                      </span>
                    )}
                    <span className="vehicle-card__title">
                      <span className="vehicle-card__name">{displayName(v.item.name, v.item.createdAt, 'm')}</span>
                      <span className="vehicle-card__sub">
                        {[v.item.brand, v.item.model].filter(Boolean).join(' ')}
                        {v.details.plate && <span className="plate">{v.details.plate}</span>}
                      </span>
                    </span>
                    <span className="vehicle-card__eco">
                      <EcoBadge label={v.details.ecoLabel} size={36} />
                    </span>
                  </div>
                  <div className="key-dates">
                    <KeyDate label="ITV" date={v.details.nextItv} today={today} />
                    <KeyDate label="Seguro" date={v.details.insuranceUntil} today={today} />
                  </div>
                </Link>
              )
            })}
          </div>
        )}
        <GoneLink module="vehicles" to="/vehiculos/ya-no-estan" />
      </Page>
      {!!vehicles?.length && <Fab icon="add" label="Añadir vehículo" onClick={() => add({ kind: 'vehicle' })} />}
    </>
  )
}
