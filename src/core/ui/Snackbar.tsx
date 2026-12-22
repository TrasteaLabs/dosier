import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

/** ms: lo que se queda un aviso que, sin tocarlo, pierde algo. */
export const LONG_MS = 12_000

interface SnackbarMessage {
  id: number
  text: string
  /** `long`: se queda más rato, porque sin tocarlo se pierde algo. */
  action?: { label: string; onClick: () => void; long?: boolean }
}

/** Enseña un mensaje y devuelve cómo quitarlo antes de tiempo (si sigue siendo ese el que se ve). */
type Show = (text: string, action?: SnackbarMessage['action']) => () => void

const SnackbarContext = createContext<Show>(() => () => {})

/**
 * Mensajes breves en la parte inferior («Guardado», «Se ha borrado…» con «Deshacer»). Van a `body`, fuera de la app, y
 * con `data-layer-keep`: así se leen y se tocan también con una hoja o un diálogo abierto (layers.ts).
 */
export function SnackbarProvider({ children }: { children: ReactNode }) {
  const [msg, setMsg] = useState<SnackbarMessage | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const counter = useRef(0)

  const show = useCallback<Show>((text, action) => {
    clearTimeout(timer.current)
    const id = ++counter.current
    setMsg({ id, text, action })
    return () => setMsg((m) => (m?.id === id ? null : m))
  }, [])

  useEffect(() => {
    if (!msg) return
    timer.current = setTimeout(() => setMsg(null), msg.action?.long ? LONG_MS : msg.action ? 6000 : 3500)
    return () => clearTimeout(timer.current)
  }, [msg])

  return (
    <SnackbarContext.Provider value={show}>
      {children}
      {createPortal(
        <div className="snackbar-host" aria-live="polite" aria-atomic="true" data-layer-keep="">
          {msg && (
            <div className="snackbar" key={msg.id}>
              <span>{msg.text}</span>
              {msg.action && (
                <button
                  type="button"
                  className="snackbar__action"
                  onClick={() => {
                    setMsg(null)
                    msg.action!.onClick()
                  }}
                >
                  {msg.action.label}
                </button>
              )}
            </div>
          )}
        </div>,
        document.body,
      )}
    </SnackbarContext.Provider>
  )
}

export const useSnackbar = () => useContext(SnackbarContext)
