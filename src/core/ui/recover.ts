import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { LONG_MS, useSnackbar } from './Snackbar'

let offeredUntil = 0
/** ¿Se está ofreciendo «Recuperar»? Cambiar de pantalla ahora se lo llevaría. */
export const recoverOffered = () => Date.now() < offeredUntil

/**
 * Cerrar no es perder (encargo 005): una hoja se cierra al tocar el velo, con atrás o bajándola, y es fácil hacerlo sin
 * querer. Si había algo sin guardar, sale un aviso con «Recuperar», que la reabre tal como estaba. Sin preguntas antes.
 */
export function useRecoverNotice(): (reopen: () => void) => void {
  const snackbar = useSnackbar()
  const dismiss = useRef<() => void>(undefined)
  // Al salir de la pantalla no queda hoja que reabrir: el aviso se va con ella.
  useEffect(
    () => () => {
      if (!dismiss.current) return
      dismiss.current()
      offeredUntil = 0
    },
    [],
  )
  return useCallback(
    (reopen) => {
      offeredUntil = Date.now() + LONG_MS
      const onClick = () => {
        offeredUntil = 0
        reopen()
      }
      dismiss.current = snackbar('Se ha cerrado sin guardar', { label: 'Recuperar', onClick, long: true })
    },
    [snackbar],
  )
}

/**
 * Para las hojas cuyo contenido guarda la propia hoja. `view` son las propiedades con las que pintarse: al recuperarla,
 * las que tenía al cerrarse, aunque quien la abrió ya esté en otra cosa. `close(dirty, restore)` la cierra quien la usa,
 * y `restore` vuelve a poner lo escrito (puede haberse abierto otra vez, vacía, antes de recuperar); `finish`, lo guardado.
 */
export function useRecoverable<P extends { open: boolean; onClose: () => void }>(props: P) {
  const notice = useRecoverNotice()
  const [back, setBack] = useState<P | null>(null)
  const latest = useRef(props)
  useLayoutEffect(() => {
    latest.current = props
  })
  if (props.open && back) setBack(null)
  const view: P = !props.open && back ? { ...back, open: true } : props
  const finish = () => {
    setBack(null)
    if (props.open) props.onClose()
  }
  const close = (dirty: boolean, restore: () => void) => {
    if (dirty)
      notice(() => {
        if (latest.current.open) latest.current.onClose()
        setBack(view)
        restore()
      })
    finish()
  }
  return { view, close, finish }
}
