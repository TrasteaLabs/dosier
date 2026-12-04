import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'

interface SnackbarMessage {
  id: number
  text: string
  action?: { label: string; onClick: () => void }
}

type Show = (text: string, action?: SnackbarMessage['action']) => void

const SnackbarContext = createContext<Show>(() => {})

/** Mensajes breves en la parte inferior («Guardado», «Se ha borrado…» con «Deshacer»). */
export function SnackbarProvider({ children }: { children: ReactNode }) {
  const [msg, setMsg] = useState<SnackbarMessage | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const counter = useRef(0)

  const show = useCallback<Show>((text, action) => {
    clearTimeout(timer.current)
    setMsg({ id: ++counter.current, text, action })
  }, [])

  useEffect(() => {
    if (!msg) return
    timer.current = setTimeout(() => setMsg(null), msg.action ? 6000 : 3500)
    return () => clearTimeout(timer.current)
  }, [msg])

  return (
    <SnackbarContext.Provider value={show}>
      {children}
      <div className="snackbar-host" aria-live="polite" aria-atomic="true">
        {msg && (
          <div className="snackbar" key={msg.id}>
            <span>{msg.text}</span>
            {msg.action && (
              <button
                type="button"
                className="snackbar__action"
                onClick={() => {
                  msg.action!.onClick()
                  setMsg(null)
                }}
              >
                {msg.action.label}
              </button>
            )}
          </div>
        )}
      </div>
    </SnackbarContext.Provider>
  )
}

export const useSnackbar = () => useContext(SnackbarContext)
