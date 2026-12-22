import { useCallback, useEffect, useRef, useState } from 'react'
import { useSnackbar } from './Snackbar'

/**
 * Cerrar no es perder (encargo 005): una hoja se cierra al tocar el velo, con atrás o bajándola, y es fácil hacerlo sin
 * querer. Si había algo sin guardar, sale un aviso con «Recuperar», que la reabre tal como estaba. Sin preguntas antes.
 */
export function useRecoverNotice(): (reopen: () => void) => void {
  const snackbar = useSnackbar()
  const dismiss = useRef<() => void>(undefined)
  // Al salir de la pantalla no queda hoja que reabrir: el aviso se va con ella.
  useEffect(() => () => dismiss.current?.(), [])
  return useCallback(
    (reopen) => {
      dismiss.current = snackbar('Se ha cerrado sin guardar', { label: 'Recuperar', onClick: reopen, long: true })
    },
    [snackbar],
  )
}

/**
 * Para las hojas cuyo contenido guarda la propia hoja. `view` son las propiedades con las que pintarse: al recuperarla,
 * las que tenía al cerrarse, aunque quien la abrió ya esté en otra cosa. `close(dirty)` la cierra quien la usa; `finish`,
 * lo guardado. Lo escrito no se toca al recuperar: solo se vacía cuando la abre quien la usa (`props.open`).
 */
export function useRecoverable<P extends { open: boolean; onClose: () => void }>(props: P) {
  const notice = useRecoverNotice()
  const [back, setBack] = useState<P | null>(null)
  if (props.open && back) setBack(null)
  const view: P = !props.open && back ? { ...back, open: true } : props
  const finish = () => {
    setBack(null)
    if (props.open) props.onClose()
  }
  const close = (dirty: boolean) => {
    if (dirty) notice(() => setBack(view))
    finish()
  }
  return { view, close, finish }
}
