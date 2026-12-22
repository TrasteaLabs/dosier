import { useEffect, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { Link } from 'react-router'
import { Icon as Symbol, type IconName } from './symbols/Icon'
import { ICON_CODEPOINTS } from './symbols/codepoints.gen'

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

/* ─────────── Botones ─────────── */

type ButtonVariant = 'filled' | 'tonal' | 'outlined' | 'text'

export function Button({
  variant = 'filled',
  icon,
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; icon?: IconName }) {
  return (
    <button type="button" className={cx('btn', `btn--${variant}`, icon && 'btn--icon', className)} {...rest}>
      {icon && <Symbol name={icon} size="s" />}
      <span>{children}</span>
    </button>
  )
}

export function IconButton({
  icon,
  label,
  variant = 'standard',
  className,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { icon: IconName; label: string; variant?: 'standard' | 'tonal' | 'filled' }) {
  return (
    <button type="button" aria-label={label} title={label} className={cx('icon-btn', `icon-btn--${variant}`, className)} {...rest}>
      <Symbol name={icon} size="l" />
    </button>
  )
}

/** true mientras se baja por la página: lo que flota encima se aparta. Vuelve al subir un poco, o al llegar al final. */
function useScrollingDown() {
  const [down, setDown] = useState(false)
  useEffect(() => {
    let last = window.scrollY
    const onScroll = () => {
      const y = window.scrollY
      const moved = y - last
      const atEnd = y + window.innerHeight >= document.documentElement.scrollHeight - FAB_STEP
      // Un salto es volver a donde se estaba, no alguien leyendo hacia abajo.
      const jump = Math.abs(moved) > window.innerHeight / 2
      if (y <= FAB_STEP || atEnd || jump) setDown(false)
      else if (Math.abs(moved) < FAB_STEP) return
      else setDown(moved > 0)
      last = y
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])
  return down
}
/** Lo que hay que desplazarse para que cuente (un dedo apoyado tiembla unos píxeles). */
const FAB_STEP = 8

/** Botón flotante, con icono y texto. Se aparta al bajar para no tapar lo que se lee; al final de la página hay sitio para él. */
export function Fab({ icon, label, onClick, to }: { icon: IconName; label: string; onClick?: () => void; to?: string }) {
  const away = useScrollingDown()
  const className = cx('fab', away && 'fab--away')
  const content = (
    <>
      <Symbol name={icon} size="l" />
      <span>{label}</span>
    </>
  )
  return to ? (
    <Link to={to} className={className}>
      {content}
    </Link>
  ) : (
    <button type="button" className={className} onClick={onClick}>
      {content}
    </button>
  )
}

/* ─────────── Listas ─────────── */

export function ListGroup({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <ul className="list-group" aria-label={label}>
      {children}
    </ul>
  )
}

export interface ListItemProps {
  headline: ReactNode
  supporting?: ReactNode
  /** Icono (en su losa tonal) o cualquier nodo. */
  leading?: IconName | ReactNode
  leadingTone?: 'primary' | 'secondary' | 'tertiary' | 'warning' | 'error' | 'neutral'
  trailing?: ReactNode
  to?: string
  /** Enlace fuera de la app: se abre en el navegador del móvil. */
  href?: string
  onClick?: () => void
  /** Dado de baja: se muestra atenuado. */
  muted?: boolean
  chevron?: boolean
  /** Botón propio de la fila (sus opciones), al lado de lo que se toca y no dentro. */
  action?: ReactNode
}

export function ListItem({ headline, supporting, leading, leadingTone = 'secondary', trailing, to, href, onClick, muted, chevron, action }: ListItemProps) {
  const isIcon = typeof leading === 'string' && Object.hasOwn(ICON_CODEPOINTS, leading)
  const body = (
    <>
      {leading != null &&
        (isIcon ? (
          <span className={cx('list-item__lead', `tone--${leadingTone}`)} aria-hidden>
            <Symbol name={leading as IconName} size="l" />
          </span>
        ) : (
          <span className="list-item__lead-raw">{leading as ReactNode}</span>
        ))}
      <span className="list-item__text">
        <span className="list-item__headline">{headline}</span>
        {supporting != null && supporting !== '' && <span className="list-item__supporting">{supporting}</span>}
      </span>
      {trailing != null && <span className="list-item__trailing">{trailing}</span>}
      {chevron && <Symbol name="chevron_right" size="m" className="list-item__chevron" />}
      {href && <Symbol name="open_in_new" size="m" className="list-item__chevron" />}
    </>
  )
  const cls = cx('list-item', (to || href || onClick) && 'list-item--interactive', muted && 'list-item--muted')
  return (
    <li className={action ? 'list-row' : undefined}>
      {href ? (
        <a href={href} target="_blank" rel="noreferrer noopener" className={cls}>
          {body}
        </a>
      ) : to ? (
        <Link to={to} className={cls}>
          {body}
        </Link>
      ) : onClick ? (
        <button type="button" className={cls} onClick={onClick}>
          {body}
        </button>
      ) : (
        <div className={cls}>{body}</div>
      )}
      {action}
    </li>
  )
}

/* ─────────── Contenedores ─────────── */

export function Card({ children, variant = 'filled', className }: { children: ReactNode; variant?: 'filled' | 'outlined' | 'tonal'; className?: string }) {
  return <section className={cx('card', `card--${variant}`, className)}>{children}</section>
}

export function SectionHeader({ children, action, id, to }: { children: ReactNode; action?: ReactNode; id?: string; /** Pantalla con todo lo de esta sección. */ to?: string }) {
  return (
    <div className="section-header">
      <h2 id={id}>
        {to ? (
          <Link to={to} className="section-header__link">
            <span>{children}</span>
            <Symbol name="chevron_right" size="m" />
          </Link>
        ) : (
          children
        )}
      </h2>
      {action}
    </div>
  )
}

export function EmptyState({ icon, title, children, action }: { icon: IconName; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty-state">
      <span className="empty-state__icon" aria-hidden>
        <Symbol name={icon} size="xl" />
      </span>
      <h2>{title}</h2>
      {children && <p>{children}</p>}
      {action}
    </div>
  )
}

/* ─────────── Interruptor ─────────── */

/**
 * Fila con interruptor de Material 3 (el de Android, no el de iPhone): toda la fila se pulsa.
 * El pulgar crece al encenderlo y lleva la marca.
 */
export function SwitchRow({
  label,
  supporting,
  checked,
  disabled,
  onChange,
}: {
  label: string
  supporting?: ReactNode
  checked: boolean
  disabled?: boolean
  onChange: (next: boolean) => void
}) {
  return (
    <button type="button" role="switch" aria-checked={checked} className="switch-row" disabled={disabled} onClick={() => onChange(!checked)}>
      <span className="switch-row__text">
        <span className="switch-row__label">{label}</span>
        {supporting != null && <span className="switch-row__supporting">{supporting}</span>}
      </span>
      <span className="switch" aria-hidden>
        <span className="switch__thumb">{checked && <Symbol name="check" size="s" />}</span>
      </span>
    </button>
  )
}

/* ─────────── Chips, segmentos, etiquetas ─────────── */

export function Chip({
  selected,
  onClick,
  icon,
  children,
}: {
  selected?: boolean
  onClick?: () => void
  icon?: IconName
  children: ReactNode
}) {
  return (
    <button type="button" className={cx('chip', selected && 'chip--selected')} aria-pressed={selected} onClick={onClick}>
      {icon && <Symbol name={icon} size="s" filled={selected} />}
      {children}
    </button>
  )
}

export function SegmentedButton<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: { value: T; label: string; icon?: IconName }[]
  value: T
  onChange: (v: T) => void
  label: string
}) {
  return (
    <div className="segmented" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          className={cx('segmented__item', o.value === value && 'segmented__item--selected')}
          onClick={() => onChange(o.value)}
        >
          {o.icon && <Symbol name={o.icon} size="s" filled={o.value === value} />}
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Tag({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'primary' | 'warning' | 'error' | 'tertiary' }) {
  return <span className={cx('tag', `tone--${tone}`)}>{children}</span>
}

export function ProgressBar({ value, label, tone = 'primary' }: { value: number; label: string; tone?: 'primary' | 'warning' | 'error' }) {
  const pct = Math.round(Math.min(1, Math.max(0, value)) * 100)
  return (
    <div className={cx('progress', `progress--${tone}`)} role="progressbar" aria-label={label} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
      <span style={{ transform: `scaleX(${pct / 100})` }} />
    </div>
  )
}

/** Espera con esqueleto: una cabecera y unas filas del tamaño de lo que viene. El texto es solo para el lector de pantalla. */
export function Skeleton({ label = 'Abriendo', rows = 4 }: { label?: string; rows?: number }) {
  return (
    <div className="skeleton" role="status" aria-busy="true">
      <span className="skeleton__title" aria-hidden />
      {Array.from({ length: rows }, (_, i) => (
        <span key={i} className="skeleton__row" aria-hidden />
      ))}
      <span className="sr-only">{label}</span>
    </div>
  )
}

/** Mientras se lee una lista, con la barra de título ya puesta: el hueco de sus filas. */
export function SkeletonRows({ label = 'Abriendo', rows = 4 }: { label?: string; rows?: number }) {
  return (
    <div className="skeleton skeleton--rows" role="status" aria-busy="true">
      {Array.from({ length: rows }, (_, i) => (
        <span key={i} className="skeleton__row" aria-hidden />
      ))}
      <span className="sr-only">{label}</span>
    </div>
  )
}

/** Fila «etiqueta: valor» de una ficha. */
export function DataRow({ label, children, action }: { label: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="data-row">
      <dt>{label}</dt>
      <dd>{children}</dd>
      {action && <span className="data-row__action">{action}</span>}
    </div>
  )
}

export function DataList({ children }: { children: ReactNode }) {
  return <dl className="data-list">{children}</dl>
}
