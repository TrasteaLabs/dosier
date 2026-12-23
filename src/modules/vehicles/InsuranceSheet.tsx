import { useEffect, useRef, useState } from 'react'
import { formatMoney, moneyInput, parseMoney } from '../../core/format'
import { refKey } from '../../core/links'
import type { QuickFile } from '../../core/modules/types'
import { useDbMutation, useServices } from '../../core/services'
import { PaperPicker } from '../../core/ui/AttachmentsSection'
import { CapturedFile, CapturedRow, CaptureHow, fromPicked } from '../../core/ui/capture'
import { Button, Chip } from '../../core/ui/components'
import { SelectField, TextArea, TextField } from '../../core/ui/fields'
import { pickPapers, scannerNotReady, type HowToPick } from '../../core/ui/pickers'
import { useRecoverable } from '../../core/ui/recover'
import { Sheet } from '../../core/ui/Sheet'
import { useSnackbar } from '../../core/ui/Snackbar'
import { addYears } from '../../core/util'
import { COVERAGES, FREQUENCIES, yearlyCents, type Coverage, type InsuranceInput, type InsuranceTerm, type PaymentFrequency } from './insurance'
import { premiumText, saveTerm, type ExistingPaper } from './insurancePapers'
import type { Vehicle } from './repo'

export type InsuranceMode = 'new' | 'renew' | 'edit'

type Values = Record<'endsOn' | 'insurer' | 'premium' | 'frequency' | 'policy' | 'coverage' | 'excess' | 'phone' | 'startsOn' | 'notes', string>

const TITLE: Record<InsuranceMode, string> = { new: 'Seguro', renew: 'Renovar el seguro', edit: 'Corregir el seguro' }
const SAVED: Record<InsuranceMode, string> = { new: 'Seguro guardado', renew: 'Seguro renovado', edit: 'Seguro corregido' }

/** Un año más desde que acaba; si ya hace más de un año de eso, desde hoy. */
export const oneYearMore = (until: string | null, today: string) => addYears(until && addYears(until, 1) >= today ? until : today, 1)

/** Con qué se abre la hoja. Al renovar, lo del vigente que no suele cambiar, un año más y la cuota por escribir. */
function startValues(mode: InsuranceMode, term: InsuranceTerm | null, today: string): Values {
  const t = mode === 'new' ? null : term
  const renew = mode === 'renew'
  return {
    endsOn: renew ? oneYearMore(t?.endsOn ?? null, today) : (t?.endsOn ?? ''),
    insurer: t?.insurer ?? '',
    premium: renew ? '' : moneyInput(t?.premiumCents ?? null),
    frequency: t?.paymentFrequency ?? 'yearly',
    policy: t?.policyNumber ?? '',
    coverage: t?.coverage ?? '',
    excess: moneyInput(t?.excessCents ?? null),
    phone: t?.assistancePhone ?? '',
    startsOn: renew ? '' : (t?.startsOn ?? ''),
    notes: renew ? '' : (t?.notes ?? ''),
  }
}

const inputOf = (v: Values): InsuranceInput => ({
  endsOn: v.endsOn || null,
  insurer: v.insurer,
  premiumCents: v.premium.trim() ? parseMoney(v.premium) : null,
  paymentFrequency: v.frequency as PaymentFrequency,
  policyNumber: v.policy,
  coverage: (v.coverage || null) as Coverage | null,
  excessCents: v.excess.trim() ? parseMoney(v.excess) : null,
  assistancePhone: v.phone,
  startsOn: v.startsOn || null,
  notes: v.notes,
})

/**
 * La hoja del seguro (encargo 007): apuntarlo, renovarlo o corregir un periodo. Todo es opcional, y el papel se añade
 * en el mismo paso. Renovar guarda un periodo nuevo y no toca el anterior.
 */
export function InsuranceSheet(props: {
  open: boolean
  onClose: () => void
  mode: InsuranceMode
  vehicle: Vehicle
  /** El vigente al renovar; el que se corrige al corregir. */
  term: InsuranceTerm | null
  insurers: string[]
  today: string
  onDelete?: (term: InsuranceTerm) => void
}) {
  const { view, close, finish } = useRecoverable(props)
  const { open, mode, vehicle, term, insurers, today, onDelete } = view
  const { modules } = useServices()
  const snackbar = useSnackbar()
  const [values, setValues] = useState<Values>(() => startValues(mode, term, today))
  const [files, setFiles] = useState<QuickFile[]>([])
  const [existing, setExisting] = useState<ExistingPaper[]>([])
  const [linking, setLinking] = useState(false)
  const [showAll, setShowAll] = useState(false)
  const [errors, setErrors] = useState<Partial<Record<keyof Values, string>>>({})
  const [busy, setBusy] = useState(false)
  /** Eligiendo un papel o preparándolo: hasta que llegue no se guarda sin él. */
  const [preparing, setPreparing] = useState(false)
  const started = useRef('')

  useEffect(() => {
    if (!props.open) return
    const start = startValues(props.mode, props.term, props.today)
    started.current = JSON.stringify(start)
    setValues(start)
    setFiles([])
    setExisting([])
    setShowAll(false)
    setErrors({})
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al abrir: un dato que cambie detrás no borra lo escrito
  }, [props.open])

  const set = (k: keyof Values) => (v: string) => setValues((s) => ({ ...s, [k]: v }))
  const save = useDbMutation(saveTerm, null)
  const withPapers = modules.some((m) => m.papers)

  async function capture(how: HowToPick) {
    if (preparing) return
    // Desde que se elige: la galería también tarda en entregar las fotos, y sin avisar.
    setPreparing(true)
    try {
      const picked = await pickPapers(how, () => snackbar('Preparando la foto…'))
      if (picked.length) setFiles((f) => [...f, ...picked.map(fromPicked)])
    } catch (e) {
      snackbar(scannerNotReady(e) ?? 'No se pudo abrir el archivo')
    } finally {
      setPreparing(false)
    }
  }

  async function submit() {
    if (busy || preparing) return
    const next: typeof errors = {}
    for (const k of ['premium', 'excess'] as const) if (values[k].trim() && parseMoney(values[k]) === null) next[k] = 'Escribe un importe, por ejemplo 239,90'
    const { frequency: _, ...written } = values
    if (values.startsOn && values.endsOn && values.startsOn > values.endsOn) next.endsOn = 'Acaba antes de empezar: mira las dos fechas'
    else if (mode === 'renew' && !values.endsOn) next.endsOn = 'Elige hasta cuándo te cubre'
    else if (!Object.values(written).some((v) => v.trim()) && !files.length && !existing.length) next.endsOn = 'Pon al menos un dato: con la fecha basta'
    setErrors(next)
    if (Object.keys(next).length) return
    setBusy(true)
    try {
      await save.mutateAsync({ vehicle, id: mode === 'edit' ? term!.id : null, input: inputOf(values), files, existing })
      finish()
      snackbar(SAVED[mode])
    } catch {
      snackbar('No se pudo guardar')
    } finally {
      setBusy(false)
    }
  }

  const input = inputOf(values)
  const yearly = input.premiumCents != null && input.paymentFrequency !== 'yearly' ? yearlyCents({ premiumCents: input.premiumCents, paymentFrequency: input.paymentFrequency! }) : null
  const previous = mode === 'renew' && term ? premiumText(term) : null
  const premiumHelp = [yearly != null && `Sale a ${formatMoney(yearly)} al año`, previous && `La anterior, ${previous}`].filter(Boolean).join('. ')
  const all = showAll || mode === 'edit'
  // Lo que ya está escrito se ve siempre: lo que se guarda, se ve.
  const showExcess = values.coverage === 'comprehensive' || !!values.excess.trim()
  const initialValues = started.current

  return (
    <>
      <Sheet
        open={open}
        onClose={() => {
          // Guardando o preparando una foto no se cierra: se quedaría fuera.
          if (busy || preparing) return
          close(JSON.stringify(values) !== started.current || files.length > 0 || existing.length > 0, () => {
            setValues(values)
            setFiles(files)
            setExisting(existing)
            setShowAll(showAll)
            started.current = initialValues
          })
        }}
        title={TITLE[mode]}
        footer={
          <div className="add-sheet__actions">
            {mode === 'edit' && term && onDelete && (
              <Button
                variant="text"
                className="btn--text-danger edit-sheet__remove"
                disabled={busy || preparing}
                onClick={() => {
                  finish()
                  onDelete(term)
                }}
              >
                Borrar
              </Button>
            )}
            <Button variant="filled" onClick={submit} disabled={busy || preparing}>
              Guardar
            </Button>
          </div>
        }
      >
        <form
          className="form"
          onSubmit={(e) => {
            e.preventDefault()
            void submit()
          }}
        >
          <TextField label="Hasta" type="date" value={values.endsOn} error={errors.endsOn} onChange={(e) => set('endsOn')(e.target.value)} />
          {mode === 'new' && (
            <div className="chip-row" role="group" aria-label="Atajos de «Hasta»">
              <Chip selected={values.endsOn === oneYearMore(null, today)} onClick={() => set('endsOn')(oneYearMore(null, today))}>
                Un año desde hoy
              </Chip>
            </div>
          )}
          <TextField label="Aseguradora" value={values.insurer} suggestions={insurers} onChange={(e) => set('insurer')(e.target.value)} />
          <TextField
            label="Cuota"
            inputMode="decimal"
            suffix="€"
            supporting={premiumHelp || 'Lo que pagas cada vez'}
            value={values.premium}
            error={errors.premium}
            onChange={(e) => set('premium')(e.target.value)}
          />
          <SelectField label="Cada cuánto se paga" value={values.frequency} options={FREQUENCIES} onChange={(e) => set('frequency')(e.target.value)} />
          <SelectField
            label="Cobertura"
            value={values.coverage}
            options={[{ value: '', label: 'Sin indicar' }, ...COVERAGES]}
            onChange={(e) => set('coverage')(e.target.value)}
          />
          {showExcess && (
            <TextField
              label="Franquicia"
              inputMode="decimal"
              suffix="€"
              supporting="Lo que pones tú en cada arreglo"
              value={values.excess}
              error={errors.excess}
              onChange={(e) => set('excess')(e.target.value)}
            />
          )}
          <TextField label="Número de póliza" className="mono" value={values.policy} onChange={(e) => set('policy')(e.target.value)} />
          <TextField label="Teléfono de asistencia" inputMode="tel" value={values.phone} onChange={(e) => set('phone')(e.target.value)} />

          {withPapers && (
            <fieldset className="insurance-paper">
              <legend className="insurance-paper__legend">{mode === 'renew' ? 'El papel de la renovación' : 'El papel del seguro'}</legend>
              {(files.length > 0 || existing.length > 0) && (
                <ul className="add-sheet__captured" aria-label="Papeles que se van a guardar">
                  {files.map((f, i) => (
                    <CapturedFile key={i} file={f} onRemove={() => setFiles((c) => c.filter((_, j) => j !== i))} />
                  ))}
                  {existing.map((p) => (
                    <CapturedRow
                      key={refKey(p.ref)}
                      icon={p.icon}
                      name={p.title}
                      removeLabel={`Quitar ${p.title}`}
                      onRemove={() => setExisting((c) => c.filter((x) => x !== p))}
                    />
                  ))}
                </ul>
              )}
              <CaptureHow onPick={capture} />
              <Button variant="text" icon="link" className="align-start" onClick={() => setLinking(true)}>
                Uno que ya está en Documentos
              </Button>
            </fieldset>
          )}

          {(all || values.startsOn) && <TextField label="Desde" type="date" value={values.startsOn} onChange={(e) => set('startsOn')(e.target.value)} />}
          {(all || values.notes) && <TextArea label="Notas" value={values.notes} onChange={(e) => set('notes')(e.target.value)} />}
          {!all && (
            <Button variant="text" icon="add" className="align-start" onClick={() => setShowAll(true)}>
              Más datos
            </Button>
          )}
          <button type="submit" hidden />
        </form>
      </Sheet>
      <PaperPicker
        open={open && linking}
        onClose={() => setLinking(false)}
        taken={new Set(existing.map((p) => refKey(p.ref)))}
        onPick={(p) => {
          setLinking(false)
          setExisting((c) => [...c, p])
        }}
      />
    </>
  )
}
