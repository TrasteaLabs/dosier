import { ICON_LABELS, iconFor } from './icons'
import { Icon } from './symbols/Icon'
import './pickers.css'

/** Rejilla de iconos para elegir uno (habitaciones, categorías). */
export function IconPicker({ icons, value, onChange, label }: { icons: string[]; value: string; onChange: (v: string) => void; label: string }) {
  return (
    <div className="icon-picker" role="radiogroup" aria-label={label}>
      {icons.map((name) => {
        const selected = name === value
        return (
          <button
            key={name}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={ICON_LABELS[name] ?? name}
            className={`icon-picker__item${selected ? ' icon-picker__item--selected' : ''}`}
            onClick={() => onChange(name)}
          >
            <Icon name={iconFor(name)} size="l" filled={selected} />
          </button>
        )
      })}
    </div>
  )
}
