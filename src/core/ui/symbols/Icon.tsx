import { ICON_CODEPOINTS } from './codepoints.gen'
import type { IconName } from './names'

export type { IconName } from './names'
export type IconSize = 's' | 'm' | 'l' | 'xl'

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

/**
 * Un icono de Material Symbols Rounded (cristal.md §7): contorno en reposo y relleno al elegir (`filled`).
 * Decorativo por defecto (`aria-hidden`); con `label`, una imagen con nombre. El glifo lo pinta `::before` desde
 * `data-glyph` (symbols.css): así no entra en el texto de la página (copiar, buscar, lector de pantalla).
 */
export function Icon({ name, filled, size, label, className }: { name: IconName; filled?: boolean; size?: IconSize; label?: string; className?: string }) {
  const cls = cx('icon', filled && 'icon--filled', size && `icon--${size}`, className)
  const glyph = String.fromCodePoint(ICON_CODEPOINTS[name])
  return label ? (
    <span className={cls} role="img" aria-label={label} data-icon={name} data-glyph={glyph} />
  ) : (
    <span className={cls} aria-hidden="true" data-icon={name} data-glyph={glyph} />
  )
}
