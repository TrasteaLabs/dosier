import { useEffect, useId, useRef, useState } from 'react'
import { useLocation, useNavigate, useNavigationType } from 'react-router'
import { formatMoney } from '../../core/format'
import type { LinkTarget } from '../../core/modules/types'
import { refKey } from '../../core/links'
import { Button, Card, IconButton, ListItem, SectionHeader } from '../../core/ui/components'
import { copyText } from '../../core/ui/editSheets'
import { PaperThumb } from '../../core/ui/PaperThumb'
import { Sheet } from '../../core/ui/Sheet'
import { useSnackbar } from '../../core/ui/Snackbar'
import { Icon } from '../../core/ui/symbols/Icon'
import { coverageLabel, yearlyCents, yearlyChange, type InsuranceTerm } from './insurance'
import { changeText, phoneToCall, premiumText, termHeadline } from './insurancePapers'
import { KeyDate } from './VehiclesScreen'

/** `/vehiculos/<id>#seguro` abre la ficha en este bloque. */
export const INSURANCE_ANCHOR = 'seguro'
/** Lo que se espera a que la ficha termine de colocarse, y lo que lo corta antes. */
const SETTLE_MS = 3_000
const TOUCHED = ['pointerdown', 'wheel', 'keydown'] as const

const PaperRow = ({ paper }: { paper: LinkTarget }) => (
  <ListItem to={paper.to} leading={<PaperThumb file={paper.thumb} icon={paper.icon} tone="primary" />} headline={paper.title} supporting={paper.subtitle} chevron />
)

/**
 * El bloque «Seguro» de la ficha (encargo 007): lo que cubre y lo que cuesta el vigente, su papel y «Renovar»; dentro,
 * los años anteriores con lo que subió o bajó cada uno. Sin datos no se pinta.
 */
export function InsuranceBlock({
  terms,
  papers,
  today,
  onEdit,
  onRenew,
}: {
  /** Del vigente al más antiguo. */
  terms: InsuranceTerm[]
  /** Los papeles de cada periodo, por su id. */
  papers: Record<string, LinkTarget[]>
  today: string
  onEdit: (id: string) => void
  onRenew: () => void
}) {
  const snackbar = useSnackbar()
  const id = useId()
  const [showOld, setShowOld] = useState(false)
  const section = useRef<HTMLElement>(null)
  const linked = useLocation().hash === `#${INSURANCE_ANCHOR}`
  // Al volver atrás no se mueve: la ficha recuerda dónde estaba.
  const goTo = useNavigationType() !== 'POP' && linked
  useEffect(() => {
    if (!goTo) return
    const align = () => section.current?.scrollIntoView?.({ block: 'start' })
    align()
    if (typeof ResizeObserver === 'undefined') return
    // La foto de arriba llega después y empuja el bloque: se vuelve a colocar, salvo que ya se haya tocado la pantalla.
    const observer = new ResizeObserver(align)
    const stop = () => {
      observer.disconnect()
      clearTimeout(timer)
      for (const e of TOUCHED) window.removeEventListener(e, stop, true)
    }
    const timer = setTimeout(stop, SETTLE_MS)
    for (const e of TOUCHED) window.addEventListener(e, stop, true)
    observer.observe(document.body)
    return stop
  }, [goTo])
  const [current, ...old] = terms
  if (!current) return null

  const yearly = yearlyCents(current)
  const eachTime = current.paymentFrequency && current.paymentFrequency !== 'yearly' ? premiumText(current) : null
  const coverage = [coverageLabel(current.coverage), current.excessCents ? `franquicia de ${formatMoney(current.excessCents)}` : null].filter(Boolean).join(' · ')
  const change = changeText(yearlyChange(current, old[0]))
  const phone = phoneToCall(current.assistancePhone)
  const currentPapers = papers[current.id] ?? []

  return (
    <section ref={section} className="block insurance-block" aria-labelledby={`${id}-title`}>
      <SectionHeader id={`${id}-title`} action={<IconButton icon="edit" label="Corregir el seguro" onClick={() => onEdit(current.id)} />}>
        Seguro
      </SectionHeader>
      <Card className="insurance">
        {(current.insurer || coverage || yearly != null) && (
          <div className="insurance__head">
            {(current.insurer || coverage) && (
              <p className="insurance__who">
                {current.insurer && <span className="insurance__insurer">{current.insurer}</span>}
                {coverage && <span className="insurance__detail">{coverage}</span>}
              </p>
            )}
            {yearly != null && (
              <p className="insurance__cost">
                <span className="insurance__yearly tnum">{formatMoney(yearly)} al año</span>
                {eachTime && <span className="insurance__detail tnum">{eachTime}</span>}
                {change && <span className="insurance__detail tnum">{change}</span>}
              </p>
            )}
          </div>
        )}

        <KeyDate label="Hasta" date={current.endsOn} today={today} onClick={() => onEdit(current.id)} />

        {(current.policyNumber || current.assistancePhone || current.notes) && (
          <dl className="insurance__rows">
            {current.policyNumber && (
              <div className="insurance__row">
                <dt>Póliza</dt>
                <dd>
                  <span className="insurance__value tnum">{current.policyNumber}</span>
                  <IconButton
                    icon="content_copy"
                    label="Copiar el número de póliza"
                    onClick={async () => snackbar((await copyText(current.policyNumber!)) ? 'Número de póliza copiado' : 'No se pudo copiar')}
                  />
                </dd>
              </div>
            )}
            {current.assistancePhone && (
              <div className="insurance__row">
                <dt>Asistencia</dt>
                <dd>
                  <span className="insurance__value tnum">{current.assistancePhone}</span>
                  {phone && (
                    <a
                      className="icon-btn icon-btn--tonal"
                      href={`tel:${phone}`}
                      aria-label={`Llamar a asistencia, ${current.assistancePhone}`}
                      title="Llamar a asistencia"
                    >
                      <Icon name="call" size="l" />
                    </a>
                  )}
                </dd>
              </div>
            )}
            {current.notes && (
              <div className="insurance__row">
                <dt>Notas</dt>
                <dd className="insurance__notes">{current.notes}</dd>
              </div>
            )}
          </dl>
        )}

        {currentPapers.length > 0 && (
          <ul className="insurance__list" aria-label="El papel de este seguro">
            {currentPapers.map((p) => (
              <PaperRow key={refKey(p.ref)} paper={p} />
            ))}
          </ul>
        )}

        <Button variant="tonal" icon="event_available" className="insurance__renew" onClick={onRenew}>
          Renovar
        </Button>

        {old.length > 0 && (
          <>
            <button type="button" className="insurance__more" aria-expanded={showOld} aria-controls={`${id}-old`} onClick={() => setShowOld((s) => !s)}>
              <span>Años anteriores</span>
              <Icon name="expand_more" size="m" />
            </button>
            <ul id={`${id}-old`} className="insurance__list" aria-label="Años anteriores" hidden={!showOld}>
              {old.map((t, i) => (
                <OldTerm key={t.id} term={t} previous={old[i + 1]} papers={papers[t.id] ?? []} onEdit={() => onEdit(t.id)} />
              ))}
            </ul>
          </>
        )}
      </Card>
    </section>
  )
}

/** Un año anterior en una línea: hasta cuándo, lo que costó, la diferencia con el de antes y su papel. */
function OldTerm({ term, previous, papers, onEdit }: { term: InsuranceTerm; previous: InsuranceTerm | undefined; papers: LinkTarget[]; onEdit: () => void }) {
  const navigate = useNavigate()
  const [choosing, setChoosing] = useState(false)
  const yearly = yearlyCents(term)
  const headline = termHeadline(term)
  const supporting = [term.insurer, changeText(yearlyChange(term, previous))].filter(Boolean).join(' · ')
  return (
    <>
      <ListItem
        headline={headline}
        supporting={
          <>
            {supporting}
            {/* Con la letra muy grande, el importe baja a la línea, como en el historial. */}
            {yearly != null && (
              <span className="event-row__cost-inline tnum">
                {supporting && ' · '}
                {formatMoney(yearly)}
              </span>
            )}
          </>
        }
        trailing={yearly != null ? <span className="event-row__cost tnum">{formatMoney(yearly)}</span> : undefined}
        onClick={onEdit}
        action={
          papers.length > 0 ? (
            <IconButton icon="description" label={`Ver el papel del seguro. ${headline}`} onClick={() => (papers.length === 1 ? navigate(papers[0].to) : setChoosing(true))} />
          ) : undefined
        }
      />
      <Sheet open={choosing} onClose={() => setChoosing(false)} title={headline}>
        <ul className="sheet-list">
          {papers.map((p) => (
            <PaperRow key={refKey(p.ref)} paper={p} />
          ))}
        </ul>
      </Sheet>
    </>
  )
}
