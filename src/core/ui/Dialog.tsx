import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { useBackHandler } from './back'
import { Button } from './components'
import { Sheet } from './Sheet'

/**
 * Diálogo modal de M3 sobre <dialog> nativo, opaco: atrapa el foco, se cierra con Esc y con el botón «atrás» de
 * Android. Con `sheet` es una hoja (Sheet.tsx): los menús de añadir, de elegir y las opciones de una fila.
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

function ModalDialog({ open, onClose, title, children, actions }: { open: boolean; onClose: () => void; title: string; children?: ReactNode; actions?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useBackHandler(open, onClose)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (open && !el.open) el.showModal()
    if (!open && el.open) el.close()
  }, [open])

  return (
    <dialog
      ref={ref}
      className="dialog"
      aria-labelledby="dialog-title"
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => {
        // Pulsar fuera del contenido (sobre el fondo) cierra.
        if (e.target === ref.current) onClose()
      }}
    >
      {open && (
        <div className="dialog__surface">
          <h2 id="dialog-title" className="dialog__title">
            {title}
          </h2>
          {children && <div className="dialog__content">{children}</div>}
          {actions && <div className="dialog__actions">{actions}</div>}
        </div>
      )}
    </dialog>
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
