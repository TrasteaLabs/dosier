import type { ReactNode } from 'react'
import { Icon } from './symbols/Icon'
import { TAG_COLORS, type TagColor } from '../colors'

export const TAG_COLOR_LABELS: Record<TagColor, string> = {
  blue: 'Azul',
  green: 'Verde',
  orange: 'Naranja',
  pink: 'Rosa',
  purple: 'Morado',
  teal: 'Turquesa',
  yellow: 'Amarillo',
  red: 'Rojo',
}

/** Fila de colores de etiqueta para elegir uno (personas, carpetas). */
export function ColorPicker({ value, onChange, label }: { value: TagColor; onChange: (c: TagColor) => void; label: string }) {
  return (
    <div className="color-picker" role="radiogroup" aria-label={label}>
      {TAG_COLORS.map((c) => (
        <button
          key={c}
          type="button"
          role="radio"
          aria-checked={c === value}
          aria-label={TAG_COLOR_LABELS[c]}
          className={`color-picker__item tag-color--${c}`}
          onClick={() => onChange(c)}
        >
          {c === value && <Icon name="check" size="m" />}
        </button>
      ))}
    </div>
  )
}

/** Etiqueta con el color de una persona o carpeta. */
export function ColorTag({ color, children }: { color: TagColor; children: ReactNode }) {
  return <span className={`tag tag-color--${color}`}>{children}</span>
}
