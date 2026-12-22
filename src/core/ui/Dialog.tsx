import { createContext, useCallback, useContext, useId, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useBackHandler } from './back'
import { Button } from './components'
import { useLayer } from './layers'
import { Sheet } from './Sheet'

/**
 * Diálogo modal de M3, opaco: atrapa el foco, se cierra con Esc y con el botón «atrás» de Android. Es una capa más
 * (layers.ts) y no un <dialog> nativo, que dejaría inertes los avisos y cualquier hoja que se abra desde él. Con `sheet` es una hoja (Sheet.tsx): los menús de añadir, de elegir y las opciones de una fila.
 */
export function Dialog({
  open,
  onClose,
  title,
  children,
  actions,
  sheet,
}: {
  open: boolean
  onClose: () => void
  title: string
  children?: ReactNode
  actions?: ReactNode
  sheet?: boolean
}) {
  if (sheet)
    return (
      <Sheet open={open} onClose={onClose} title={title} footer={actions}>
        {children}
      </Sheet>
    )
  return <ModalDialog open={open} onClose={onClose} title={title} actions={actions}>{children}</ModalDialog>
}

function ModalDialog({ open, ...rest }: { open: boolean; onClose: () => void; title: string; children?: ReactNode; actions?: ReactNode }) {
  return open ? createPortal(<DialogLayer {...rest} />, document.body) : null
}

function DialogLayer({ onClose, title, children, actions }: { onClose: () => void; title: string; children?: ReactNode; actions?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const titleId = useId()
  useBackHandler(true, onClose)
  useLayer(true, [ref], onClose)

  return (
    <div
      ref={ref}
      className="dialog"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={(e) => {
        // Pulsar fuera del contenido (sobre el velo) cierra.
        if (e.target === ref.current) onClose()
      }}
    >
      <div className="dialog__surface">
        <h2 id={titleId} className="dialog__title">
          {title}
        </h2>
        {children && <div className="dialog__content">{children}</div>}
        {actions && <div className="dialog__actions">{actions}</div>}
      </div>
    </div>
  )
}

/* ─────────── Confirmación ─────────── */

interface ConfirmOptions {
  title: string
  message?: ReactNode
  confirmLabel?: string
  cancelLabel?: string
  destructive?: boolean
}

const ConfirmContext = createContext<(o: ConfirmOptions) => Promise<boolean>>(async () => false)

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<(ConfirmOptions & { resolve: (v: boolean) => void }) | null>(null)
  const confirm = useCallback((o: ConfirmOptions) => new Promise<boolean>((resolve) => setState({ ...o, resolve })), [])
  const close = (v: boolean) => {
    state?.resolve(v)
    setState(null)
  }
  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <Dialog
        open={!!state}
        onClose={() => close(false)}
        title={state?.title ?? ''}
        actions={
          <>
            <Button variant="text" onClick={() => close(false)}>
              {state?.cancelLabel ?? 'Cancelar'}
            </Button>
            <Button variant={state?.destructive ? 'filled' : 'text'} className={state?.destructive ? 'btn--danger' : undefined} onClick={() => close(true)}>
              {state?.confirmLabel ?? 'Aceptar'}
            </Button>
          </>
        }
      >
        {state?.message}
      </Dialog>
    </ConfirmContext.Provider>
  )
}

/** `const confirm = useConfirm(); if (await confirm({ title: '¿Borrar?' })) …` */
export const useConfirm = () => useContext(ConfirmContext)
