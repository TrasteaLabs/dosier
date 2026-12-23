import { Link } from 'react-router'
import { formatMoney, shortDate } from '../../core/format'
import { ListGroup, ListItem, SectionHeader } from '../../core/ui/components'
import { ATTENTION_DAYS, daysBetween } from '../../core/util'
import { eventTypeInfo, type NextDue, type VehicleEvent } from './events'
import { eventHeadline, eventLine, isOpenFault, nextDueText } from './eventText'
import { INSURANCE_ANCHOR } from './InsuranceBlock'
import { termHeadline } from './insurancePapers'
import type { InsuranceCost } from './yearCosts'

export const INSURANCE_ICON = 'verified_user'

/** Una fila del historial: qué, cuándo, kilómetros y, a la derecha, lo que costó. Una avería abierta, con el punto cálido. */
export function EventRow({ e, vehicleId, today }: { e: VehicleEvent; vehicleId: string; today: string }) {
  const open = isOpenFault(e)
  return (
    <ListItem
      to={`/vehiculos/${vehicleId}/apunte/${e.id}`}
      leading={eventTypeInfo(e.type).icon}
      leadingTone="secondary"
      headline={
        open ? (
          <span className="event-row__open">
            <span className="warm-dot" aria-hidden />
            {eventHeadline(e)}
          </span>
        ) : (
          eventHeadline(e)
        )
      }
      supporting={
        <>
          {eventLine(e, today)}
          {/* Con la letra muy grande, el coste baja a la línea: a la derecha no cabe junto al título. */}
          {e.costCents != null && <span className="event-row__cost-inline tnum"> · {formatMoney(e.costCents)}</span>}
        </>
      }
      trailing={e.costCents != null ? <span className="event-row__cost tnum">{formatMoney(e.costCents)}</span> : undefined}
    />
  )
}

/** El seguro de un año en el historial, con lo que salió ese año. Lleva a su bloque de la ficha. */
export function InsuranceRow({ cost, vehicleId, today }: { cost: InsuranceCost; vehicleId: string; today: string }) {
  const { term, cents } = cost
  // Sin fecha de inicio no se enseña la calculada, sino la que se escribió.
  const when = term.startsOn ? shortDate(term.startsOn, today) : termHeadline(term)
  return (
    <ListItem
      to={`/vehiculos/${vehicleId}#${INSURANCE_ANCHOR}`}
      leading={INSURANCE_ICON}
      leadingTone="secondary"
      headline="Seguro"
      supporting={
        <>
          {[when, term.insurer].filter(Boolean).join(' · ')}
          <span className="event-row__cost-inline tnum"> · {formatMoney(cents)}</span>
        </>
      }
      trailing={<span className="event-row__cost tnum">{formatMoney(cents)}</span>}
    />
  )
}

/** «Lo siguiente»: lo que le toca según su historial, lo más urgente primero. Cada fila lleva al apunte que lo dice. */
export function NextBlock({ next, vehicleId, today }: { next: NextDue[]; vehicleId: string; today: string }) {
  if (!next.length) return null
  return (
    <section className="block" aria-labelledby="next-title">
      <SectionHeader id="next-title">Lo siguiente</SectionHeader>
      <ListGroup label="Lo siguiente">
        {next.map((n) => (
          <ListItem
            key={n.event.id}
            to={`/vehiculos/${vehicleId}/apunte/${n.event.id}`}
            leading={eventTypeInfo(n.event.type).icon}
            leadingTone={n.date && daysBetween(today, n.date) <= ATTENTION_DAYS ? 'warning' : 'secondary'}
            headline={n.kind}
            supporting={nextDueText(n, today)}
            chevron
          />
        ))}
      </ListGroup>
    </section>
  )
}

/** Cuántos apuntes enseña la ficha (además de las averías abiertas). */
const RECENT = 4

/**
 * El bloque «Historial» de la ficha: las averías abiertas arriba y lo último que se le ha hecho,
 * con «Ver todo». Vacío, explica qué se apunta.
 */
export function HistoryBlock({
  events,
  insured,
  vehicleId,
  today,
}: {
  events: VehicleEvent[]
  /** Tiene un seguro que cuenta en los gastos: el historial completo enseña algo aunque no haya apuntes. */
  insured: boolean
  vehicleId: string
  today: string
}) {
  const open = events.filter(isOpenFault)
  const rest = events.filter((e) => !isOpenFault(e))
  // «Lo que se le ha hecho»: los repostajes y las lecturas ya se ven en los kilómetros (y en «Ver todo»);
  // solo salen aquí si no hay otra cosa.
  const done = rest.filter((e) => e.type !== 'fuel' && e.type !== 'odometer')
  const recent = (done.length ? done : rest).slice(0, RECENT)
  return (
    <section className="block" aria-labelledby="history-title">
      <SectionHeader
        id="history-title"
        action={
          events.length > 0 || insured ? (
            <Link to={`/vehiculos/${vehicleId}/historial`} className="section-link">
              Ver todo
            </Link>
          ) : undefined
        }
      >
        Historial
      </SectionHeader>
      {events.length === 0 ? (
        <p className="section-note">Revisiones, averías, ITV, repostajes, lecturas de kilómetros… Pulsa «Apuntar» y queda aquí, con su factura.</p>
      ) : (
        <ListGroup label="Historial">
          {[...open, ...recent].map((e) => (
            <EventRow key={e.id} e={e} vehicleId={vehicleId} today={today} />
          ))}
        </ListGroup>
      )}
    </section>
  )
}
