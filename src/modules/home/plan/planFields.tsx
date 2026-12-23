import { Chip, SegmentedButton } from '../../../core/ui/components'
import { TextField } from '../../../core/ui/fields'
import type { Source } from './types'
import { meters, metersInput, parseMeters } from './units'

/** Un campo de metros. Entiende coma o punto; de «342» propone «¿3,42 m?» en vez de adivinar. */
export function MeterField({
  label,
  value,
  onChange,
  error,
  supporting,
  autoFocus,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  error?: string
  supporting?: string
  autoFocus?: boolean
}) {
  const parsed = parseMeters(value)
  return (
    <div className="meter-field">
      <TextField label={label} value={value} onChange={(e) => onChange(e.target.value)} error={error} supporting={supporting} suffix="m" inputMode="decimal" autoFocus={autoFocus} />
      {parsed.kind === 'suggest' && <Chip onClick={() => onChange(metersInput(parsed.mm))}>¿{meters(parsed.mm)} m?</Chip>}
    </div>
  )
}

/** Cómo se ha medido. «A ojo» también es un plano o un vídeo: queda por comprobar. */
export function SourceField({ value, onChange }: { value: Source; onChange: (s: Source) => void }) {
  return (
    <SegmentedButton<Source>
      label="Cómo lo has medido"
      // La de costumbre no sale elegida: nadie la ha medido, ni a ojo.
      value={value}
      onChange={onChange}
      options={[
        { value: 'measured', label: 'Con metro', icon: 'straighten' },
        { value: 'estimated', label: 'A ojo', icon: 'visibility' },
      ]}
    />
  )
}
