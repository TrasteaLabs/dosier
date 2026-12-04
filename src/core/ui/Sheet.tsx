import { useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useBackHandler } from './back'
import { useLayer } from './layers'
import { useSheetDrag } from './sheetDrag'
import { Icon } from './symbols/Icon'

/**
 * Hoja inferior (cristal.md §3; código de partida: Cuaderno, `Sheet.tsx`): añadir un documento, elegir carpeta,
 * persona o enlace, opciones de una fila. Opaca, sin desenfoque y sin sombra grande. Se cierra con atrás de Android,
 * con Esc, tocando el velo, con «Cerrar» o bajándola con el dedo. El foco entra al abrirla y vuelve al cerrarla.
 */
export function Sheet({
  open,
  onClose,
  title,
  children,
  footer,
  label,
}: {
  open: boolean
  onClose: () => void
  title?: ReactNode
  children: ReactNode
  footer?: ReactNode
  label?: string
}) {
  useBackHandler(open, onClose)
  const ref = useRef<HTMLDivElement>(null)
  const veil = useRef<HTMLDivElement>(null)
  const head = useRef<HTMLDivElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const [mounted, setMounted] = useState(open)
  if (open && !mounted) setMounted(true)
  const leaving = !open && mounted
  useSheetDrag(ref, { head, body, veil, open, onClose, onExited: () => setMounted(false) })
  // Mientras sale, con lo que tenía: quien la abre suele vaciar su contenido al cerrarla.
  const shown = useRef({ title, children, footer })
  if (open) shown.current = { title, children, footer }
  const view = leaving ? shown.current : { title, children, footer }
  useLayer(open, [ref, veil], onClose, () => ref.current)

  if (!mounted) return null
  return createPortal(
    <>
      <div className="sheet-veil" ref={veil} onClick={leaving ? undefined : onClose} />
      <div
        className="sheet glass--opaque"
        inert={leaving || undefined}
        role="dialog"
        aria-modal="true"
        aria-label={label ?? (typeof view.title === 'string' ? view.title : undefined)}
        tabIndex={-1}
        ref={ref}
      >
        <div className="sheet__top" ref={head}>
          <div className="sheet__strip">
            {/* Con título, la hoja ya tiene su «Cerrar»: el asa se queda para el dedo y no se anuncia dos veces. */}
            <button
              type="button"
              className="sheet__grip"
              onClick={onClose}
              aria-label="Bajar la hoja"
              aria-hidden={view.title ? true : undefined}
              tabIndex={view.title ? -1 : undefined}
            >
              <span className="sheet__handle" />
            </button>
          </div>
          {view.title && (
            <div className="sheet__head">
              <h2 className="sheet__title">{view.title}</h2>
              <button type="button" className="icon-btn" onClick={onClose} aria-label="Cerrar">
                <Icon name="close" size="l" />
              </button>
            </div>
          )}
        </div>
        <div className="sheet__body" ref={body}>
          {view.children}
        </div>
        {view.footer && <div className="sheet__foot">{view.footer}</div>}
      </div>
    </>,
    document.body,
  )
}
