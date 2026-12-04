import { ECO_LABELS, type EcoLabel } from './repo'

export const ecoLabelName = (v: EcoLabel | null | undefined) => {
  if (!v) return null
  if (v === 'none') return 'Sin etiqueta ambiental'
  return `Etiqueta ambiental ${ECO_LABELS.find((l) => l.value === v)?.label ?? ''}`
}

/**
 * Distintivo ambiental de la DGT dibujado como un círculo con su color y su letra.
 * Los colores son los oficiales (fijos en claro y en oscuro): ver --eco-* en tokens.css.
 */
export function EcoBadge({ label, size = 40, decorative = false }: { label: EcoLabel | null | undefined; size?: number; decorative?: boolean }) {
  if (!label || label === 'none') return null
  const text = label === 'zero' ? '0' : label === 'eco' ? 'ECO' : label.toUpperCase()
  return (
    <svg
      className={`eco-badge eco-badge--${label}`}
      width={size}
      height={size}
      viewBox="0 0 40 40"
      role={decorative ? undefined : 'img'}
      aria-hidden={decorative || undefined}
      aria-label={decorative ? undefined : ecoLabelName(label)!}
    >
      {label === 'eco' ? (
        <>
          <path d="M20 1a19 19 0 0 0 0 38z" className="eco-badge__a" />
          <path d="M20 1a19 19 0 0 1 0 38z" className="eco-badge__b" />
        </>
      ) : (
        <circle cx="20" cy="20" r="19" className="eco-badge__a" />
      )}
      <text x="20" y="20" dy="0.36em" textAnchor="middle" className="eco-badge__text" fontSize={label === 'eco' ? 12 : 22}>
        {text}
      </text>
    </svg>
  )
}
