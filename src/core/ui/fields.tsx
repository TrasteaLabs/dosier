import { useId, useState, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from 'react'
import { ListItem } from './components'
import { Sheet } from './Sheet'
import { Icon } from './symbols/Icon'

interface FieldChrome {
  label: string
  supporting?: ReactNode
  error?: string
  /** Texto fijo al final del campo, p. ej. «€» o «km». */
  suffix?: string
  /** Sugerencias para autocompletar. */
  suggestions?: string[]
}

function Chrome({ id, label, supporting, error, children, filled }: FieldChrome & { id: string; children: ReactNode; filled: boolean }) {
  const helpId = `${id}-help`
  return (
    <div className={`field${error ? ' field--error' : ''}${filled ? ' field--filled' : ''}`}>
      <label htmlFor={id} className="field__label">
        {label}
      </label>
      {children}
      {(error || supporting) && (
        <p id={helpId} className="field__supporting" role={error ? 'alert' : undefined}>
          {error ?? supporting}
        </p>
      )}
    </div>
  )
}

export function TextField({
  label,
  supporting,
  error,
  suffix,
  suggestions,
  value,
  className,
  ...rest
}: FieldChrome & Omit<InputHTMLAttributes<HTMLInputElement>, 'value'> & { value: string }) {
  const id = useId()
  const listId = suggestions?.length ? `${id}-list` : undefined
  return (
    <Chrome id={id} label={label} supporting={supporting} error={error} filled={value !== '' || rest.type === 'date'}>
      <div className="field__box">
        <input
          id={id}
          value={value}
          className={className ? `field__input ${className}` : 'field__input'}
          aria-invalid={error ? true : undefined}
          aria-describedby={error || supporting ? `${id}-help` : undefined}
          list={listId}
          autoComplete="off"
          {...rest}
        />
        {suffix && (
          <span className="field__suffix" aria-hidden>
            {suffix}
          </span>
        )}
      </div>
      {listId && (
        <datalist id={listId}>
          {suggestions!.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
      )}
    </Chrome>
  )
}

export function TextArea({ label, supporting, error, value, ...rest }: FieldChrome & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'value'> & { value: string }) {
  const id = useId()
  return (
    <Chrome id={id} label={label} supporting={supporting} error={error} filled={value !== ''}>
      <div className="field__box">
        <textarea id={id} value={value} className="field__input field__input--multiline" rows={3} {...rest} />
      </div>
    </Chrome>
  )
}

/**
 * Elegir entre varias opciones (carpeta, persona, tipo…): el campo abre una hoja con la lista, la elegida marcada
 * (DESIGN.md › Hoja). `onChange` recibe `{ target: { value } }`, como el de un <select>.
 */
export function SelectField({
  label,
  supporting,
  options,
  value,
  onChange,
  disabled,
}: FieldChrome & {
  value: string
  options: { value: string; label: string }[]
  onChange: (e: { target: { value: string } }) => void
  disabled?: boolean
}) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const current = options.find((o) => o.value === value)
  return (
    <Chrome id={id} label={label} supporting={supporting} filled>
      <div className="field__box">
        <button
          type="button"
          id={id}
          className="field__input field__input--select"
          aria-haspopup="dialog"
          aria-describedby={supporting ? `${id}-help` : undefined}
          disabled={disabled}
          onClick={() => setOpen(true)}
        >
          {current?.label ?? ''}
        </button>
        <Icon name="expand_more" size="m" className="field__select-icon" />
      </div>
      <Sheet open={open} onClose={() => setOpen(false)} title={label.replace(/\s*\*$/, '')}>
        <ul className="sheet-list">
          {options.map((o) => (
            <ListItem
              key={o.value}
              headline={o.label}
              trailing={o.value === value ? <Icon name="check" size="l" label="Elegida" /> : undefined}
              onClick={() => {
                setOpen(false)
                if (o.value !== value) onChange({ target: { value: o.value } })
              }}
            />
          ))}
        </ul>
      </Sheet>
    </Chrome>
  )
}
